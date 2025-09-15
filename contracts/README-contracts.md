# Smart Contracts

This directory contains the Solidity smart contracts for the FHE Market marketplace.

## Contracts

### Marketplace.sol
The main marketplace contract that handles:
- Job posting with encrypted payloads
- Coprocessor commit consensus mechanism  
- Escrow and payment distribution
- Job lifecycle management

### TestToken.sol
A simple ERC20 token for testing and demo purposes.

## Setup

1. Install dependencies:
```bash
cd hardhat
npm install
```

2. Compile contracts:
```bash
npm run compile
```

3. Run tests:
```bash
npm run test
```

4. Deploy to local network:
```bash
# Start local Hardhat node in one terminal
npm run node

# Deploy in another terminal
npm run deploy:local
```

## Integration TODOs

The current contracts use mock implementations for FHE functionality:

### 🔧 Zama Integration Points

1. **Encrypted Types**: Replace `bytes32 ciphertextHandle` with fhevm-solidity encrypted types
2. **Encrypted Access Control**: Add encrypted access control for job results
3. **FHEVM Token Integration**: Replace ERC20 escrow with FHEVM token primitives
4. **Encrypted Result Validation**: Use encrypted hashes for result commits

### References
- [fhevm-solidity](https://github.com/zama-ai/fhevm-solidity) - Encrypted types and operations
- [FHEVM Documentation](https://docs.zama.ai/fhevm) - Integration guide

## Architecture

```
Client                 Marketplace Contract              Coprocessors
  │                           │                              │
  ├─ postJob() ──────────────▶│                              │
  │  (with escrow)             │                              │
  │                           │◀─── JobPosted event ─────────┤
  │                           │                              │
  │                           │◀─── commit() ────────────────┤
  │                           │     (result digest)          │
  │                           │                              │
  │                           │──── Paid event ─────────────▶│
  │                           │     (after consensus)        │
```

## Demo Flow

1. Client posts job with ERC20 token escrow
2. Contract emits `JobPosted` event
3. Multiple coprocessors process the job
4. Coprocessors submit result digests via `commit()`
5. When consensus reached (minCommitCount), payment released
6. Client can verify job fulfillment and retrieve results

## Security Notes

- Uses OpenZeppelin ERC20 for secure token handling
- Requires minimum commit count for consensus
- Prevents double spending with job fulfillment flags
- All functions have proper access control and validation

Later replace ERC20 escrow with FHEVM token primitives & integrate fhevm-solidity types.