#!/usr/bin/env node

/**
 * Demo Runner Script
 * Automates the end-to-end demo flow for FHE Market
 */

const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m', 
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function checkServices() {
  log('🔍 Checking service health...', 'blue');
  
  const services = [
    { name: 'Relayer', url: 'http://localhost:3001/health' },
    { name: 'Coprocessor 1', url: 'http://localhost:8081/health' },
    { name: 'Coprocessor 2', url: 'http://localhost:8082/health' },
    { name: 'Coprocessor 3', url: 'http://localhost:8083/health' }
  ];
  
  for (const service of services) {
    try {
      const response = await fetch(service.url);
      if (response.ok) {
        log(`  ✅ ${service.name}: healthy`, 'green');
      } else {
        log(`  ❌ ${service.name}: unhealthy (${response.status})`, 'red');
      }
    } catch (error) {
      log(`  ❌ ${service.name}: unreachable`, 'red');
    }
  }
}

async function simulateJob() {
  log('🚀 Simulating encrypted job submission...', 'magenta');
  
  // Generate mock job ID
  const jobId = '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32)), 
    b => b.toString(16).padStart(2, '0')).join('');
  
  log(`📝 Job ID: ${jobId}`, 'cyan');
  
  // Step 1: Upload ciphertext
  log('📤 Step 1: Uploading encrypted prompt...', 'blue');
  const mockCiphertext = Buffer.from('MOCK-ENC:' + Buffer.from('What is the capital of France?').toString('base64'));
  
  try {
    const uploadResponse = await fetch('http://localhost:3001/upload', {
      method: 'POST',
      body: (() => {
        const formData = new FormData();
        formData.append('file', new Blob([mockCiphertext], { type: 'application/octet-stream' }), 'ciphertext.bin');
        return formData;
      })()
    });
    
    if (uploadResponse.ok) {
      const uploadResult = await uploadResponse.json();
      log(`  ✅ Ciphertext uploaded: ${uploadResult.handle}`, 'green');
      
      // Step 2: Post job
      log('📋 Step 2: Posting job to marketplace...', 'blue');
      const jobResponse = await fetch('http://localhost:3001/postJob', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          ciphertextHandle: uploadResult.handle,
          modelId: 'llama2-7b',
          price: '1000000000000000000',
          minCommitCount: 2
        })
      });
      
      if (jobResponse.ok) {
        const jobResult = await jobResponse.json();
        log(`  ✅ Job posted: ${jobResult.eventId}`, 'green');
        
        // Step 3: Monitor for commits
        log('⏳ Step 3: Waiting for coprocessor commits...', 'blue');
        await monitorJobProgress(jobId);
        
      } else {
        log(`  ❌ Job posting failed: ${jobResponse.status}`, 'red');
      }
    } else {
      log(`  ❌ Upload failed: ${uploadResponse.status}`, 'red');
    }
  } catch (error) {
    log(`❌ Demo failed: ${error.message}`, 'red');
  }
}

async function monitorJobProgress(jobId) {
  const maxAttempts = 30;
  const interval = 2000;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(`http://localhost:3001/jobs/${jobId}/status`);
      
      if (response.ok) {
        const status = await response.json();
        log(`  📊 Attempt ${attempt}: ${status.commits}/${status.minCommitCount} commits (${status.status})`, 'cyan');
        
        if (status.status === 'fulfilled') {
          log('  🎉 Job completed successfully!', 'green');
          log(`  💰 Payment released after ${status.commits} commits`, 'green');
          return;
        }
      }
    } catch (error) {
      log(`  ⚠️  Status check failed: ${error.message}`, 'yellow');
    }
    
    if (attempt < maxAttempts) {
      await sleep(interval);
    }
  }
  
  log('  ⏰ Timeout waiting for job completion', 'yellow');
}

async function showArchitecture() {
  log('🏗️  FHE Market Architecture:', 'bright');
  console.log(`
${colors.cyan}┌─────────────┐    ┌─────────────┐    ┌─────────────────┐${colors.reset}
${colors.cyan}│   Client    │───▶│   Relayer   │───▶│  Coprocessor    │${colors.reset}
${colors.cyan}│  (Next.js)  │    │ (Node.js)   │    │   (Python)      │${colors.reset}
${colors.cyan}│             │    │             │    │                 │${colors.reset}
${colors.cyan}│ ┌─────────┐ │    │ ┌─────────┐ │    │ ┌─────────────┐ │${colors.reset}
${colors.cyan}│ │ TFHE-rs │ │    │ │ Storage │ │    │ │ Concrete-ML │ │${colors.reset}
${colors.cyan}│ │  WASM   │ │    │ │ & Events│ │    │ │  Inference  │ │${colors.reset}
${colors.cyan}│ └─────────┘ │    │ └─────────┘ │    │ └─────────────┘ │${colors.reset}
${colors.cyan}└─────────────┘    └─────────────┘    └─────────────────┘${colors.reset}
${colors.cyan}       │                   │                       │${colors.reset}
${colors.cyan}       └───────────────────┼───────────────────────┘${colors.reset}
${colors.cyan}                           ▼${colors.reset}
${colors.cyan}               ┌─────────────────────┐${colors.reset}
${colors.cyan}               │   Smart Contract    │${colors.reset}
${colors.cyan}               │   (Marketplace)     │${colors.reset}
${colors.cyan}               │                     │${colors.reset}
${colors.cyan}               │ ┌─────────────────┐ │${colors.reset}
${colors.cyan}               │ │ FHEVM Solidity  │ │${colors.reset}
${colors.cyan}               │ │   Integration   │ │${colors.reset}
${colors.cyan}               │ └─────────────────┘ │${colors.reset}
${colors.cyan}               └─────────────────────┘${colors.reset}
  `);
}

async function showStats() {
  log('📊 System Statistics:', 'bright');
  
  try {
    const response = await fetch('http://localhost:3001/stats');
    if (response.ok) {
      const stats = await response.json();
      
      console.log(`
  ${colors.green}Jobs Posted:${colors.reset} ${stats.jobsPosted}
  ${colors.green}Commits Received:${colors.reset} ${stats.commitsReceived}  
  ${colors.green}Files Stored:${colors.reset} ${stats.filesStored}
  ${colors.green}Total Storage:${colors.reset} ${(stats.totalStorageBytes / 1024).toFixed(1)} KB
  ${colors.green}Active Jobs:${colors.reset} ${stats.activeJobs}
  ${colors.green}Uptime:${colors.reset} ${Math.floor(stats.uptime / 60)} minutes
      `);
    }
  } catch (error) {
    log('❌ Could not fetch statistics', 'red');
  }
}

async function main() {
  console.clear();
  
  log('🔐 FHE Market - End-to-End Demo', 'bright');
  log('=====================================', 'blue');
  
  await showArchitecture();
  await sleep(1000);
  
  await checkServices();
  await sleep(1000);
  
  await simulateJob();
  await sleep(1000);
  
  await showStats();
  
  log('\n🎯 Demo completed!', 'green');
  log('Next steps:', 'bright');
  log('  1. Replace mocks with Zama TFHE-rs and Concrete-ML', 'cyan');
  log('  2. Deploy to FHEVM-compatible network', 'cyan');
  log('  3. Integrate with Zama Gateway for production', 'cyan');
  log('\n📚 See ZAMA_INTEGRATION.md for detailed instructions', 'yellow');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  log('\n👋 Demo interrupted. Cleaning up...', 'yellow');
  process.exit(0);
});

// Run the demo
main().catch(error => {
  log(`\n❌ Demo failed: ${error.message}`, 'red');
  process.exit(1);
});