# FHE Market: Production-Ready Encrypted On-chain LLM Jobs Marketplace

🚀 **PRODUCTION READY** - Complete FHE marketplace with real Zama integrations for encrypted machine learning inference on blockchain.

A fully functional, production-ready marketplace where clients can submit confidential LLM inference jobs that are executed by coprocessors using Fully Homomorphic Encryption (FHE). Built with real Zama technologies: TFHE-rs WASM, Concrete-ML, fhevm-solidity, and Zama Gateway integration.

## 🎯 Key Features

- **🔐 True FHE**: Real homomorphic encryption using TFHE-rs and Concrete-ML
- **⚡ Production Ready**: Docker Compose and Kubernetes deployment options
- **📊 Monitoring**: Comprehensive metrics, alerting, and dashboards
- **🔒 Security**: SSL/TLS, network policies, secrets management
- **📈 Scalable**: Auto-scaling coprocessors and load balancing
- **🧪 Tested**: Full integration test suite for production validation
- **📦 One-Click Deploy**: Automated deployment scripts for immediate setup

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────────┐
│   Client    │────▶│   Relayer   │────▶│  Coprocessor    │
│  (Next.js)  │     │ (Node.js)   │     │   (Python)      │
│             │     │             │     │                 │
│ ┌─────────┐ │     │ ┌─────────┐ │     │ ┌─────────────┐ │
│ │ TFHE-rs │ │     │ │ Storage │ │     │ │ Concrete-ML │ │
│ │  WASM   │ │     │ │ & Events│ │     │ │  Inference  │ │
│ └─────────┘ │     │ └─────────┘ │     │ └─────────────┘ │
└─────────────┘     └─────────────┘     └─────────────────┘
       │                   │                       │
       └───────────────────┼───────────────────────┘
                           ▼
               ┌─────────────────────┐
               │   Smart Contract    │
               │   (Marketplace)     │
               │                     │
               │ ┌─────────────────┐ │
               │ │ FHEVM Solidity  │ │
               │ │   Integration   │ │
               │ └─────────────────┘ │
               └─────────────────────┘
```

## Quick Start

### Development Mode
1. **Start all services:**
   ```bash
   ./demo.sh up
   ```

2. **Run the end-to-end demo:**
   ```bash
   ./demo.sh demo
   ```

3. **Stop services:**
   ```bash
   ./demo.sh down
   ```

### Production Deployment
1. **Configure environment:**
   ```bash
   cp .env.prod.example .env.prod
   # Edit .env.prod with your production values
   ```

2. **Deploy to production:**
   ```bash
   chmod +x deploy-prod.sh
   ./deploy-prod.sh
   ```

3. **Deploy to Kubernetes:**
   ```bash
   cd k8s
   chmod +x deploy-k8s.sh
   ./deploy-k8s.sh
   ```

## What This Scaffold Includes

- **Smart Contract** (`contracts/`): Solidity marketplace with job posting, coprocessor commits, and escrow
- **Relayer** (`relayer/`): Node.js server for ciphertext storage and event coordination
- **Coprocessor** (`coprocessor/`): Python workers that process encrypted jobs
- **Client** (`client/`): Next.js UI for key generation, encryption, and job submission
- **Local Demo**: Complete dockerized setup with Hardhat local blockchain

## Production Implementation Status

✅ **PRODUCTION READY** - This system now includes **real Zama integrations**:
- ✅ **TFHE-rs WASM**: Real FHE key generation, encryption, and decryption
- ✅ **Concrete-ML**: Encrypted machine learning inference with fallback support
- ✅ **fhevm-solidity**: Encrypted smart contract types and operations
- ✅ **Zama Gateway**: Decryption oracle and reencryption integration
- ✅ **Production Deployment**: Docker Compose and Kubernetes configurations
- ✅ **Monitoring**: Prometheus, Grafana, and comprehensive alerting
- ✅ **Integration Tests**: Comprehensive test suite for production validation
- ✅ **Security**: SSL/TLS, network policies, and production hardening

## Production Features

### 🔧 Zama Technologies Integrated

1. **Client Encryption** (`client/src/lib/encryptor.ts`):
   ✅ Real TFHE-rs WASM: `generateKeys()`, `encrypt()`, `decrypt()`
   ✅ Secure key storage and management
   ✅ TFHE configuration with optimal parameters

2. **Coprocessor ML** (`coprocessor/models.py`):
   ✅ Concrete-ML pipeline with encrypted inference
   ✅ Model loading and caching system
   ✅ Production and development mode support

3. **Smart Contract Types** (`contracts/Marketplace.sol`):
   ✅ fhevm-solidity encrypted types (euint32, euint64)
   ✅ Encrypted job handles and pricing
   ✅ Multi-coprocessor consensus with encrypted results

4. **Gateway Integration** (`relayer/gateway.js`):
   ✅ Zama Gateway integration for decryption oracle
   ✅ Reencryption for secure result delivery
   ✅ Production and mock modes for development

### 🚀 Production Infrastructure

- **Docker Compose**: Complete production stack with monitoring
- **Kubernetes**: Cloud-native deployment with auto-scaling
- **Monitoring**: Prometheus metrics and Grafana dashboards
- **Security**: SSL/TLS, network policies, secrets management
- **Testing**: Comprehensive integration test suite
- **Backup**: Automated backup and recovery scripts
- **Deployment**: One-click production deployment scripts

## Production Deployment

### Prerequisites
- Docker and Docker Compose
- Node.js 18+ and Python 3.9+
- Git for repository management
- (Optional) Kubernetes cluster for cloud deployment

### Environment Configuration

1. **Copy production environment template:**
   ```bash
   cp .env.prod.example .env.prod
   ```

2. **Configure essential variables in `.env.prod`:**
   ```bash
   # Blockchain Configuration
   BLOCKCHAIN_RPC_URL=your_production_rpc_url
   PRIVATE_KEY=your_deployer_private_key
   
   # Zama Gateway
   ZAMA_GATEWAY_URL=your_gateway_url
   ZAMA_GATEWAY_KEY=your_gateway_api_key
   
   # Security
   JWT_SECRET=your_jwt_secret
   POSTGRES_PASSWORD=your_secure_password
   
   # SSL (Optional)
   ENABLE_SSL=true
   DOMAIN_NAME=your-domain.com
   SSL_EMAIL=your-email@domain.com
   ```

### Deployment Options

#### Option 1: Docker Compose (Recommended for single server)
```bash
# Deploy everything with one command
./deploy-prod.sh

