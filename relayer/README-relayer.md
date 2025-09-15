# Relayer

The relayer is a Node.js Express server that acts as a coordination layer between clients, coprocessors, and the blockchain. It handles ciphertext storage, event management, and provides a gateway for the FHE marketplace.

## Architecture

```
┌─────────────┐    ┌─────────────┐    ┌─────────────────┐
│   Client    │───▶│   Relayer   │───▶│  Coprocessor    │
│             │    │             │    │                 │
│ ┌─────────┐ │    │ ┌─────────┐ │    │ ┌─────────────┐ │
│ │ Upload  │ │    │ │ Storage │ │    │ │   Download  │ │
│ │ Cipher  │ │    │ │ & Event │ │    │ │ & Process   │ │
│ └─────────┘ │    │ │ Mgmt    │ │    │ └─────────────┘ │
└─────────────┘    │ └─────────┘ │    └─────────────────┘
                   │             │
                   │ ┌─────────┐ │    ┌─────────────────┐
                   │ │Blockchain│ │───▶│ Smart Contract  │
                   │ │Interface │ │    │   (Commits)     │
                   │ └─────────┘ │    └─────────────────┘
                   └─────────────┘
```

## Features

- **Ciphertext Storage**: Secure blob storage for encrypted job payloads and results
- **Event Coordination**: Job event broadcasting to multiple coprocessors
- **Blockchain Gateway**: Mock interface to smart contract (ready for Web3 integration)
- **RESTful API**: Clean HTTP endpoints for all operations
- **File Management**: Automatic cleanup and organization of stored data
- **Health Monitoring**: Built-in health checks and metrics

## API Endpoints

### Storage & Retrieval

#### POST /upload
Upload a ciphertext blob.

**Request:**
- Content-Type: `multipart/form-data`
- Body: File in `file` field

**Response:**
```json
{
  "handle": "a1b2c3d4...",
  "size": 1024,
  "filename": "a1b2c3d4....bin",
  "uploadTime": "2025-09-15T09:45:00.000Z"
}
```

#### GET /results/:handle
Download a ciphertext blob or result.

**Response:** Binary data stream

### Job Management

#### POST /postJob
Post a new job to the marketplace.

**Request Body:**
```json
{
  "jobId": "0x123...",
  "ciphertextHandle": "a1b2c3d4...",
  "modelId": "llama2-7b",
  "price": "1000000000000000000",
  "minCommitCount": 2
}
```

**Response:**
```json
{
  "eventId": "event-uuid",
  "jobId": "0x123...",
  "status": "job_posted",
  "message": "Job successfully posted and broadcasted to coprocessors"
}
```

#### GET /events
Get events for coprocessor polling.

**Query Parameters:**
- `since`: ISO timestamp to filter events
- `limit`: Maximum number of events (default: 100)

**Response:**
```json
[
  {
    "id": "event-uuid",
    "type": "job_posted", 
    "jobId": "0x123...",
    "ciphertextHandle": "a1b2c3d4...",
    "timestamp": "2025-09-15T09:45:00.000Z"
  }
]
```

### Coprocessor Interface

#### POST /submitCommit
Submit a computation result commit.

**Request Body:**
```json
{
  "jobId": "0x123...",
  "digest": "0xabcd...",
  "resultHandle": "result123...",
  "coprocessorId": "coproc-1"
}
```

**Response:**
```json
{
  "success": true,
  "txHash": "0xdef456...",
  "message": "Commit submitted to blockchain"
}
```

#### GET /jobs/:jobId/status
Get job status and commit information.

**Response:**
```json
{
  "jobId": "0x123...",
  "status": "pending",
  "commits": 2,
  "digestCounts": {
    "0xabcd...": 2
  },
  "minCommitCount": 2,
  "coprocessors": ["coproc-1", "coproc-2"]
}
```

### Monitoring

#### GET /health
Health check endpoint.

**Response:**
```json
{
  "status": "healthy",
  "uptime": 3600,
  "timestamp": "2025-09-15T09:45:00.000Z",
  "version": "1.0.0"
}
```

#### GET /stats
Get usage statistics and metrics.

**Response:**
```json
{
  "uptime": 3600,
  "jobsPosted": 10,
  "commitsReceived": 25,
  "filesStored": 15,
  "totalStorageBytes": 1048576,
  "eventsProcessed": 35,
  "activeJobs": 3
}
```

## Setup & Development

### Local Development

