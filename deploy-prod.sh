#!/bin/bash

# FHE Market Production Deployment Script
# This script orchestrates the complete production deployment of the FHE Market system

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

success() {
    echo -e "${GREEN}✓ $1${NC}"
}

warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

error() {
    echo -e "${RED}✗ $1${NC}"
    exit 1
}

# Check prerequisites
check_prerequisites() {
    log "Checking prerequisites..."
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        error "Docker is required but not installed"
    fi
    
    # Check Docker Compose
    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        error "Docker Compose is required but not installed"
    fi
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        error "Node.js is required but not installed"
    fi
    
    # Check Python
    if ! command -v python3 &> /dev/null; then
        error "Python 3 is required but not installed"
    fi
    
    # Check Git
    if ! command -v git &> /dev/null; then
        error "Git is required but not installed"
    fi
    
    success "All prerequisites are installed"
}

# Setup environment
setup_environment() {
    log "Setting up production environment..."
    
    # Check if .env.prod exists
    if [ ! -f ".env.prod" ]; then
        if [ -f ".env.prod.example" ]; then
            warning ".env.prod not found, copying from .env.prod.example"
            cp .env.prod.example .env.prod
            warning "Please edit .env.prod with your production values before continuing"
            read -p "Press Enter when you've configured .env.prod..."
        else
            error ".env.prod.example not found. Cannot setup environment."
        fi
    fi
    
    # Validate critical environment variables
    source .env.prod
    
    if [ -z "$BLOCKCHAIN_RPC_URL" ] || [ "$BLOCKCHAIN_RPC_URL" = "your_production_rpc_url" ]; then
        error "Please configure BLOCKCHAIN_RPC_URL in .env.prod"
    fi
    
    if [ -z "$ZAMA_GATEWAY_URL" ] || [ "$ZAMA_GATEWAY_URL" = "your_gateway_url" ]; then
        error "Please configure ZAMA_GATEWAY_URL in .env.prod"
    fi
    
    success "Environment configuration validated"
}

# Build Docker images
build_images() {
    log "Building production Docker images..."
    
    # Build client image
    log "Building client image..."
    docker build -f client/Dockerfile.prod -t fhe-market-client:prod ./client
    
    # Build coprocessor image
    log "Building coprocessor image..."
    docker build -f coprocessor/Dockerfile.prod -t fhe-market-coprocessor:prod ./coprocessor
    
    # Build relayer image (using dev Dockerfile for now)
    log "Building relayer image..."
    docker build -f relayer/Dockerfile -t fhe-market-relayer:prod ./relayer
    
    # Build contracts image
    log "Building contracts image..."
    docker build -f contracts/Dockerfile -t fhe-market-contracts:prod ./contracts
    
    success "All Docker images built successfully"
}

# Deploy smart contracts
deploy_contracts() {
    log "Deploying smart contracts..."
    
    # Start a temporary blockchain node if needed
    if [ "$DEPLOY_LOCAL_NODE" = "true" ]; then
        log "Starting local blockchain node..."
        docker-compose -f docker-compose.prod.yml up -d hardhat-node
        sleep 10
    fi
    
    # Deploy contracts
    log "Deploying Marketplace contract..."
    cd contracts
    npm run deploy:prod || {
        error "Contract deployment failed"
    }
    cd ..
    
    success "Smart contracts deployed successfully"
}

# Initialize databases
init_databases() {
    log "Initializing databases..."
    
    # Start database services
    docker-compose -f docker-compose.prod.yml up -d postgres redis
    
    # Wait for databases to be ready
    log "Waiting for databases to be ready..."
    sleep 15
    
    # Run database migrations
    log "Running database migrations..."
    docker-compose -f docker-compose.prod.yml run --rm relayer npm run db:migrate || {
        warning "Database migration failed, continuing..."
    }
    
    success "Databases initialized"
}

# Start monitoring stack
start_monitoring() {
    log "Starting monitoring stack..."
    
    # Create monitoring data directories
    mkdir -p monitoring/prometheus/data
    mkdir -p monitoring/grafana/data
    
    # Set proper permissions
    sudo chown -R 65534:65534 monitoring/prometheus/data 2>/dev/null || {
        warning "Could not set Prometheus data directory permissions"
    }
    sudo chown -R 472:472 monitoring/grafana/data 2>/dev/null || {
        warning "Could not set Grafana data directory permissions"
    }
    
    # Start monitoring services
    docker-compose -f docker-compose.prod.yml up -d prometheus grafana
    
    success "Monitoring stack started"
}

# Deploy main services
deploy_services() {
    log "Deploying main services..."
    
    # Start all services
    docker-compose -f docker-compose.prod.yml up -d
    
    # Wait for services to be ready
    log "Waiting for services to be ready..."
    sleep 30
    
    # Health check
    health_check
    
    success "All services deployed successfully"
}

