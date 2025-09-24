#!/bin/bash

# FHE Market Metrics Collection Script
# Collects and displays key performance metrics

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

# Collect Prometheus metrics
collect_prometheus_metrics() {
    log "System Metrics (from Prometheus):"
    echo "=================================="
    
    local prometheus_url="http://localhost:9090"
    
    # CPU usage
    cpu_usage=$(curl -s "${prometheus_url}/api/v1/query?query=100-(avg(rate(node_cpu_seconds_total{mode=\"idle\"}[5m]))*100)" | jq -r '.data.result[0].value[1]' 2>/dev/null || echo "N/A")
    echo "CPU Usage: ${cpu_usage}%"
    
    # Memory usage
    memory_usage=$(curl -s "${prometheus_url}/api/v1/query?query=(1-(node_memory_MemAvailable_bytes/node_memory_MemTotal_bytes))*100" | jq -r '.data.result[0].value[1]' 2>/dev/null || echo "N/A")
    echo "Memory Usage: ${memory_usage}%"
    
    # Disk usage
    disk_usage=$(curl -s "${prometheus_url}/api/v1/query?query=100-(node_filesystem_avail_bytes{mountpoint=\"/\"}/node_filesystem_size_bytes{mountpoint=\"/\"})*100" | jq -r '.data.result[0].value[1]' 2>/dev/null || echo "N/A")
    echo "Disk Usage: ${disk_usage}%"
    
    echo ""
}

# Application metrics
collect_application_metrics() {
    log "Application Metrics:"
    echo "==================="
    
    # Client metrics
    if curl -s http://localhost:3000/metrics &>/dev/null; then
        echo "--- Client Metrics ---"
        curl -s http://localhost:3000/metrics | grep -E "(http_requests_total|response_time)" | head -5
    fi
    
    # Relayer metrics
    if curl -s http://localhost:8080/metrics &>/dev/null; then
        echo "--- Relayer Metrics ---"
        curl -s http://localhost:8080/metrics | grep -E "(jobs_processed|gateway_requests)" | head -5
    fi
    
    # Coprocessor metrics
    if curl -s http://localhost:8000/metrics &>/dev/null; then
        echo "--- Coprocessor Metrics ---"
        curl -s http://localhost:8000/metrics | grep -E "(inference_requests|model_loading)" | head -5
    fi
    
    echo ""
}

# Database performance
collect_database_metrics() {
    log "Database Performance:"
    echo "===================="
    
    # PostgreSQL metrics
    echo "--- PostgreSQL ---"
    docker-compose -f docker-compose.prod.yml exec -T postgres psql -U postgres -d fhe_market -c "
        SELECT 
            schemaname,
            tablename,
            n_tup_ins as inserts,
            n_tup_upd as updates,
            n_tup_del as deletes,
            pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
        FROM pg_stat_user_tables 
        ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
        LIMIT 5;
    " 2>/dev/null || echo "PostgreSQL metrics unavailable"
    
    # Redis metrics
    echo "--- Redis ---"
    docker-compose -f docker-compose.prod.yml exec -T redis redis-cli info stats | grep -E "(total_commands_processed|keyspace_hits|keyspace_misses)" || echo "Redis metrics unavailable"
    
    echo ""
}

# Network metrics
collect_network_metrics() {
    log "Network Performance:"
    echo "==================="
    
    # Container network stats
    echo "--- Container Network I/O ---"
    docker stats --no-stream --format "table {{.Container}}\t{{.NetIO}}" $(docker-compose -f docker-compose.prod.yml ps -q) 2>/dev/null || echo "Network stats unavailable"
    
    echo ""
}

