# Demo Recording Script

This document provides a detailed 2-minute demo script for showcasing the FHE Market MVP.

## Pre-Demo Setup

1. Ensure all services are running: `./demo.sh up`
2. Open browser to `http://localhost:3000`
3. Open terminal for demo script execution
4. Have hardhat console ready: `cd hardhat && npx hardhat console --network localhost`

## 2-Minute Demo Script

### 00:00 – 00:15: Introduction & Goal
**Presenter Script:**
> "Welcome to FHE Market - an encrypted on-chain LLM jobs marketplace. This demo shows how clients can submit confidential AI prompts that are processed by multiple coprocessors using Fully Homomorphic Encryption, ensuring privacy throughout the entire pipeline. Let's see it in action!"

**Screen:** Show the main UI at `http://localhost:3000`

### 00:15 – 00:35: Generate Keys & Encrypt Prompt
**Actions:**
1. Click "Generate Keys" button
2. Show the generated keypair in the UI
3. Enter prompt: "What is the capital of France?"
4. Click "Encrypt & Submit Job"

**Presenter Script:**
> "First, I'll generate FHE keys on the client side. In production, this uses TFHE-rs WASM for real encryption. Now I'll submit a confidential prompt - the question will be encrypted before leaving the browser and remain encrypted throughout processing."

**Screen:** Focus on key generation and job submission sections

### 00:35 – 00:50: Show On-chain Transaction
**Actions:**
1. Switch to terminal showing hardhat console output
2. Point out the job posting transaction
3. Show docker logs for relayer service

**Terminal Commands:**
```bash
# Show hardhat node logs
tail -f blockchain.log

# Show relayer logs  
docker logs fhe_market_relayer_1 -f --tail 10
```

**Presenter Script:**
> "The encrypted job is now posted on-chain with escrow. Here you can see the smart contract transaction, and the relayer coordinating between client and coprocessors. The job payload remains encrypted at all times."

### 00:50 – 01:20: Coprocessor Processing & Consensus
**Actions:**
1. Switch to coprocessor logs showing parallel processing
2. Show multiple coprocessors committing results
3. Highlight the consensus mechanism

**Terminal Commands:**
```bash
# Show all coprocessor logs
docker logs fhe_market_coprocessor-1_1 --tail 5 &
docker logs fhe_market_coprocessor-2_1 --tail 5 &  
docker logs fhe_market_coprocessor-3_1 --tail 5 &
```

**Presenter Script:**
> "Watch as three coprocessors simultaneously process the encrypted job. Each runs the same ML model on the encrypted data and submits their result digest. The consensus mechanism ensures only matching results trigger payment - this prevents malicious actors from submitting incorrect answers."

**Screen:** Split between logs and UI showing commit progress

### 01:20 – 01:40: Payment & Result Delivery
**Actions:**
1. Show smart contract payment event in hardhat logs
2. Return to browser UI showing job completion
3. Display the decrypted result

**Presenter Script:**
> "Once consensus is reached, the smart contract automatically releases payment to the coprocessors. The client can now retrieve the encrypted result and decrypt it locally with their private key. The answer 'The capital of France is Paris' was computed entirely on encrypted data!"

**Screen:** Focus on the final result display in the UI

### 01:40 – 01:55: Architecture & Next Steps  
**Actions:**
1. Show architecture diagram (prepared slide)
2. Mention the mock components

**Presenter Script:**
> "This demo used mock implementations for rapid prototyping. The real system integrates TFHE-rs for client encryption, Concrete-ML for encrypted inference, and fhevm-solidity for on-chain encrypted types. The architecture enables confidential AI processing with cryptographic guarantees."

**Screen:** Architecture diagram showing integration points

### 01:55 – 02:00: Call to Action
**Presenter Script:**
> "The complete scaffold is open source with detailed integration guides for Zama technologies. Ready to build privacy-first AI applications? Check out the repository and join the FHE revolution!"

**Screen:** Show GitHub repository URL

## Demo Environment Setup

### Terminal Setup (3 windows):
1. **Main Demo Terminal:**
```bash
cd /path/to/fhe-market
./demo.sh up
./demo.sh demo  # For automated demo
```

2. **Blockchain Logs:**
```bash
cd /path/to/fhe-market
tail -f blockchain.log
```

3. **Service Logs:**
```bash
cd /path/to/fhe-market
docker-compose logs -f relayer coprocessor-1 coprocessor-2 coprocessor-3
```

### Browser Setup:
- Main tab: `http://localhost:3000` (FHE Market Client)
- Dev tools open to show console logs
- Architecture diagram ready in separate tab/window

### Backup Demo Data:
Prepare these in case live demo fails:
- Screenshots of each demo step
- Pre-recorded demo video as backup
- Sample log outputs to reference

## Demo Variations

### 30-Second Version:
Focus only on client workflow - key generation, job submission, result viewing.

### 5-Minute Technical Deep Dive:
- Show smart contract code
- Explain FHE concepts in detail  
- Demonstrate coprocessor consensus mechanism
- Walk through integration code examples

### Live Coding Version:
- Start with just the mock client
- Live integrate one TFHE-rs function
- Show the difference in real-time

## Troubleshooting During Demo

### Common Issues:
1. **Services not starting:** Have backup demo video ready
2. **Slow processing:** Mention this is expected for real FHE
3. **UI errors:** Use prepared screenshots as backup
4. **Network issues:** Have local-only demo ready

### Recovery Strategies:
1. **Service failure:** Switch to prepared demo video
2. **UI crashes:** Refresh and use pre-populated demo state
3. **Timing issues:** Skip to key sections using demo shortcuts

## Post-Demo Resources

Have these ready for follow-up questions:
- GitHub repository URL: `https://github.com/Panchu11/fhe_market`
- Zama documentation links
- Integration guide references
- Contact information for technical questions

## Demo Success Metrics

Track these during/after demo:
- Audience engagement (questions, reactions)
- Technical accuracy of explanations
- Smooth execution of demo steps
- Clear explanation of FHE benefits
- Effective showcase of Zama integration potential

This script ensures a polished, professional demo that effectively showcases the FHE Market MVP and its potential for real-world privacy-preserving AI applications.