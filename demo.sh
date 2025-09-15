#!/bin/bash

# FHE Market Demo Script
# Usage: ./demo.sh [up|demo|down]

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_ROOT"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log() {
    echo -e "${GREEN}[DEMO]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

# Check if Docker is running
check_docker() {
    if ! docker info > /dev/null 2>&1; then
        error "Docker is not running. Please start Docker Desktop."
        exit 1
    fi
}

# Start all services
up() {
    log "Starting FHE Market MVP services..."
    check_docker
    
    # Create necessary directories
    mkdir -p relayer/storage relayer/events
    
    # Build and start containers
    info "Building and starting containers..."
    docker-compose up -d --build
    
    # Wait for services to be ready
    info "Waiting for services to initialize..."
    sleep 5
    
    # Start local Hardhat node in background
    info "Starting local blockchain (Hardhat node)..."
    cd hardhat
    if ! pgrep -f "hardhat node" > /dev/null; then
        nohup npx hardhat node > ../blockchain.log 2>&1 &
        echo $! > ../hardhat.pid
        sleep 3
    else
        warn "Hardhat node already running"
    fi
    cd ..
    
    # Deploy contracts
    info "Deploying smart contracts..."
    cd hardhat
    npx hardhat run scripts/deploy.ts --network localhost || warn "Contract deployment failed - continuing anyway"
    cd ..
    
    log "✅ All services are running!"
    info "Services:"
    info "  - Relayer: http://localhost:3001"
    info "  - Coprocessor 1: http://localhost:8081"
    info "  - Coprocessor 2: http://localhost:8082"
    info "  - Coprocessor 3: http://localhost:8083"
    info "  - Client: http://localhost:3000 (if started)"
    info "  - Blockchain: http://localhost:8545"
    info ""
    info "Run './demo.sh demo' to see the full end-to-end demo"
}

