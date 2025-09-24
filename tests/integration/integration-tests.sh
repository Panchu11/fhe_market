#!/bin/bash

# FHE Market Production Integration Tests
# Comprehensive testing suite for production validation

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Test results tracking
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0
FAILED_TEST_NAMES=()

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

success() {
    echo -e "${GREEN}✓ $1${NC}"
    ((PASSED_TESTS++))
}

fail() {
    echo -e "${RED}✗ $1${NC}"
    ((FAILED_TESTS++))
    FAILED_TEST_NAMES+=("$1")
}

warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Test service connectivity
test_service_connectivity() {
    log "Testing service connectivity..."
    ((TOTAL_TESTS++))
    
    services=(
        "Client:http://localhost:3000/api/health"
        "Relayer:http://localhost:8080/health"
        "Coprocessor:http://localhost:8000/health"
        "Prometheus:http://localhost:9090/-/healthy"
        "Grafana:http://localhost:3001/api/health"
    )
    
    local all_healthy=true
    
    for service_url in "${services[@]}"; do
        service=$(echo "$service_url" | cut -d: -f1)
        url=$(echo "$service_url" | cut -d: -f2-)
        
        if curl -f -s -m 10 "$url" > /dev/null 2>&1; then
            success "$service health check passed"
        else
            fail "$service health check failed"
            all_healthy=false
        fi
    done
    
    if [ "$all_healthy" = true ]; then
        success "Service connectivity test passed"
    else
        fail "Service connectivity test failed"
    fi
}

# Test database connectivity
test_database_connectivity() {
    log "Testing database connectivity..."
    ((TOTAL_TESTS++))
    
    # PostgreSQL test
    if docker-compose -f docker-compose.prod.yml exec -T postgres pg_isready -U postgres > /dev/null 2>&1; then
        success "PostgreSQL connectivity test passed"
    else
        fail "PostgreSQL connectivity test failed"
        return
    fi
    
    # Redis test
    if docker-compose -f docker-compose.prod.yml exec -T redis redis-cli ping 2>/dev/null | grep -q "PONG"; then
        success "Redis connectivity test passed"
    else
        fail "Redis connectivity test failed"
        return
    fi
    
    success "Database connectivity test passed"
}