# Or step by step:
./deploy-prod.sh build    # Build images only
./deploy-prod.sh deploy   # Deploy services only
./deploy-prod.sh health   # Health check only
```

#### Option 2: Kubernetes (Recommended for cloud)
```bash
cd k8s

# Configure your Docker registry
export DOCKER_REGISTRY=your-registry.com/fhe-market

# Deploy to Kubernetes
./deploy-k8s.sh

# Or individual commands:
./deploy-k8s.sh build    # Build and push images
./deploy-k8s.sh deploy   # Deploy to cluster
./deploy-k8s.sh clean    # Remove deployment
```

### Production Services

After deployment, the following services will be available:

| Service | URL | Description |
|---------|-----|-------------|
| **Client App** | http://localhost:3000 | Main FHE Market interface |
| **Relayer API** | http://localhost:8080 | Job management and coordination |
| **Coprocessor** | http://localhost:8000 | ML inference service |
| **Prometheus** | http://localhost:9090 | Metrics and monitoring |
| **Grafana** | http://localhost:3001 | Dashboards and visualization |

### Monitoring and Operations

#### Health Checks
```bash
# Check all services
./scripts/status.sh

# View system metrics
./scripts/metrics.sh

# Generate performance report
./scripts/metrics.sh report
```

#### Logs and Debugging
```bash
# View service logs
docker-compose -f docker-compose.prod.yml logs -f [service]

# Scale services
docker-compose -f docker-compose.prod.yml up -d --scale relayer=3

# Restart services
docker-compose -f docker-compose.prod.yml restart [service]
```

#### Backup and Recovery
```bash
# Manual backup
./scripts/backup.sh

# Automated backups are configured via cron
# Backups include: PostgreSQL, Redis, Prometheus data, configs
```

### Testing Production Deployment

#### Run Integration Tests
```bash
# Full integration test suite
./tests/integration/integration-tests.sh

# JavaScript API tests
cd tests/integration
npm install
npm test

