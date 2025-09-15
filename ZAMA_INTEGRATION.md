# Zama Integration Guide

This document provides detailed instructions for integrating Zama FHE technologies into the FHE Market MVP scaffold.

## Overview

The current scaffold uses **mock implementations** for all FHE operations. This guide shows exactly where and how to replace these mocks with real Zama libraries.

## 🎯 Integration Points

### 1. Client-Side Encryption (TFHE-rs WASM)

**File:** `client/src/lib/encryptor.ts`

**Current Mock Implementation:**
```typescript
// Mock key generation
export function generateKeys(): KeyPair {
  const publicKey = generateRandomHex(32);
  const privateKey = generateRandomHex(32);
  return {
    publicKey: `mock_pk_${publicKey}`,
    privateKey: `mock_sk_${privateKey}`
  };
}

// Mock encryption  
export function encrypt(publicKey: string, plaintext: string): EncryptedData {
  const plaintextBase64 = base64Encode(plaintext);
  const mockCiphertext = base64Encode(`MOCK-ENC:${plaintextBase64}`);
  return { ciphertext: mockCiphertext, publicKey, nonce: generateRandomHex(16) };
}
```

**Zama Integration:**
```typescript
import init, { 
  TfheClientKey, 
  TfhePublicKey, 
  TfheCiphertext,
  generate_keys 
} from 'tfhe-wasm';

// Real TFHE-rs key generation
export async function generateKeys(): Promise<KeyPair> {
  await init(); // Initialize WASM
  
  const clientKey = TfheClientKey.generate();
  const publicKey = TfhePublicKey.from(clientKey);
  
  return {
    publicKey: publicKey.serialize(),
    privateKey: clientKey.serialize()
  };
}

// Real TFHE-rs encryption
export function encrypt(publicKey: string, plaintext: string): EncryptedData {
  const pk = TfhePublicKey.deserialize(publicKey);
  const encrypted = pk.encrypt_ascii(plaintext);
  
  return {
    ciphertext: encrypted.serialize(),
    publicKey: publicKey,
    nonce: encrypted.getNonce()
  };
}

// Real TFHE-rs decryption
export function decrypt(privateKey: string, encryptedData: EncryptedData): string {
  const clientKey = TfheClientKey.deserialize(privateKey);
  const ciphertext = TfheCiphertext.deserialize(encryptedData.ciphertext);
  
  return clientKey.decrypt_ascii(ciphertext);
}
```

**Installation:**
```bash
cd client
npm install tfhe-wasm
```

