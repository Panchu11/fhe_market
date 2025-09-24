#!/bin/bash

# Kubernetes Deployment Script for FHE Market
# This script deploys the FHE Market system to a Kubernetes cluster

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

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
    
    # Check kubectl
    if ! command -v kubectl &> /dev/null; then
        error "kubectl is required but not installed"
    fi
    
    # Check cluster connection
    if ! kubectl cluster-info &> /dev/null; then
        error "Cannot connect to Kubernetes cluster"
    fi
    
    # Check Docker (for building images)
    if ! command -v docker &> /dev/null; then
        error "Docker is required for building images"
    fi
    
    success "All prerequisites are available"
}

# Build and push Docker images
build_and_push_images() {
    log "Building and pushing Docker images..."
    
    # Set your Docker registry here
    REGISTRY=${DOCKER_REGISTRY:-"your-registry.com/fhe-market"}
    
    images=("client" "relayer" "coprocessor")
    
    for image in "${images[@]}"; do
        log "Building $image image..."
        
        if [ "$image" = "client" ]; then
            docker build -f client/Dockerfile.prod -t "$REGISTRY/$image:latest" ./client
        elif [ "$image" = "coprocessor" ]; then
            docker build -f coprocessor/Dockerfile.prod -t "$REGISTRY/$image:latest" ./coprocessor
        else
            docker build -f $image/Dockerfile -t "$REGISTRY/$image:latest" ./$image
        fi
        
        log "Pushing $image image..."
        docker push "$REGISTRY/$image:latest"
    done
    
    success "All images built and pushed"
}

# Update Kubernetes manifests with registry
update_manifests() {
    log "Updating Kubernetes manifests with registry..."
    
    REGISTRY=${DOCKER_REGISTRY:-"your-registry.com/fhe-market"}
    
    # Update image references in manifests
    sed -i.bak "s|fhe-market-client:prod|$REGISTRY/client:latest|g" k8s/02-applications.yaml
    sed -i.bak "s|fhe-market-relayer:prod|$REGISTRY/relayer:latest|g" k8s/02-applications.yaml
    sed -i.bak "s|fhe-market-coprocessor:prod|$REGISTRY/coprocessor:latest|g" k8s/02-applications.yaml
    
    success "Manifests updated with registry: $REGISTRY"
}

# Deploy to Kubernetes
deploy_to_kubernetes() {
    log "Deploying to Kubernetes..."
    
    # Apply manifests in order
    manifests=(
        "00-namespace-config.yaml"
        "01-databases.yaml"
        "02-applications.yaml"
        "03-monitoring.yaml"
        "04-ingress.yaml"
        "05-autoscaling.yaml"
    )
    
    for manifest in "${manifests[@]}"; do
        log "Applying $manifest..."
        kubectl apply -f "k8s/$manifest"
        sleep 5
    done
    
    success "All manifests applied"
}

# Wait for deployments to be ready
wait_for_deployments() {
    log "Waiting for deployments to be ready..."
    
    deployments=("postgres" "redis" "client" "relayer" "coprocessor" "prometheus" "grafana")
    
    for deployment in "${deployments[@]}"; do
        log "Waiting for $deployment deployment..."
        kubectl wait --for=condition=available --timeout=300s deployment/$deployment -n fhe-market
    done
    
    success "All deployments are ready"
}

# Setup monitoring
setup_monitoring() {
    log "Setting up monitoring..."
    
    # Port forward Grafana for initial setup
    kubectl port-forward -n fhe-market svc/grafana-service 3001:3000 &
    GRAFANA_PID=$!
    
    sleep 10
    
    # Import dashboards (if available)
    if [ -d "monitoring/grafana/dashboards" ]; then
        log "Importing Grafana dashboards..."
        # Dashboard import logic here
    fi
    
    # Kill port forward
    kill $GRAFANA_PID 2>/dev/null || true
    
    success "Monitoring setup completed"
}