# Blockchain metrics
collect_blockchain_metrics() {
    log "Blockchain Metrics:"
    echo "=================="
    
    if [ -f ".env.prod" ]; then
        source .env.prod
        
        if [ -n "$BLOCKCHAIN_RPC_URL" ] && [ "$BLOCKCHAIN_RPC_URL" != "your_production_rpc_url" ]; then
            # Get block number
            latest_block=$(curl -s -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' "$BLOCKCHAIN_RPC_URL" | jq -r .result)
            echo "Latest Block: $((16#${latest_block#0x}))"
            
            # Get gas price
            gas_price=$(curl -s -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":1}' "$BLOCKCHAIN_RPC_URL" | jq -r .result)
            echo "Gas Price: $((16#${gas_price#0x})) wei"
            
            # Get network ID
            network_id=$(curl -s -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"net_version","params":[],"id":1}' "$BLOCKCHAIN_RPC_URL" | jq -r .result)
            echo "Network ID: $network_id"
        else
            echo "Blockchain RPC not configured"
        fi
    fi
    
    echo ""
}

# Service response times
collect_response_times() {
    log "Service Response Times:"
    echo "======================"
    
    services=(
        "Client:http://localhost:3000/api/health"
        "Relayer:http://localhost:8080/health"
        "Coprocessor:http://localhost:8000/health"
        "Prometheus:http://localhost:9090/-/healthy"
        "Grafana:http://localhost:3001/api/health"
    )
    
    for service_url in "${services[@]}"; do
        service=$(echo "$service_url" | cut -d: -f1)
        url=$(echo "$service_url" | cut -d: -f2-)
        
        response_time=$(curl -o /dev/null -s -w "%{time_total}" "$url" 2>/dev/null || echo "N/A")
        echo "$service: ${response_time}s"
    done
    
    echo ""
}

# FHE operation metrics
collect_fhe_metrics() {
    log "FHE Operation Metrics:"
    echo "====================="
    
    # Try to get FHE-specific metrics from services
    if curl -s http://localhost:8000/fhe-metrics &>/dev/null; then
        echo "--- Coprocessor FHE Metrics ---"
        curl -s http://localhost:8000/fhe-metrics | jq -r '
            "Encryption operations: " + (.encryption_ops // "0"),
            "Decryption operations: " + (.decryption_ops // "0"),
            "Inference operations: " + (.inference_ops // "0"),
            "Average encryption time: " + (.avg_encryption_time // "N/A") + "ms",
            "Average inference time: " + (.avg_inference_time // "N/A") + "ms"
        ' 2>/dev/null || echo "FHE metrics endpoint not available"
    else
        echo "FHE metrics not available (endpoint not responding)"
    fi
    
    echo ""
}

# Recent activity
collect_recent_activity() {
    log "Recent Activity (last 24h):"
    echo "==========================="
    
    # Check recent logs for activity indicators
    echo "--- Job Processing ---"
    docker-compose -f docker-compose.prod.yml logs --since=24h relayer 2>/dev/null | grep -c "Job processed" || echo "0"
    
    echo "--- Encryption Requests ---"
    docker-compose -f docker-compose.prod.yml logs --since=24h client 2>/dev/null | grep -c "Encryption request" || echo "0"
    
    echo "--- Model Inferences ---"
    docker-compose -f docker-compose.prod.yml logs --since=24h coprocessor 2>/dev/null | grep -c "Model inference" || echo "0"
    
    echo ""
}

# Generate performance report
generate_performance_report() {
    local report_file="performance_report_$(date +%Y%m%d_%H%M%S).txt"
    
    {
        echo "========================================"
        echo "  FHE Market Performance Report"
        echo "========================================"
        echo "Generated: $(date)"
        echo ""
        
        collect_prometheus_metrics
        collect_application_metrics
        collect_database_metrics
        collect_network_metrics
        collect_blockchain_metrics
        collect_response_times
        collect_fhe_metrics
        collect_recent_activity
        
    } > "$report_file"
    
    echo "Performance report saved to: $report_file"
}

# Main function
main() {
    case "${1:-}" in
        "report")
            generate_performance_report
            ;;
        "prometheus")
            collect_prometheus_metrics
            ;;
        "app")
            collect_application_metrics
            ;;
        "db")
            collect_database_metrics
            ;;
        "network")
            collect_network_metrics
            ;;
        "blockchain")
            collect_blockchain_metrics
            ;;
        "fhe")
            collect_fhe_metrics
            ;;
        *)
            echo "========================================"
            echo "  FHE Market Metrics Dashboard"
            echo "========================================"
            echo "Generated: $(date)"
            echo ""
            
            collect_prometheus_metrics
            collect_response_times
            collect_database_metrics
            collect_fhe_metrics
            collect_recent_activity
            
            echo "========================================"
            echo "For detailed reports, use:"
            echo "  ./scripts/metrics.sh report"
            echo "========================================"
            ;;
    esac
}

main "$@"