1. **Install dependencies:**
```bash
cd relayer
npm install
```

2. **Start development server:**
```bash
npm run dev
```

3. **Start production server:**
```bash
npm start
```

### Docker Development

```bash
# Build image
docker build -t fhe-relayer .

# Run container
docker run -p 3001:3001 \
  -v $(pwd)/storage:/app/storage \
  -v $(pwd)/events:/app/events \
  fhe-relayer
```

## Configuration

Environment variables:

- `PORT`: Server port (default: 3001)
- `NODE_ENV`: Environment mode (development/production)
- `BLOCKCHAIN_URL`: Blockchain RPC URL (default: http://localhost:8545)

## Storage Structure

```
relayer/
├── storage/          # Ciphertext blobs
│   ├── a1b2c3d4....bin
│   └── e5f6g7h8....bin
├── events/           # Job events (JSON files)
│   ├── event-1.json
│   └── event-2.json
└── server.js
```

## 🔧 Zama Integration TODOs

### Blockchain Integration

Replace mock blockchain calls with real Web3 integration:

```javascript
// ZAMA-TODO: Replace mockBlockchainCall with:
const { ethers } = require('ethers');

const provider = new ethers.providers.JsonRpcProvider(BLOCKCHAIN_URL);
const marketplace = new ethers.Contract(contractAddress, abi, provider);

async function submitCommit(jobId, digest) {
  const tx = await marketplace.commit(jobId, digest);
  return await tx.wait();
}
```

### Gateway Integration

Integrate with Zama Gateway for decryption oracle:

```javascript
// ZAMA-TODO: Add Gateway integration
const gateway = new ZamaGateway(gatewayUrl);

app.post('/decrypt', async (req, res) => {
  const { ciphertext, publicKey } = req.body;
  const result = await gateway.requestDecryption(ciphertext, publicKey);
  res.json({ result });
});
```

### Ciphertext Validation

Add proper TFHE-rs ciphertext format validation:

```javascript
// ZAMA-TODO: Validate ciphertext format
function validateCiphertext(buffer) {
  // Check TFHE-rs magic bytes and structure
  return tfheRs.validateCiphertext(buffer);
}
```

## Testing

### Unit Tests
```bash
npm test
```

### Integration Tests
```bash
# Test with curl
curl -X POST -F "file=@test.bin" http://localhost:3001/upload

curl -X POST -H "Content-Type: application/json" \
  -d '{"jobId":"test123","ciphertextHandle":"abc123","minCommitCount":1}' \
  http://localhost:3001/postJob

curl http://localhost:3001/events
```

### Load Testing
```bash
# Use Apache Bench for load testing
ab -n 1000 -c 10 http://localhost:3001/health
```

## Security Considerations

- **File Upload Limits**: 100MB max file size to prevent DoS
- **CORS Configuration**: Properly configured for production
- **Helmet Security**: HTTP security headers enabled
- **Input Validation**: All endpoints validate required fields
- **Error Handling**: No sensitive information leaked in errors
- **Rate Limiting**: Consider adding rate limiting for production

## Deployment

### Docker Compose
The relayer is included in the main `docker-compose.yml`:

```yaml
services:
  relayer:
    build: ./relayer
    ports:
      - "3001:3001"
    volumes:
      - ./relayer/storage:/app/storage
      - ./relayer/events:/app/events
```

### Production Considerations

1. **Persistent Storage**: Mount volumes for storage and events
2. **Load Balancing**: Use nginx or similar for multiple instances
3. **Database**: Replace file-based storage with Redis/PostgreSQL
4. **Monitoring**: Add Prometheus metrics and logging
5. **Backup**: Regular backup of storage directory

## Troubleshooting

**Common Issues:**

1. **Port conflicts**: Change PORT environment variable
2. **Storage permissions**: Ensure Docker has write access to volumes
3. **Large file uploads**: Increase upload limits if needed
4. **Memory usage**: Monitor for large file accumulation

**Logs:**
```bash
# View logs
docker logs <container_id>

# Follow logs
docker logs -f <container_id>
```

## Performance

- **Concurrent uploads**: Handles multiple file uploads simultaneously
- **Event polling**: Efficient timestamp-based event filtering
- **Memory usage**: Minimal memory footprint with streaming file handling
- **Storage**: Automatic file cleanup (implement retention policies)

The relayer is designed to be horizontally scalable and can handle high throughput job processing for the FHE marketplace.