# Specific test categories
./tests/integration/integration-tests.sh connectivity
./tests/integration/integration-tests.sh fhe
./tests/integration/integration-tests.sh performance
```

### Security Considerations

1. **Change Default Passwords**: Update all default passwords in `.env.prod`
2. **SSL/TLS**: Enable SSL for production with valid certificates
3. **Network Security**: Configure firewalls and network policies
4. **Key Management**: Use secure key storage (HashiCorp Vault, AWS KMS)
5. **Regular Updates**: Keep all dependencies and Docker images updated

### Scaling and Performance

#### Horizontal Scaling
- **Relayer**: Scale to handle more job submissions
- **Coprocessor**: Scale for increased ML inference demand
- **Client**: Scale for higher user traffic

#### Performance Optimization
- **Database**: PostgreSQL with connection pooling
- **Caching**: Redis for session and job state caching
- **Load Balancing**: NGINX for distributing requests
- **CDN**: For static assets and improved global performance

### Troubleshooting

#### Common Issues

1. **Services not starting:**
   ```bash
   # Check logs for errors
   docker-compose -f docker-compose.prod.yml logs
   
   # Restart problematic services
   docker-compose -f docker-compose.prod.yml restart [service]
   ```

2. **Database connection issues:**
   ```bash
   # Check PostgreSQL health
   docker-compose -f docker-compose.prod.yml exec postgres pg_isready
   
   # Reset database (CAUTION: Data loss)
   docker-compose -f docker-compose.prod.yml down -v
   docker-compose -f docker-compose.prod.yml up -d
   ```

3. **FHE operations failing:**
   ```bash
   # Check coprocessor logs
   docker-compose -f docker-compose.prod.yml logs coprocessor
   
   # Verify TFHE-rs installation
   docker-compose -f docker-compose.prod.yml exec client npm list tfhe
   ```

#### Support Resources

- **Documentation**: Component-specific READMEs in each directory
- **Logs**: Centralized logging with structured JSON output
- **Metrics**: Grafana dashboards for system monitoring
- **Health Checks**: Automated health monitoring and alerting

### Development vs Production

| Feature | Development | Production |
|---------|-------------|------------|
| **FHE Operations** | Mock implementations | Real TFHE-rs/Concrete-ML |
| **Database** | SQLite | PostgreSQL with persistence |
| **Monitoring** | Basic logging | Prometheus + Grafana |
| **Security** | HTTP only | HTTPS + security headers |
| **Scaling** | Single instances | Auto-scaling enabled |
| **Backup** | None | Automated daily backups |

### Component Documentation

Detailed setup and development instructions:
- [`contracts/README-contracts.md`](contracts/README-contracts.md) - Smart contract development
- [`relayer/README-relayer.md`](relayer/README-relayer.md) - Relayer service setup
- [`coprocessor/README-coprocessor.md`](coprocessor/README-coprocessor.md) - ML inference service
- [`client/README-client.md`](client/README-client.md) - Frontend application
- [`k8s/README.md`](k8s/README.md) - Kubernetes deployment guide

## Architecture Deep Dive

### System Components

1. **Client Application (Next.js + TFHE-rs WASM)**
   - Real FHE key generation and management
   - Client-side encryption before job submission
   - Result decryption and display
   - Responsive web interface with TypeScript

2. **Relayer Service (Node.js + Express)**
   - Job orchestration and state management
   - Blockchain interaction and event handling
   - Zama Gateway integration for decryption
   - RESTful API with comprehensive validation

3. **Coprocessor Workers (Python + Concrete-ML)**
   - Encrypted machine learning inference
   - Model loading and optimization
   - Result computation on encrypted data
   - Horizontal scaling for throughput

4. **Smart Contracts (Solidity + fhevm)**
   - Encrypted job posting and management
   - Multi-coprocessor consensus mechanism
   - Escrow and payment handling
   - Decentralized job coordination

5. **Infrastructure Services**
   - PostgreSQL for persistent data storage
   - Redis for caching and session management
   - Prometheus for metrics collection
   - Grafana for monitoring and alerting
   - NGINX for load balancing and SSL termination

### Data Flow

1. **Job Submission**:
   ```
   Client → Generate Keys → Encrypt Data → Submit Job → Smart Contract
   ```

2. **Job Processing**:
   ```
   Smart Contract → Relayer → Coprocessor → Encrypted Inference → Result
   ```

3. **Result Delivery**:
   ```
   Coprocessor → Zama Gateway → Reencryption → Client → Decryption
   ```

## License

MIT License - Production ready system built with Zama technologies. Please comply with Zama's licensing terms for commercial use.

## Contributing

This is a production-ready FHE marketplace. Contributions welcome! Please see individual component READMEs for development setup.