**Documentation:** [TFHE-rs WASM Documentation](https://github.com/zama-ai/tfhe-rs/tree/main/tfhe-wasm)

### 2. Coprocessor ML Inference (Concrete-ML)

**File:** `coprocessor/server.py`

**Current Mock Implementation:**
```python
def mock_fhe_inference(self, ciphertext_blob: bytes) -> bytes:
    # Mock inference: Create deterministic "encrypted" result
    mock_input = ciphertext_blob.decode('utf-8', errors='ignore')
    
    if "capital of France" in mock_input:
        mock_result = "The capital of France is Paris."
    else:
        mock_result = f"Processed query: {mock_input[:50]}..."
    
    encrypted_result = f"MOCK-ENC-{self.coprocessor_id}:" + base64.b64encode(mock_result.encode()).decode()
    return encrypted_result.encode()
```

**Zama Integration:**
```python
from concrete.ml.sklearn import LinearRegression
from concrete.ml.deployment import FHEModelDev
import concrete.numpy as cnp

class ConcreteMLInference:
    def __init__(self, model_path: str):
        # Load pre-trained quantized model
        self.model = FHEModelDev.load(model_path)
        
    def fhe_inference(self, ciphertext_blob: bytes) -> bytes:
        """Run FHE inference on encrypted input"""
        
        # Deserialize TFHE-rs ciphertext
        encrypted_input = self.deserialize_tfhe_ciphertext(ciphertext_blob)
        
        # Run inference in FHE
        encrypted_result = self.model.run(encrypted_input, fhe="execute")
        
        # Serialize result back to TFHE-rs format
        return self.serialize_tfhe_ciphertext(encrypted_result)
    
    def deserialize_tfhe_ciphertext(self, data: bytes):
        """Convert TFHE-rs ciphertext to Concrete format"""
        # Implementation depends on your specific model input format
        pass
        
    def serialize_tfhe_ciphertext(self, result) -> bytes:
        """Convert Concrete result to TFHE-rs ciphertext format"""
        # Implementation depends on your specific model output format
        return result.serialize()

# Replace the mock function:
def concrete_ml_inference(self, ciphertext_blob: bytes) -> bytes:
    inference_engine = ConcreteMLInference("path/to/quantized/model")
    return inference_engine.fhe_inference(ciphertext_blob)
```

**Installation:**
```bash
cd coprocessor
pip install concrete-ml
```

**Model Training Pipeline:**
```python
# Train and quantize your model
from concrete.ml.sklearn import LinearRegression
from concrete.ml.deployment import FHEModelDev

# Train model
model = LinearRegression(n_bits=8)
model.fit(X_train, y_train)

# Compile for FHE
model.compile(X_train)

# Deploy model
FHEModelDev.save(model, "path/to/model")
```

**Documentation:** [Concrete-ML Documentation](https://docs.zama.ai/concrete-ml)

### 3. Smart Contract Types (fhevm-solidity)

**File:** `contracts/Marketplace.sol`

**Current Mock Implementation:**
```solidity
struct Job {
    bytes32 id;
    address client;
    bytes32 ciphertextHandle;    // Mock handle
    address token;
    uint256 price;
    uint8 minCommitCount;
    bool fulfilled;
}

mapping(bytes32 => bytes32) public winningDigest;  // Mock digest
```

**Zama Integration:**
```solidity
import "fhevm/lib/TFHE.sol";

struct Job {
    bytes32 id;
    address client;
    euint32 ciphertextHandle;    // Encrypted handle
    address token;
    euint64 price;               // Encrypted price
    uint8 minCommitCount;
    bool fulfilled;
}

mapping(bytes32 => euint256) public winningDigest;  // Encrypted digest

function postJob(
    bytes32 id, 
    bytes calldata encryptedHandle,  // Encrypted input
    bytes calldata encryptedPrice,   // Encrypted input
    uint8 minCommitCount
) external {
    euint32 cipherHandle = TFHE.asEuint32(encryptedHandle);
    euint64 cipherPrice = TFHE.asEuint64(encryptedPrice);
    
    jobs[id] = Job({
        id: id,
        client: msg.sender,
        ciphertextHandle: cipherHandle,
        token: address(0), // Use FHEVM native token
        price: cipherPrice,
        minCommitCount: minCommitCount,
        fulfilled: false
    });
}

function commit(bytes32 jobId, bytes calldata encryptedDigest) external {
    euint256 digest = TFHE.asEuint256(encryptedDigest);
    
    // Encrypted comparison for consensus
    ebool isMatch = TFHE.eq(digest, winningDigest[jobId]);
    
    // Conditional payment based on encrypted consensus
    TFHE.optReq(isMatch);
}
```

**Installation:**
```bash
cd hardhat
npm install fhevm-solidity
```

**Documentation:** [fhevm-solidity Documentation](https://github.com/zama-ai/fhevm-solidity)

### 4. Gateway Integration (Decryption Oracle)

**File:** `relayer/server.js`

**Current Mock Implementation:**
```javascript
// Mock blockchain commit call
async function mockBlockchainCall(method, params) {
  log(`[MOCK] Blockchain call: ${method}(${JSON.stringify(params)})`);
  return { txHash: `0x${crypto.randomBytes(32).toString('hex')}`, success: true };
}
```

**Zama Integration:**
```javascript
const { ZamaGateway } = require('@zama-ai/gateway-sdk');

class ZamaGatewayIntegration {
  constructor(gatewayUrl, relayerPrivateKey) {
    this.gateway = new ZamaGateway(gatewayUrl);
    this.relayerKey = relayerPrivateKey;
  }
  
  async requestDecryption(ciphertext, publicKey) {
    // Request decryption from Zama Gateway
    const decryptionRequest = await this.gateway.requestDecryption({
      ciphertext: ciphertext,
      publicKey: publicKey,
      requester: this.relayerKey
    });
    
    return decryptionRequest.id;
  }
  
  async getDecryptionResult(requestId) {
    // Poll for decryption result
    return await this.gateway.getDecryptionResult(requestId);
  }
  
  async reencryptForClient(plaintext, clientPublicKey) {
    // Re-encrypt result for client
    return await this.gateway.reencrypt(plaintext, clientPublicKey);
  }
}

// Add new endpoint for result decryption
app.post('/decrypt', async (req, res) => {
  try {
    const { ciphertext, publicKey } = req.body;
    const requestId = await gateway.requestDecryption(ciphertext, publicKey);
    
    // Store request for polling
    res.json({ requestId, status: 'pending' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

**Documentation:** [Zama Gateway Documentation](https://docs.zama.ai/gateway)

## 📦 Repository Dependencies

### Required Zama Repositories

Clone these repositories for development:

```bash
# TFHE-rs (Core FHE library)
git clone https://github.com/zama-ai/tfhe-rs.git

# Concrete-ML (FHE Machine Learning)
git clone https://github.com/zama-ai/concrete-ml.git

# fhevm-solidity (Solidity FHE types)
git clone https://github.com/zama-ai/fhevm-solidity.git

# Gateway SDK (Decryption oracle)
git clone https://github.com/zama-ai/gateway-sdk.git
```

### Package Installation

```bash
# Client dependencies
cd client
npm install tfhe-wasm @zama-ai/gateway-sdk

# Coprocessor dependencies  
cd ../coprocessor
pip install concrete-ml tfhe

# Smart contract dependencies
cd ../hardhat
npm install fhevm-solidity

# Relayer dependencies
cd ../relayer  
npm install @zama-ai/gateway-sdk
```

## 🔄 Migration Checklist

### Phase 1: Client Integration
- [ ] Install TFHE-rs WASM package
- [ ] Replace mock key generation with TFHE-rs
- [ ] Replace mock encryption/decryption  
- [ ] Add WASM initialization handling
- [ ] Test key generation and encryption flows
- [ ] Add proper error handling for WASM operations

### Phase 2: Coprocessor Integration
- [ ] Install Concrete-ML
- [ ] Train and quantize ML model
- [ ] Replace mock inference with Concrete-ML pipeline
- [ ] Implement TFHE-rs ciphertext serialization
- [ ] Add model loading and initialization
- [ ] Test FHE inference pipeline

### Phase 3: Smart Contract Integration  
- [ ] Install fhevm-solidity
- [ ] Replace bytes32 handles with encrypted types
- [ ] Implement encrypted consensus mechanism
- [ ] Add encrypted access control
- [ ] Deploy to FHEVM-compatible network
- [ ] Test encrypted smart contract operations

### Phase 4: Gateway Integration
- [ ] Set up Zama Gateway instance
- [ ] Install Gateway SDK
- [ ] Implement decryption oracle requests
- [ ] Add re-encryption for result delivery
- [ ] Test end-to-end encrypted workflow

### Phase 5: Integration Testing
- [ ] End-to-end encrypted job submission
- [ ] Multi-coprocessor consensus testing
- [ ] Client result decryption verification
- [ ] Performance benchmarking
- [ ] Security audit and testing

## 🚀 Quick Start Integration

### Minimal Working Example

Start with client-side integration for immediate results:

1. **Install TFHE-rs WASM:**
```bash
cd client
npm install tfhe-wasm
```

2. **Replace one function at a time:**
```typescript
// Start with key generation
import init, { TfheClientKey, TfhePublicKey } from 'tfhe-wasm';

export async function generateKeys(): Promise<KeyPair> {
  await init();
  const clientKey = TfheClientKey.generate();
  const publicKey = TfhePublicKey.from(clientKey);
  return {
    publicKey: publicKey.serialize(),
    privateKey: clientKey.serialize()
  };
}
```

3. **Test incrementally:**
```bash
npm run dev
# Test key generation in browser console
```

### Production Deployment

For production deployment with real FHE:

1. **Network Requirements:**
   - FHEVM-compatible blockchain network
   - Zama Gateway service endpoint
   - Sufficient computational resources for FHE operations

2. **Performance Considerations:**
   - FHE operations are computationally intensive
   - Consider caching and optimization strategies
   - Plan for longer processing times vs mock implementation

3. **Security Requirements:**
   - Secure key storage and management
   - Proper access control for decryption oracle
   - Network security for ciphertext transmission

## 📚 Additional Resources

### Documentation
- [Zama Developer Documentation](https://docs.zama.ai/)
- [TFHE-rs GitHub](https://github.com/zama-ai/tfhe-rs)
- [Concrete-ML GitHub](https://github.com/zama-ai/concrete-ml)
- [fhevm-solidity GitHub](https://github.com/zama-ai/fhevm-solidity)

### Community
- [Zama Discord](https://discord.gg/zama)
- [Zama Community Forum](https://community.zama.ai/)
- [Zama Twitter](https://twitter.com/zama_fhe)

### Examples  
- [TFHE-rs Examples](https://github.com/zama-ai/tfhe-rs/tree/main/tfhe/examples)
- [Concrete-ML Examples](https://github.com/zama-ai/concrete-ml/tree/main/examples)
- [fhevm Examples](https://github.com/zama-ai/fhevm/tree/main/examples)

## 🐛 Troubleshooting

### Common Integration Issues

1. **WASM Loading Errors:**
   - Ensure proper async/await usage
   - Check browser compatibility
   - Verify WASM file serving configuration

2. **Concrete-ML Model Issues:**
   - Verify model quantization parameters
   - Check input/output tensor shapes
   - Ensure proper FHE compilation

3. **Smart Contract Deployment:**
   - Use FHEVM-compatible network
   - Verify gas limits for FHE operations
   - Check encrypted type compatibility

### Debug Tools

- Browser dev tools for WASM debugging
- Concrete-ML simulation mode for testing
- FHEVM local development network
- Gateway SDK debug logs

## 📞 Support

For integration support:
- Check existing GitHub issues on relevant repositories
- Join Zama Discord for community help
- Review documentation and examples
- Contact Zama team for enterprise support

This integration guide provides a clear path from the current MVP mock implementation to a fully functional FHE marketplace using Zama technologies.