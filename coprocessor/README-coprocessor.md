# Coprocessor

The coprocessor is a Python-based worker that processes encrypted jobs using Fully Homomorphic Encryption (FHE). It polls for new jobs, downloads ciphertext, runs ML inference, and submits results back to the marketplace.

## Architecture

```
┌─────────────┐    ┌─────────────┐    ┌─────────────────┐    ┌──────────────┐
│   Relayer   │───▶│ Coprocessor │───▶│  Concrete-ML    │───▶│ Smart Contract│
│  (Events)   │    │  (Worker)   │    │  (Inference)    │    │  (Commit)     │
└─────────────┘    └─────────────┘    └─────────────────┘    └──────────────┘
```

## Current Implementation (MVP Mock)

The coprocessor currently uses **mock implementations** for FHE components:

- ✅ Job polling and event handling
- ✅ Ciphertext download/upload workflows  
- ✅ Result digest computation and consensus
- ✅ Smart contract integration via relayer
- ⚠️ **MOCK**: FHE inference (simple text processing)
- ⚠️ **MOCK**: Ciphertext format (base64 encoding)

## Setup & Development

### Local Development

1. **Install dependencies:**
```bash
cd coprocessor
pip install -r requirements.txt
```

2. **Run locally:**
```bash
export COPROCESSOR_ID=coproc-dev
export RELAYER_URL=http://localhost:3001
python server.py
```

3. **Test endpoints:**
```bash
# Health check
curl http://localhost:8080/health

# Status
curl http://localhost:8080/status

# Manual job processing (for testing)
curl -X POST http://localhost:8080/process \
  -H "Content-Type: application/json" \
  -d '{"jobId": "test123", "ciphertextHandle": "handle123"}'
```

### Docker Development

```bash
# Build image
docker build -t fhe-coprocessor .

# Run container
docker run -p 8080:8080 \
  -e COPROCESSOR_ID=coproc-1 \
  -e RELAYER_URL=http://host.docker.internal:3001 \
  fhe-coprocessor
```

## Configuration

Environment variables:

- `COPROCESSOR_ID`: Unique identifier for this coprocessor instance
- `RELAYER_URL`: URL of the relayer service (default: http://localhost:3001)
- `PORT`: HTTP server port (default: 8080)
- `BLOCKCHAIN_URL`: Blockchain RPC URL (default: http://localhost:8545)
- `POLL_INTERVAL`: Job polling interval in seconds (default: 5)

## Job Processing Flow

1. **Poll for Jobs**: Continuously polls relayer `/events` endpoint
2. **Download Ciphertext**: Fetches encrypted job payload from relayer storage
3. **FHE Inference**: Processes ciphertext using Concrete-ML (mocked)
4. **Upload Result**: Stores encrypted result back to relayer storage
5. **Submit Commit**: Sends result digest to smart contract via relayer
6. **Consensus**: Multiple coprocessors must agree on result for payment

## 🔧 Zama Integration TODOs

### Replace Mock Inference with Concrete-ML

Current mock implementation in `mock_fhe_inference()` needs to be replaced with:

```python
from concrete.ml.sklearn import LinearRegression
from concrete.ml.deployment import FHEModelDev

# ZAMA-TODO: Load pre-trained quantized model
model = FHEModelDev.load("model_path")

# ZAMA-TODO: Process encrypted input
encrypted_result = model.run(ciphertext_blob, fhe="execute")

# ZAMA-TODO: Export as TFHE-rs format
return encrypted_result.serialize()
```

### Integration Steps

1. **Model Training**: Train and quantize ML model using Concrete-ML
2. **Model Deployment**: Package model for FHE inference
3. **Ciphertext Format**: Use proper TFHE-rs ciphertext serialization
4. **Key Management**: Integrate with client public keys for result encryption
5. **Performance**: Optimize inference time and memory usage

### References

- [Concrete-ML Documentation](https://docs.zama.ai/concrete-ml)
- [Concrete-ML GitHub](https://github.com/zama-ai/concrete-ml)
- [TFHE-rs](https://github.com/zama-ai/tfhe-rs)
- [FHE Development Guide](https://docs.zama.ai/concrete/getting-started)

## API Endpoints

### GET /health
Health check endpoint for container orchestration.

**Response:**
```json
{
  "status": "healthy",
  "coprocessor_id": "coproc-1",
  "jobs_processed": 5,
  "is_running": true
}
```

### GET /status  
Detailed status and metrics.

**Response:**
```json
{
  "coprocessor_id": "coproc-1",
  "relayer_url": "http://localhost:3001",
  "jobs_processed": 5,
  "processed_job_ids": ["job1", "job2", "job3"],
  "is_running": true,
  "poll_interval": 5
}
```

### POST /process
Manually trigger job processing (for testing).

**Request Body:**
```json
{
  "jobId": "0x123...",
  "ciphertextHandle": "handle123",
  "modelId": "llama2-7b"
}
```

## Deployment

The coprocessor is designed to run as a horizontally scalable service:

- Multiple instances can process jobs concurrently
- Each instance has a unique `COPROCESSOR_ID`
- Consensus mechanism prevents double-spending
- Docker-ready with health checks for orchestration

## Security Notes

- Processes only encrypted data (no plaintext exposure)
- Result digests ensure tamper-proof consensus  
- Isolated processing environment
- No persistent storage of sensitive data
- All communication over HTTPS in production

## Development & Testing

Run the test suite:
```bash
# Unit tests (when implemented)
python -m pytest tests/

# Integration test with mock relayer
python test_integration.py
```

## Troubleshooting

**Common Issues:**

1. **Connection to relayer fails**: Check `RELAYER_URL` and network connectivity
2. **Job polling stops**: Check logs for exceptions, restart if needed
3. **Out of memory**: Reduce batch size or optimize model size
4. **Slow inference**: Check CPU/GPU resources and model complexity

**Logs:**
```bash
# View container logs
docker logs <container_id>

# Follow logs in real-time  
docker logs -f <container_id>
```