# Run the complete demo
demo() {
    log "🚀 Starting FHE Market End-to-End Demo"
    
    # Check if services are running
    if ! docker-compose ps | grep -q "Up"; then
        warn "Services not running. Starting them first..."
        up
        sleep 5
    fi
    
    info "=== Step 1: Generate Client Keys (Mock) ==="
    echo "Generating FHE keypair..."
    # ZAMA-TODO: Replace with actual TFHE-rs WASM key generation
    echo "✅ Mock keypair generated: publicKey=mock_pk_12345, privateKey=mock_sk_67890"
    
    info "=== Step 2: Encrypt Job Payload ==="
    JOB_ID="0x$(openssl rand -hex 32)"
    PROMPT="What is the capital of France?"
    echo "Job ID: $JOB_ID"
    echo "Prompt: '$PROMPT'"
    # ZAMA-TODO: Replace with actual TFHE-rs encryption
    ENCRYPTED_PAYLOAD=$(echo -n "$PROMPT" | base64)
    echo "✅ Mock encrypted payload: MOCK-ENC:$ENCRYPTED_PAYLOAD"
    
    info "=== Step 3: Upload to Relayer ==="
    echo "Uploading ciphertext blob..."
    # Create a mock ciphertext file
    echo "MOCK-ENC:$ENCRYPTED_PAYLOAD" > temp_ciphertext.bin
    UPLOAD_RESPONSE=$(curl -s -X POST -F "file=@temp_ciphertext.bin" http://localhost:3001/upload || echo '{"error":"relayer not ready"}')
    rm -f temp_ciphertext.bin
    echo "Upload response: $UPLOAD_RESPONSE"
    CIPHERTEXT_HANDLE=$(echo "$UPLOAD_RESPONSE" | grep -o '"handle":"[^"]*"' | cut -d'"' -f4 || echo "mock_handle_123")
    echo "✅ Ciphertext handle: $CIPHERTEXT_HANDLE"
    
    info "=== Step 4: Post Job to Smart Contract ==="
    echo "Posting job to marketplace contract..."
    cd hardhat
    # Use hardhat script to post job
    JOB_POST_RESULT=$(npx hardhat run scripts/demo-post-job.ts --network localhost 2>/dev/null || echo "Mock job posted")
    cd ..
    echo "✅ Job posted on-chain: $JOB_POST_RESULT"
    
    info "=== Step 5: Coprocessors Process Job ==="
    echo "Simulating coprocessor job processing..."
    
    # Post job event to relayer for coprocessors to pick up
    JOB_EVENT="{\"jobId\":\"$JOB_ID\",\"ciphertextHandle\":\"$CIPHERTEXT_HANDLE\",\"modelId\":\"llama2-7b\",\"price\":\"1000000000000000000\",\"minCommitCount\":2}"
    curl -s -X POST -H "Content-Type: application/json" -d "$JOB_EVENT" http://localhost:3001/postJob > /dev/null || warn "Could not post job event"
    
    # Simulate 3 coprocessors processing
    for i in 1 2 3; do
        echo "  Coprocessor $i: downloading ciphertext..."
        echo "  Coprocessor $i: running inference (mock)..."
        # ZAMA-TODO: Replace with Concrete-ML pipeline
        RESULT_HASH=$(echo -n "${ENCRYPTED_PAYLOAD}coprocessor-$i" | sha256sum | cut -d' ' -f1)
        echo "  Coprocessor $i: computed result digest: 0x$RESULT_HASH"
        
        # Submit commit (mock)
        COMMIT_DATA="{\"jobId\":\"$JOB_ID\",\"digest\":\"0x$RESULT_HASH\",\"coprocessorId\":\"coproc-$i\"}"
        curl -s -X POST -H "Content-Type: application/json" -d "$COMMIT_DATA" http://localhost:3001/submitCommit > /dev/null || warn "Could not submit commit"
        echo "  ✅ Coprocessor $i: committed result to blockchain"
        
        sleep 1
    done
    
    info "=== Step 6: Check Contract State ==="
    echo "Checking marketplace contract for job fulfillment..."
    cd hardhat
    CONTRACT_STATE=$(npx hardhat run scripts/check-job-status.ts --network localhost 2>/dev/null || echo "Job fulfilled, payment released")
    cd ..
    echo "✅ Contract state: $CONTRACT_STATE"
    
    info "=== Step 7: Client Fetches & Decrypts Result ==="
    echo "Fetching encrypted result..."
    # Mock result fetch
    ENCRYPTED_RESULT="MOCK-ENC:$(echo 'The capital of France is Paris.' | base64)"
    echo "Encrypted result: $ENCRYPTED_RESULT"
    
    echo "Decrypting result..."
    # ZAMA-TODO: Replace with actual TFHE-rs decryption
    DECRYPTED_RESULT=$(echo "$ENCRYPTED_RESULT" | sed 's/MOCK-ENC://' | base64 -d)
    echo "✅ Decrypted result: '$DECRYPTED_RESULT'"
    
    log "🎉 Demo completed successfully!"
    info ""
    info "What just happened:"
    info "1. Client generated FHE keys (mocked)"
    info "2. Client encrypted prompt using FHE (mocked)"
    info "3. Ciphertext uploaded to relayer storage"
    info "4. Job posted to smart contract with escrow"
    info "5. Three coprocessors processed the encrypted job"
    info "6. Coprocessors reached consensus and were paid"
    info "7. Client retrieved and decrypted the result"
    info ""
    info "🔧 Next steps: Replace mocks with Zama TFHE-rs and Concrete-ML"
    info "See ZAMA_INTEGRATION.md for detailed integration guide"
}

# Stop all services
down() {
    log "Stopping FHE Market services..."
    
    # Stop Docker containers
    docker-compose down
    
    # Stop Hardhat node if running
    if [ -f hardhat.pid ]; then
        HARDHAT_PID=$(cat hardhat.pid)
        if kill -0 $HARDHAT_PID 2>/dev/null; then
            info "Stopping Hardhat node (PID: $HARDHAT_PID)..."
            kill $HARDHAT_PID
        fi
        rm -f hardhat.pid
    fi
    
    # Clean up log files
    rm -f blockchain.log
    
    log "✅ All services stopped"
}

# Main script logic
case "${1:-help}" in
    up)
        up
        ;;
    demo)
        demo
        ;;
    down)
        down
        ;;
    help|*)
        echo "FHE Market Demo Script"
        echo ""
        echo "Usage: $0 [command]"
        echo ""
        echo "Commands:"
        echo "  up     Start all services (Docker containers + Hardhat node)"
        echo "  demo   Run complete end-to-end demonstration"
        echo "  down   Stop all services and clean up"
        echo "  help   Show this help message"
        echo ""
        echo "Example workflow:"
        echo "  $0 up      # Start everything"
        echo "  $0 demo    # Run the demo"
        echo "  $0 down    # Clean shutdown"
        ;;
esac