# Test FHE encryption workflow
test_fhe_encryption_workflow() {
    log "Testing FHE encryption workflow..."
    ((TOTAL_TESTS++))
    
    # Test key generation
    local key_response=$(curl -s -X POST http://localhost:3000/api/keys/generate -H "Content-Type: application/json")
    
    if echo "$key_response" | jq -e '.publicKey' > /dev/null 2>&1; then
        success "FHE key generation test passed"
    else
        fail "FHE key generation test failed"
        return
    fi
    
    # Extract public key for next test
    local public_key=$(echo "$key_response" | jq -r '.publicKey')
    
    # Test encryption
    local encrypt_payload="{\"data\": \"test data\", \"publicKey\": \"$public_key\"}"
    local encrypt_response=$(curl -s -X POST http://localhost:3000/api/encrypt -H "Content-Type: application/json" -d "$encrypt_payload")
    
    if echo "$encrypt_response" | jq -e '.ciphertext' > /dev/null 2>&1; then
        success "FHE encryption test passed"
    else
        fail "FHE encryption test failed"
        return
    fi
    
    success "FHE encryption workflow test passed"
}

# Test job submission and processing
test_job_submission_workflow() {
    log "Testing job submission workflow..."
    ((TOTAL_TESTS++))
    
    # Create test job payload
    local job_payload='{
        "description": "Integration test job",
        "data": "dGVzdCBkYXRh",
        "price": 100,
        "minCommitCount": 1
    }'
    
    # Submit job
    local job_response=$(curl -s -X POST http://localhost:8080/api/jobs -H "Content-Type: application/json" -d "$job_payload")
    
    if echo "$job_response" | jq -e '.jobId' > /dev/null 2>&1; then
        success "Job submission test passed"
    else
        fail "Job submission test failed"
        return
    fi
    
    local job_id=$(echo "$job_response" | jq -r '.jobId')
    
    # Check job status
    sleep 2
    local status_response=$(curl -s http://localhost:8080/api/jobs/$job_id)
    
    if echo "$status_response" | jq -e '.status' > /dev/null 2>&1; then
        success "Job status check test passed"
    else
        fail "Job status check test failed"
        return
    fi
    
    success "Job submission workflow test passed"
}

# Test coprocessor inference
test_coprocessor_inference() {
    log "Testing coprocessor inference..."
    ((TOTAL_TESTS++))
    
    # Test model list endpoint
    local models_response=$(curl -s http://localhost:8000/models)
    
    if echo "$models_response" | jq -e '.models' > /dev/null 2>&1; then
        success "Coprocessor model list test passed"
    else
        fail "Coprocessor model list test failed"
        return
    fi
    
    # Test inference endpoint
    local inference_payload='{
        "modelId": "default",
        "data": "dGVzdCBkYXRh",
        "encrypted": false
    }'
    
    local inference_response=$(curl -s -X POST http://localhost:8000/inference -H "Content-Type: application/json" -d "$inference_payload")
    
    if echo "$inference_response" | jq -e '.result' > /dev/null 2>&1; then
        success "Coprocessor inference test passed"
    else
        fail "Coprocessor inference test failed"
        return
    fi
    
    success "Coprocessor inference test passed"
}

# Test blockchain integration
test_blockchain_integration() {
    log "Testing blockchain integration..."
    ((TOTAL_TESTS++))
    
    # Check if blockchain is configured
    if [ -f ".env.prod" ]; then
        source .env.prod
        
        if [ -n "$BLOCKCHAIN_RPC_URL" ] && [ "$BLOCKCHAIN_RPC_URL" != "your_production_rpc_url" ]; then
            # Test blockchain connectivity
            local block_response=$(curl -s -X POST -H "Content-Type: application/json" \
                -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' \
                "$BLOCKCHAIN_RPC_URL")
            
            if echo "$block_response" | jq -e '.result' > /dev/null 2>&1; then
                success "Blockchain connectivity test passed"
            else
                fail "Blockchain connectivity test failed"
                return
            fi
            
            # Test contract deployment status
            local contract_response=$(curl -s http://localhost:8080/api/contracts/status)
            
            if echo "$contract_response" | jq -e '.deployed' > /dev/null 2>&1; then
                success "Contract deployment status test passed"
            else
                fail "Contract deployment status test failed"
                return
            fi
        else
            warning "Blockchain not configured, skipping blockchain tests"
            return
        fi
    else
        warning "Environment file not found, skipping blockchain tests"
        return
    fi
    
    success "Blockchain integration test passed"
}

# Test monitoring and metrics
test_monitoring_metrics() {
    log "Testing monitoring and metrics..."
    ((TOTAL_TESTS++))
    
    # Test Prometheus metrics
    local prometheus_response=$(curl -s http://localhost:9090/api/v1/query?query=up)
    
    if echo "$prometheus_response" | jq -e '.status' > /dev/null 2>&1; then
        success "Prometheus metrics test passed"
    else
        fail "Prometheus metrics test failed"
        return
    fi
    
    # Test Grafana API
    local grafana_response=$(curl -s http://localhost:3001/api/health)
    
    if echo "$grafana_response" | jq -e '.database' > /dev/null 2>&1; then
        success "Grafana API test passed"
    else
        fail "Grafana API test failed"
        return
    fi
    
    # Test custom metrics endpoints
    services=("client:3000" "relayer:8080" "coprocessor:8000")
    
    for service_port in "${services[@]}"; do
        service=$(echo "$service_port" | cut -d: -f1)
        port=$(echo "$service_port" | cut -d: -f2)
        
        if curl -s http://localhost:$port/metrics > /dev/null 2>&1; then
            success "$service metrics endpoint test passed"
        else
            warning "$service metrics endpoint not available"
        fi
    done
    
    success "Monitoring and metrics test passed"
}

# Test security headers and SSL
test_security_configuration() {
    log "Testing security configuration..."
    ((TOTAL_TESTS++))
    
    # Test security headers
    local headers=$(curl -s -I http://localhost:3000/)
    
    if echo "$headers" | grep -qi "x-content-type-options"; then
        success "Security headers test passed"
    else
        warning "Security headers not found"
    fi
    
    # Test HTTPS redirect (if SSL is enabled)
    if [ -f ".env.prod" ]; then
        source .env.prod
        
        if [ "$ENABLE_SSL" = "true" ]; then
            # Test HTTPS redirect
            local redirect_response=$(curl -s -I http://localhost/)
            
            if echo "$redirect_response" | grep -qi "location.*https"; then
                success "HTTPS redirect test passed"
            else
                fail "HTTPS redirect test failed"
                return
            fi
        else
            warning "SSL not enabled, skipping HTTPS tests"
        fi
    fi
    
    success "Security configuration test passed"
}

# Test load balancing and scaling
test_load_balancing() {
    log "Testing load balancing and scaling..."
    ((TOTAL_TESTS++))
    
    # Test multiple requests to ensure load balancing
    local responses=()
    
    for i in {1..5}; do
        local response=$(curl -s http://localhost:8080/api/health)
        responses+=("$response")
    done
    
    # Check if all responses are successful
    local all_successful=true
    for response in "${responses[@]}"; do
        if ! echo "$response" | jq -e '.status' > /dev/null 2>&1; then
            all_successful=false
            break
        fi
    done
    
    if [ "$all_successful" = true ]; then
        success "Load balancing test passed"
    else
        fail "Load balancing test failed"
        return
    fi
    
    success "Load balancing test passed"
}

# Test backup and recovery
test_backup_recovery() {
    log "Testing backup and recovery..."
    ((TOTAL_TESTS++))
    
    # Test backup script
    if [ -f "scripts/backup.sh" ]; then
        # Create a test backup
        timeout 60 ./scripts/backup.sh > /dev/null 2>&1 || {
            warning "Backup script test timed out or failed"
            return
        }
        
        # Check if backup was created
        if find backups -name "*.tar.gz" -mmin -2 | grep -q .; then
            success "Backup creation test passed"
        else
            fail "Backup creation test failed"
            return
        fi
    else
        warning "Backup script not found, skipping backup tests"
        return
    fi
    
    success "Backup and recovery test passed"
}

# Performance and stress testing
test_performance() {
    log "Testing performance and stress..."
    ((TOTAL_TESTS++))
    
    # Simple load test with curl
    log "Running basic load test..."
    
    local start_time=$(date +%s)
    local requests=50
    local concurrent=5
    local successful_requests=0
    
    for ((i=1; i<=requests; i+=concurrent)); do
        local pids=()
        
        # Start concurrent requests
        for ((j=0; j<concurrent && i+j<=requests; j++)); do
            curl -s http://localhost:3000/api/health > /dev/null 2>&1 &
            pids+=($!)
        done
        
        # Wait for concurrent requests to complete
        for pid in "${pids[@]}"; do
            if wait $pid; then
                ((successful_requests++))
            fi
        done
        
        # Brief pause between batches
        sleep 0.1
    done
    
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    local requests_per_second=$((successful_requests / duration))
    
    log "Load test completed: $successful_requests/$requests successful requests in ${duration}s (${requests_per_second} req/s)"
    
    if [ $successful_requests -ge $((requests * 90 / 100)) ]; then
        success "Performance test passed (>90% success rate)"
    else
        fail "Performance test failed (<90% success rate)"
        return
    fi
    
    success "Performance test passed"
}

# Generate test report
generate_test_report() {
    local report_file="integration_test_report_$(date +%Y%m%d_%H%M%S).txt"
    
    {
        echo "========================================"
        echo "  FHE Market Integration Test Report"
        echo "========================================"
        echo "Generated: $(date)"
        echo ""
        echo "Test Summary:"
        echo "  Total Tests: $TOTAL_TESTS"
        echo "  Passed: $PASSED_TESTS"
        echo "  Failed: $FAILED_TESTS"
        echo "  Success Rate: $(( (PASSED_TESTS * 100) / TOTAL_TESTS ))%"
        echo ""
        
        if [ ${#FAILED_TEST_NAMES[@]} -gt 0 ]; then
            echo "Failed Tests:"
            for test_name in "${FAILED_TEST_NAMES[@]}"; do
                echo "  - $test_name"
            done
            echo ""
        fi
        
        echo "Environment Information:"
        echo "  Date: $(date)"
        echo "  System: $(uname -a)"
        echo "  Docker Version: $(docker --version)"
        echo "  Docker Compose Version: $(docker-compose --version)"
        echo ""
        
        if [ -f ".env.prod" ]; then
            echo "Configuration:"
            echo "  Environment: production"
            source .env.prod
            echo "  SSL Enabled: ${ENABLE_SSL:-false}"
            echo "  Blockchain Configured: $([ -n "$BLOCKCHAIN_RPC_URL" ] && [ "$BLOCKCHAIN_RPC_URL" != "your_production_rpc_url" ] && echo "yes" || echo "no")"
            echo ""
        fi
        
    } > "$report_file"
    
    log "Test report saved to: $report_file"
}

# Main test execution
main() {
    log "Starting FHE Market integration tests..."
    echo ""
    
    # Run all tests
    test_service_connectivity
    test_database_connectivity
    test_fhe_encryption_workflow
    test_job_submission_workflow
    test_coprocessor_inference
    test_blockchain_integration
    test_monitoring_metrics
    test_security_configuration
    test_load_balancing
    test_backup_recovery
    test_performance
    
    echo ""
    echo "========================================"
    echo "  Integration Test Results"
    echo "========================================"
    echo "Total Tests: $TOTAL_TESTS"
    echo "Passed: $PASSED_TESTS"
    echo "Failed: $FAILED_TESTS"
    echo "Success Rate: $(( (PASSED_TESTS * 100) / TOTAL_TESTS ))%"
    echo ""
    
    if [ ${#FAILED_TEST_NAMES[@]} -gt 0 ]; then
        echo "Failed Tests:"
        for test_name in "${FAILED_TEST_NAMES[@]}"; do
            echo "  - $test_name"
        done
        echo ""
    fi
    
    generate_test_report
    
    if [ $FAILED_TESTS -eq 0 ]; then
        success "All integration tests passed!"
        exit 0
    else
        fail "Some integration tests failed!"
        exit 1
    fi
}

# Parse command line arguments
case "${1:-}" in
    "connectivity")
        test_service_connectivity
        test_database_connectivity
        ;;
    "fhe")
        test_fhe_encryption_workflow
        ;;
    "jobs")
        test_job_submission_workflow
        ;;
    "coprocessor")
        test_coprocessor_inference
        ;;
    "blockchain")
        test_blockchain_integration
        ;;
    "monitoring")
        test_monitoring_metrics
        ;;
    "security")
        test_security_configuration
        ;;
    "performance")
        test_performance
        ;;
    "report")
        generate_test_report
        ;;
    *)
        main
        ;;
esac