# Health check
health_check() {
    log "Performing health checks..."
    
    # Check client service
    if curl -f http://localhost:3000/api/health &>/dev/null; then
        success "Client service is healthy"
    else
        warning "Client service health check failed"
    fi
    
    # Check relayer service
    if curl -f http://localhost:8080/health &>/dev/null; then
        success "Relayer service is healthy"
    else
        warning "Relayer service health check failed"
    fi
    
    # Check coprocessor service
    if curl -f http://localhost:8000/health &>/dev/null; then
        success "Coprocessor service is healthy"
    else
        warning "Coprocessor service health check failed"
    fi
    
    # Check monitoring services
    if curl -f http://localhost:9090/-/healthy &>/dev/null; then
        success "Prometheus is healthy"
    else
        warning "Prometheus health check failed"
    fi
    
    if curl -f http://localhost:3001/api/health &>/dev/null; then
        success "Grafana is healthy"
    else
        warning "Grafana health check failed"
    fi
}

# Setup SSL certificates (if needed)
setup_ssl() {
    if [ "$ENABLE_SSL" = "true" ]; then
        log "Setting up SSL certificates..."
        
        if [ "$SSL_MODE" = "letsencrypt" ]; then
            # Setup Let's Encrypt
            docker-compose -f docker-compose.prod.yml run --rm certbot certonly \
                --webroot \
                --webroot-path=/var/www/certbot \
                --email $SSL_EMAIL \
                --agree-tos \
                --no-eff-email \
                -d $DOMAIN_NAME
        fi
        
        success "SSL certificates configured"
    fi
}

# Setup backup
setup_backup() {
    log "Setting up backup system..."
    
    # Create backup directories
    mkdir -p backups/postgres
    mkdir -p backups/redis
    mkdir -p backups/prometheus
    
    # Setup backup cron job
    if command -v crontab &> /dev/null; then
        (crontab -l 2>/dev/null; echo "0 2 * * * $PWD/scripts/backup.sh") | crontab -
        success "Backup cron job installed"
    else
        warning "Crontab not available, manual backup setup required"
    fi
}

# Display deployment information
show_deployment_info() {
    echo ""
    echo "=========================================="
    echo "  FHE Market Production Deployment Complete"
    echo "=========================================="
    echo ""
    echo "Services:"
    echo "  • Client App:      http://localhost:3000"
    echo "  • Relayer API:     http://localhost:8080"
    echo "  • Coprocessor:     http://localhost:8000"
    echo "  • Prometheus:      http://localhost:9090"
    echo "  • Grafana:         http://localhost:3001"
    echo ""
    echo "Default Grafana Login:"
    echo "  • Username: admin"
    echo "  • Password: admin"
    echo ""
    echo "Useful Commands:"
    echo "  • View logs:       docker-compose -f docker-compose.prod.yml logs -f [service]"
    echo "  • Stop services:   docker-compose -f docker-compose.prod.yml down"
    echo "  • Restart:         docker-compose -f docker-compose.prod.yml restart [service]"
    echo "  • Scale service:   docker-compose -f docker-compose.prod.yml up -d --scale [service]=N"
    echo ""
    echo "Monitoring:"
    echo "  • Check status:    ./scripts/status.sh"
    echo "  • View metrics:    ./scripts/metrics.sh"
    echo "  • Run backup:      ./scripts/backup.sh"
    echo ""
}

# Cleanup function
cleanup() {
    if [ $? -ne 0 ]; then
        error "Deployment failed. Cleaning up..."
        docker-compose -f docker-compose.prod.yml down
    fi
}

# Main deployment function
main() {
    log "Starting FHE Market production deployment..."
    
    # Set trap for cleanup on error
    trap cleanup EXIT
    
    # Run deployment steps
    check_prerequisites
    setup_environment
    build_images
    init_databases
    deploy_contracts
    setup_ssl
    start_monitoring
    deploy_services
    setup_backup
    
    # Show deployment info
    show_deployment_info
    
    success "Production deployment completed successfully!"
}

# Parse command line arguments
case "${1:-}" in
    "health")
        health_check
        ;;
    "logs")
        docker-compose -f docker-compose.prod.yml logs -f "${2:-}"
        ;;
    "stop")
        log "Stopping all services..."
        docker-compose -f docker-compose.prod.yml down
        success "All services stopped"
        ;;
    "restart")
        log "Restarting services..."
        docker-compose -f docker-compose.prod.yml restart "${2:-}"
        success "Services restarted"
        ;;
    "update")
        log "Updating deployment..."
        build_images
        docker-compose -f docker-compose.prod.yml up -d
        success "Deployment updated"
        ;;
    "backup")
        ./scripts/backup.sh
        ;;
    *)
        main
        ;;
esac