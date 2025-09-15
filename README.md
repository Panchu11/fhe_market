# FHE Market: Encrypted On-chain LLM Jobs Marketplace

A minimal, zero-cost, end-to-end scaffold for an encrypted marketplace where clients can submit confidential LLM inference jobs that are executed by coprocessors using Fully Homomorphic Encryption (FHE).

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

## Quickstart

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

## What This Scaffold Includes

- **Smart Contract** (`contracts/`): Solidity marketplace with job posting, coprocessor commits, and escrow
- **Relayer** (`relayer/`): Node.js server for ciphertext storage and event coordination
- **Coprocessor** (`coprocessor/`): Python workers that process encrypted jobs
- **Client** (`client/`): Next.js UI for key generation, encryption, and job submission
- **Local Demo**: Complete dockerized setup with Hardhat local blockchain

## Current State (MVP Mock)

This scaffold uses **mock implementations** for FHE components:
- ✅ Smart contract escrow and job coordination
- ✅ Multi-coprocessor consensus mechanism
- ✅ Client-side encryption stubs
- ✅ Result decryption stubs
- ⚠️ **MOCK**: Key generation (uses random values)
- ⚠️ **MOCK**: Encryption/decryption (base64 wrapping)
- ⚠️ **MOCK**: ML inference (SHA256 hash)

## Next Steps & Integration TODOs

### 🔧 Zama Integration Points

1. **Client Encryption** (`client/src/lib/encryptor.ts`):
   - Replace mock with TFHE-rs WASM: `generateKeys()`, `encrypt()`, `decrypt()`
   - Reference: [tfhe-rs WASM docs](https://github.com/zama-ai/tfhe-rs)

2. **Coprocessor ML** (`coprocessor/server.py`):
   - Replace mock inference with Concrete-ML pipeline
   - Load quantized model → predict on ciphertext → export TFHE-rs format
   - Reference: [Concrete-ML](https://github.com/zama-ai/concrete-ml)

3. **Smart Contract Types** (`contracts/Marketplace.sol`):
   - Integrate fhevm-solidity encrypted types for handles
   - Replace bytes32 handles with encrypted uint types
   - Reference: [fhevm-solidity](https://github.com/zama-ai/fhevm-solidity)

4. **Gateway Integration**:
   - Connect to Zama Gateway for decryption oracle
   - Implement reencryption for result delivery

### 📋 Implementation Tasks
- [ ] Replace all `// ZAMA-TODO:` comments with real integrations
- [ ] Add encrypted type validation in contracts
- [ ] Implement proper key management and reencryption
- [ ] Add model registry and versioning
- [ ] Implement pricing and reputation systems
- [ ] Add comprehensive error handling and retries

## Development

Each component has its own README with detailed setup instructions:
- [`contracts/README-contracts.md`](contracts/README-contracts.md)
- [`relayer/README-relayer.md`](relayer/README-relayer.md)
- [`coprocessor/README-coprocessor.md`](coprocessor/README-coprocessor.md)
- [`client/README-client.md`](client/README-client.md)

## License

MIT License - Demo/research use only. Do not use Zama IP commercially without contacting Zama.

## Contributing

This is an MVP scaffold. See `ZAMA_INTEGRATION.md` for detailed integration points with Zama repositories.