# Configure secrets
configure_secrets() {
    log "Configuring secrets..."
    
    warning "Please update the secrets in k8s/00-namespace-config.yaml with your production values:"
    warning "- POSTGRES_PASSWORD"
    warning "- PRIVATE_KEY"
    warning "- ZAMA_GATEWAY_KEY"
    warning "- JWT_SECRET"
    
    read -p "Have you updated the secrets? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        warning "Please update secrets and re-run the deployment"
        exit 1
    fi
    
    success "Secrets configuration confirmed"
}

# Health check
health_check() {
    log "Performing health checks..."
    
    # Port forward services for health checks
    kubectl port-forward -n fhe-market svc/client-service 3000:3000 &
    CLIENT_PID=$!
    kubectl port-forward -n fhe-market svc/relayer-service 8080:8080 &
    RELAYER_PID=$!
    kubectl port-forward -n fhe-market svc/coprocessor-service 8000:8000 &
    COPROCESSOR_PID=$!
    
    sleep 10
    
    # Health checks
    services=(
        "Client:http://localhost:3000/api/health"
        "Relayer:http://localhost:8080/health"
        "Coprocessor:http://localhost:8000/health"
    )
    
    for service_url in "${services[@]}"; do
        service=$(echo "$service_url" | cut -d: -f1)
        url=$(echo "$service_url" | cut -d: -f2-)
        
        if curl -f "$url" &>/dev/null; then
            success "$service is healthy"
        else
            warning "$service health check failed"
        fi
    done
    
    # Cleanup port forwards
    kill $CLIENT_PID $RELAYER_PID $COPROCESSOR_PID 2>/dev/null || true
    
    success "Health checks completed"
}

# Display deployment information
show_deployment_info() {
    echo ""
    echo "=========================================="
    echo "  FHE Market Kubernetes Deployment Complete"
    echo "=========================================="
    echo ""
    echo "Namespace: fhe-market"
    echo ""
    echo "Services deployed:"
    kubectl get pods -n fhe-market
    echo ""
    echo "Services:"
    kubectl get svc -n fhe-market
    echo ""
    echo "Ingress:"
    kubectl get ingress -n fhe-market
    echo ""
    echo "Useful Commands:"
    echo "  • View pods:        kubectl get pods -n fhe-market"
    echo "  • View services:    kubectl get svc -n fhe-market"
    echo "  • View logs:        kubectl logs -f deployment/[service] -n fhe-market"
    echo "  • Port forward:     kubectl port-forward -n fhe-market svc/[service] [local-port]:[service-port]"
    echo "  • Scale deployment: kubectl scale deployment [service] --replicas=N -n fhe-market"
    echo ""
    echo "Port Forward Examples:"
    echo "  • Client:          kubectl port-forward -n fhe-market svc/client-service 3000:3000"
    echo "  • Relayer:         kubectl port-forward -n fhe-market svc/relayer-service 8080:8080"
    echo "  • Coprocessor:     kubectl port-forward -n fhe-market svc/coprocessor-service 8000:8000"
    echo "  • Prometheus:      kubectl port-forward -n fhe-market svc/prometheus-service 9090:9090"
    echo "  • Grafana:         kubectl port-forward -n fhe-market svc/grafana-service 3001:3000"
    echo ""
}

# Main deployment function
main() {
    log "Starting FHE Market Kubernetes deployment..."
    
    check_prerequisites
    configure_secrets
    build_and_push_images
    update_manifests
    deploy_to_kubernetes
    wait_for_deployments
    setup_monitoring
    health_check
    show_deployment_info
    
    success "Kubernetes deployment completed successfully!"
}

# Parse command line arguments
case "${1:-}" in
    "build")
        build_and_push_images
        ;;
    "deploy")
        deploy_to_kubernetes
        wait_for_deployments
        ;;
    "health")
        health_check
        ;;
    "clean")
        log "Cleaning up deployment..."
        kubectl delete namespace fhe-market
        success "Deployment cleaned up"
        ;;
    "logs")
        kubectl logs -f deployment/"${2:-client}" -n fhe-market
        ;;
    "shell")
        kubectl exec -it deployment/"${2:-client}" -n fhe-market -- /bin/sh
        ;;
    *)
        main
        ;;
esac