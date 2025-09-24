#!/bin/bash

# FHE Market Status Check Script
# Provides comprehensive status information for all services

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() {
    echo -e "${BLUE}$1${NC}"
}

success() {
    echo -e "${GREEN}✓ $1${NC}"
}

warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

error() {
    echo -e "${RED}✗ $1${NC}"
}

# Service health check
check_service() {
    local service_name=$1
    local url=$2
    local expected_status=${3:-200}
    
    if curl -s -o /dev/null -w "%{http_code}" "$url" | grep -q "$expected_status"; then
        success "$service_name is healthy"
        return 0
    else
        error "$service_name is unhealthy"
        return 1
    fi
}

# Docker service status
check_docker_services() {
    log "Docker Services Status:"
    echo "========================"
    
    services=(
        "fhe-market-client"
        "fhe-market-relayer" 
        "fhe-market-coprocessor"
        "fhe-market-postgres"
        "fhe-market-redis"
        "fhe-market-prometheus"
        "fhe-market-grafana"
        "fhe-market-nginx"
    )
    
    for service in "${services[@]}"; do
        if docker-compose -f docker-compose.prod.yml ps "$service" 2>/dev/null | grep -q "Up"; then
            success "$service is running"
        else
            error "$service is not running"
        fi
    done
    echo ""
}

# Service health checks
check_service_health() {
    log "Service Health Checks:"
    echo "======================"
    
    check_service "Client" "http://localhost:3000/api/health"
    check_service "Relayer" "http://localhost:8080/health"
    check_service "Coprocessor" "http://localhost:8000/health"
    check_service "Prometheus" "http://localhost:9090/-/healthy"
    check_service "Grafana" "http://localhost:3001/api/health"
    
    echo ""
}

# Resource usage
check_resource_usage() {
    log "Resource Usage:"
    echo "==============="
    
    # Docker stats
    docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}" $(docker-compose -f docker-compose.prod.yml ps -q) 2>/dev/null || {
        warning "Could not fetch Docker stats"
    }
    
    echo ""
}

# Database status
check_database_status() {
    log "Database Status:"
    echo "================"
    
    # PostgreSQL
    if docker-compose -f docker-compose.prod.yml exec postgres pg_isready -U postgres &>/dev/null; then
        success "PostgreSQL is ready"
        
        # Get database size
        db_size=$(docker-compose -f docker-compose.prod.yml exec -T postgres psql -U postgres -t -c "SELECT pg_size_pretty(pg_database_size('fhe_market'));" 2>/dev/null | xargs)
        log "  Database size: $db_size"
    else
        error "PostgreSQL is not ready"
    fi
    
    # Redis
    if docker-compose -f docker-compose.prod.yml exec redis redis-cli ping &>/dev/null | grep -q "PONG"; then
        success "Redis is ready"
        
        # Get Redis info
        redis_memory=$(docker-compose -f docker-compose.prod.yml exec -T redis redis-cli info memory | grep used_memory_human | cut -d: -f2 | tr -d '\r')
        log "  Memory usage: $redis_memory"
    else
        error "Redis is not ready"
    fi
    
    echo ""
}

# Blockchain connection
check_blockchain_status() {
    log "Blockchain Status:"
    echo "=================="
    
    # Source environment variables
    if [ -f ".env.prod" ]; then
        source .env.prod
        
        # Check blockchain connection
        if [ -n "$BLOCKCHAIN_RPC_URL" ] && [ "$BLOCKCHAIN_RPC_URL" != "your_production_rpc_url" ]; then
            if curl -s -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' "$BLOCKCHAIN_RPC_URL" | grep -q "result"; then
                success "Blockchain connection is healthy"
                
                # Get latest block
                latest_block=$(curl -s -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' "$BLOCKCHAIN_RPC_URL" | jq -r .result)
                log "  Latest block: $((16#${latest_block#0x}))"
            else
                error "Cannot connect to blockchain"
            fi
        else
            warning "Blockchain RPC URL not configured"
        fi
    else
        warning ".env.prod file not found"
    fi
    
    echo ""
}

# Log analysis
check_recent_errors() {
    log "Recent Errors (last 100 lines):"
    echo "================================"
    
    services=("client" "relayer" "coprocessor")
    
    for service in "${services[@]}"; do
        echo "--- $service ---"
        docker-compose -f docker-compose.prod.yml logs --tail=100 "$service" 2>/dev/null | grep -i "error\|exception\|failed" | tail -5 || {
            log "No recent errors found for $service"
        }
        echo ""
    done
}

# Disk usage
check_disk_usage() {
    log "Disk Usage:"
    echo "==========="
    
    # Docker system usage
    docker system df
    
    echo ""
    
    # Backup directory size
    if [ -d "backups" ]; then
        backup_size=$(du -sh backups 2>/dev/null | cut -f1)
        log "Backup directory size: $backup_size"
    fi
    
    echo ""
}

# Network connectivity
check_network_connectivity() {
    log "Network Connectivity:"
    echo "===================="
    
    # Internal service connectivity
    services=(
        "client:3000"
        "relayer:8080"
        "coprocessor:8000"
        "prometheus:9090"
        "grafana:3001"
    )
    
    for service_port in "${services[@]}"; do
        service=$(echo "$service_port" | cut -d: -f1)
        port=$(echo "$service_port" | cut -d: -f2)
        
        if nc -z localhost "$port" 2>/dev/null; then
            success "$service (port $port) is accessible"
        else
            error "$service (port $port) is not accessible"
        fi
    done
    
    echo ""
}

# Security check
check_security() {
    log "Security Status:"
    echo "================"
    
    # Check for default passwords
    if [ -f ".env.prod" ]; then
        source .env.prod
        
        if [ "$POSTGRES_PASSWORD" = "postgres" ]; then
            warning "Using default PostgreSQL password"
        else
            success "PostgreSQL password is customized"
        fi
        
        if [ "$REDIS_PASSWORD" = "" ]; then
            warning "Redis password is not set"
        else
            success "Redis password is configured"
        fi
    fi
    
    # Check SSL configuration
    if [ "$ENABLE_SSL" = "true" ]; then
        success "SSL is enabled"
    else
        warning "SSL is not enabled"
    fi
    
    echo ""
}

# Main function
main() {
    echo "========================================"
    echo "  FHE Market System Status Report"
    echo "========================================"
    echo "Generated: $(date)"
    echo ""
    
    check_docker_services
    check_service_health
    check_database_status
    check_blockchain_status
    check_resource_usage
    check_disk_usage
    check_network_connectivity
    check_security
    check_recent_errors
    
    echo "========================================"
    echo "Status check completed."
    echo "========================================"
}

main "$@"