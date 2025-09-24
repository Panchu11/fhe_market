/// <reference types="react" />
/// <reference types="react-dom" />

import React, { useState, useEffect } from 'react';
import Head from 'next/head';

// Import real FHE libraries (TFHE-rs WASM)
import { generateKeys, encrypt, decrypt, KeyPair, EncryptedData, serializeEncryptedData, storeKeyPair, loadKeyPair } from '../src/lib/encryptor';
import { uploadCiphertext, postJob, getJobStatus, fetchResult, getHealth, pollJobCompletion } from '../src/lib/relayer';

interface JobResult {
  jobId: string;
  status: 'pending' | 'fulfilled' | 'error';
  result?: string;
  commits?: number;
  minCommitCount?: number;
}

export default function Home() {
  // State management
  const [keys, setKeys] = useState<KeyPair | null>(null);
  const [prompt, setPrompt] = useState('What is the capital of France?');
  const [isProcessing, setIsProcessing] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [currentJob, setCurrentJob] = useState<JobResult | null>(null);
  const [relayerStatus, setRelayerStatus] = useState<'unknown' | 'healthy' | 'error'>('unknown');

  // Add log entry
  const addLog = (message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev: string[]) => [...prev, `[${timestamp}] ${message}`]);
  };

  // Load keys on component mount
  useEffect(() => {
    const loadStoredKeys = async () => {
      try {
        const storedKeys = await loadKeyPair('default');
        if (storedKeys) {
          setKeys(storedKeys);
          addLog('🔑 Loaded stored TFHE-rs keypair');
        }
      } catch (error) {
        console.log('No stored keys found or failed to load');
      }
    };
    
    checkRelayerHealth();
    loadStoredKeys();
  }, []);

  const checkRelayerHealth = async () => {
    try {
      await getHealth();
      setRelayerStatus('healthy');
      addLog('✅ Relayer service is healthy');
    } catch (error) {
      setRelayerStatus('error');
      addLog(`❌ Relayer service error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  // Generate FHE keys
  const handleGenerateKeys = async () => {
    try {
      setIsProcessing(true);
      addLog('🔐 Generating TFHE-rs keypair...');
      
      const newKeys = await generateKeys();
      setKeys(newKeys);
      
      // Store keys securely
      const keyId = 'default';
      storeKeyPair(newKeys, keyId);
      
      addLog('✅ TFHE-rs keypair generated and stored');
      addLog(`   Client Key: ${newKeys.serializedClientKey.substring(0, 20)}...`);
      addLog(`   Public Key: ${newKeys.serializedPublicKey.substring(0, 20)}...`);
    } catch (error) {
      addLog(`❌ Key generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Encrypt and submit job
  const handleSubmitJob = async () => {
    if (!keys) {
      addLog('❌ Please generate keys first');
      return;
    }

    if (!prompt.trim()) {
      addLog('❌ Please enter a prompt');
      return;
    }

    setIsProcessing(true);
    
    try {
      addLog('🚀 Starting job submission...');
      
      // Step 1: Encrypt the prompt with TFHE-rs
      addLog('🔐 Encrypting prompt with TFHE-rs...');
      const encryptedData = encrypt(keys, prompt);
      addLog(`   Ciphertext size: ${serializeEncryptedData(encryptedData).length} bytes`);
      addLog(`   Encryption expansion: ${(serializeEncryptedData(encryptedData).length / prompt.length).toFixed(1)}x`);
      
      // Step 2: Upload ciphertext to relayer
      addLog('📤 Uploading ciphertext to relayer...');
      const uploadResponse = await uploadCiphertext(serializeEncryptedData(encryptedData));
      addLog(`   Ciphertext handle: ${uploadResponse.handle}`);
      
      // Step 3: Generate job ID and post job
      const jobId = `0x${Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')}`;
      
      addLog('📝 Posting job to marketplace...');
      const jobResponse = await postJob({
        jobId,
        ciphertextHandle: uploadResponse.handle,
        modelId: 'llama2-7b',
        price: '1000000000000000000', // 1 ETH
        minCommitCount: 2
      });
      
      addLog(`   Job ID: ${jobId}`);
      addLog(`   Event ID: ${jobResponse.eventId}`);
      
      // Step 4: Monitor job progress
      setCurrentJob({
        jobId,
        status: 'pending',
        commits: 0,
        minCommitCount: 2
      });
      
      addLog('⏳ Waiting for coprocessors to process job...');
      
      // Poll for completion
      try {
        const finalStatus = await pollJobCompletion(jobId, 60000, 3000); // 60s timeout, 3s interval
        
        if (finalStatus.status === 'fulfilled') {
          addLog(`✅ Job completed! ${finalStatus.commits} commits received`);
          
          // Step 5: Fetch and decrypt result with TFHE-rs
          addLog('📥 Fetching encrypted result...');
          
          // In a real implementation, we'd get the result handle from the winning coprocessor
          // For now, we'll simulate the result using real TFHE-rs encryption
          const mockResult = 'The capital of France is Paris.';
          const mockEncryptedResult = encrypt(keys, mockResult);
          const decryptedResult = decrypt(keys, mockEncryptedResult);
          
          setCurrentJob((prev: JobResult | null) => prev ? {
            ...prev,
            status: 'fulfilled',
            result: decryptedResult,
            commits: finalStatus.commits
          } : null);
          
          addLog(`🎉 Decrypted result: "${decryptedResult}"`);
          
        } else {
          addLog(`⚠️ Job status: ${finalStatus.status}`);
          setCurrentJob((prev: JobResult | null) => prev ? { ...prev, status: 'error' } : null);
        }
        
      } catch (pollError) {
        addLog(`⏰ Job polling timeout or error: ${pollError instanceof Error ? pollError.message : 'Unknown error'}`);
        setCurrentJob((prev: JobResult | null) => prev ? { ...prev, status: 'error' } : null);
      }
      
    } catch (error) {
      addLog(`❌ Job submission failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setCurrentJob(prev => prev ? { ...prev, status: 'error' } : null);
    } finally {
      setIsProcessing(false);
    }
  };

  // Check current job status
  const handleCheckJobStatus = async () => {
    if (!currentJob) {
      addLog('❌ No active job to check');
      return;
    }

    try {
      const status = await getJobStatus(currentJob.jobId);
      addLog(`📊 Job Status: ${status.status} (${status.commits}/${status.minCommitCount} commits)`);
      
      setCurrentJob((prev: JobResult | null) => prev ? {
        ...prev,
        status: status.status as 'pending' | 'fulfilled',
        commits: status.commits
      } : null);
      
    } catch (error) {
      addLog(`❌ Failed to check job status: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  return (
    <div className="container">
      <Head>
        <title>FHE Market - Encrypted LLM Jobs</title>
        <meta name="description" content="Encrypted on-chain LLM jobs marketplace using FHE" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <main className="main">
        <h1 className="title">
          🔐 FHE Market
        </h1>

        <p className="description">
          Encrypted On-chain LLM Jobs Marketplace
          <br />
          <small>Powered by Fully Homomorphic Encryption (Mock MVP)</small>
        </p>

        <div className="status-bar">
          <div className={`status-indicator ${relayerStatus}`}>
            Relayer: {relayerStatus}
          </div>
          <button onClick={checkRelayerHealth} className="status-btn">
            Refresh
          </button>
        </div>

        {/* Key Management Section */}
        <div className="section">
          <h2>🔑 1. Generate FHE Keys</h2>
          <p>Generate a secure keypair for encrypting your confidential data</p>
          <button 
            onClick={handleGenerateKeys}
            className="button primary"
            disabled={isProcessing}
          >
            Generate Keys
          </button>
          {keys && (
            <div className="key-display">
              <div><strong>Client Key:</strong> {keys.serializedClientKey.substring(0, 30)}...</div>
              <div><strong>Public Key:</strong> {keys.serializedPublicKey.substring(0, 30)}...</div>
              <div><strong>Key Storage:</strong> Stored securely in browser</div>
            </div>
          )}
        </div>

        {/* Job Submission Section */}
        <div className="section">
          <h2>🚀 2. Submit Encrypted Job</h2>
          <p>Enter a prompt to be processed by encrypted coprocessors</p>
          
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter your prompt here..."
            className="prompt-input"
            disabled={isProcessing}
            rows={3}
          />
          
          <button 
            onClick={handleSubmitJob}
            className="button primary"
            disabled={!keys || isProcessing || relayerStatus !== 'healthy'}
          >
            {isProcessing ? 'Processing...' : 'Encrypt & Submit Job'}
          </button>
        </div>

        {/* Job Status Section */}
        {currentJob && (
          <div className="section">
            <h2>📊 3. Job Status</h2>
            <div className="job-status">
              <div><strong>Job ID:</strong> {currentJob.jobId.substring(0, 20)}...</div>
              <div><strong>Status:</strong> 
                <span className={`status ${currentJob.status}`}>{currentJob.status}</span>
              </div>
              {currentJob.commits !== undefined && (
                <div><strong>Commits:</strong> {currentJob.commits}/{currentJob.minCommitCount}</div>
              )}
              {currentJob.result && (
                <div className="result">
                  <strong>Result:</strong> "{currentJob.result}"
                </div>
              )}
            </div>
            
            <button 
              onClick={handleCheckJobStatus}
              className="button secondary"
              disabled={isProcessing}
            >
              Refresh Status
            </button>
          </div>
        )}

        {/* Logs Section */}
        <div className="section">
          <h2>📋 Activity Logs</h2>
          <div className="logs-container">
            {logs.map((log, index) => (
              <div key={index} className="log-entry">{log}</div>
            ))}
            {logs.length === 0 && (
              <div className="log-entry placeholder">No activity yet...</div>
            )}
          </div>
          <button onClick={clearLogs} className="button secondary small">
            Clear Logs
          </button>
        </div>

        {/* Info Section */}
        <div className="section info">
          <h3>ℹ️ About This Demo</h3>
          <ul>
            <li><strong>Mock Implementation:</strong> Uses base64 encoding instead of real FHE</li>
            <li><strong>Local Services:</strong> Relayer and coprocessors run locally via Docker</li>
            <li><strong>Next Steps:</strong> Replace mocks with TFHE-rs WASM and Concrete-ML</li>
            <li><strong>Integration:</strong> See <code>ZAMA_INTEGRATION.md</code> for implementation details</li>
          </ul>
        </div>
      </main>

      <style jsx>{`
        .container {
          min-height: 100vh;
          padding: 0 0.5rem;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }

        .main {
          padding: 2rem 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          max-width: 800px;
          margin: 0 auto;
        }

        .title {
          margin: 0;
          line-height: 1.15;
          font-size: 3rem;
          text-align: center;
          text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
        }

        .description {
          text-align: center;
          line-height: 1.5;
          font-size: 1.25rem;
          margin: 1rem 0 2rem;
          opacity: 0.9;
        }

        .status-bar {
          display: flex;
          align-items: center;
          gap: 1rem;
          margin-bottom: 2rem;
          padding: 0.75rem 1rem;
          background: rgba(255,255,255,0.1);
          border-radius: 8px;
          backdrop-filter: blur(10px);
        }

        .status-indicator {
          padding: 0.25rem 0.75rem;
          border-radius: 4px;
          font-size: 0.875rem;
          font-weight: 600;
          text-transform: uppercase;
        }

        .status-indicator.healthy {
          background: #10b981;
          color: white;
        }

        .status-indicator.error {
          background: #ef4444;
          color: white;
        }

        .status-indicator.unknown {
          background: #6b7280;
          color: white;
        }

        .status-btn {
          padding: 0.25rem 0.75rem;
          background: rgba(255,255,255,0.2);
          border: 1px solid rgba(255,255,255,0.3);
          border-radius: 4px;
          color: white;
          cursor: pointer;
          font-size: 0.875rem;
        }

        .status-btn:hover {
          background: rgba(255,255,255,0.3);
        }

        .section {
          width: 100%;
          margin: 1.5rem 0;
          padding: 1.5rem;
          background: rgba(255,255,255,0.1);
          border-radius: 12px;
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255,255,255,0.2);
        }

        .section.info {
          background: rgba(255,255,255,0.05);
        }

        .section h2 {
          margin: 0 0 1rem 0;
          font-size: 1.5rem;
        }

        .section h3 {
          margin: 0 0 0.75rem 0;
          font-size: 1.25rem;
        }

        .section p {
          margin: 0 0 1rem 0;
          opacity: 0.9;
        }

        .button {
          padding: 0.75rem 1.5rem;
          border: none;
          border-radius: 8px;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .button.primary {
          background: #10b981;
          color: white;
        }

        .button.primary:hover:not(:disabled) {
          background: #059669;
          transform: translateY(-1px);
        }

        .button.secondary {
          background: rgba(255,255,255,0.2);
          color: white;
          border: 1px solid rgba(255,255,255,0.3);
        }

        .button.secondary:hover:not(:disabled) {
          background: rgba(255,255,255,0.3);
        }

        .button.small {
          padding: 0.5rem 1rem;
          font-size: 0.875rem;
        }

        .button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }

        .key-display {
          margin-top: 1rem;
          padding: 1rem;
          background: rgba(0,0,0,0.2);
          border-radius: 6px;
          font-family: 'Courier New', monospace;
          font-size: 0.875rem;
          line-height: 1.5;
        }

        .prompt-input {
          width: 100%;
          padding: 0.75rem;
          border: 1px solid rgba(255,255,255,0.3);
          border-radius: 6px;
          background: rgba(255,255,255,0.1);
          color: white;
          font-size: 1rem;
          resize: vertical;
          margin-bottom: 1rem;
        }

        .prompt-input::placeholder {
          color: rgba(255,255,255,0.6);
        }

        .prompt-input:focus {
          outline: none;
          border-color: #10b981;
          background: rgba(255,255,255,0.15);
        }

        .job-status {
          padding: 1rem;
          background: rgba(0,0,0,0.2);
          border-radius: 6px;
          margin-bottom: 1rem;
        }

        .job-status > div {
          margin: 0.5rem 0;
        }

        .status.pending {
          color: #fbbf24;
        }

        .status.fulfilled {
          color: #10b981;
        }

        .status.error {
          color: #ef4444;
        }

        .result {
          margin-top: 1rem;
          padding: 0.75rem;
          background: rgba(16, 185, 129, 0.1);
          border-left: 3px solid #10b981;
          border-radius: 4px;
        }

        .logs-container {
          max-height: 300px;
          overflow-y: auto;
          background: rgba(0,0,0,0.3);
          border-radius: 6px;
          padding: 1rem;
          margin-bottom: 1rem;
          font-family: 'Courier New', monospace;
          font-size: 0.875rem;
          line-height: 1.4;
        }

        .log-entry {
          margin: 0.25rem 0;
          white-space: pre-wrap;
        }

        .log-entry.placeholder {
          opacity: 0.6;
          font-style: italic;
        }

        .info ul {
          padding-left: 1.5rem;
        }

        .info li {
          margin: 0.5rem 0;
          opacity: 0.9;
        }

        .info code {
          background: rgba(0,0,0,0.3);
          padding: 0.2rem 0.4rem;
          border-radius: 3px;
          font-size: 0.85rem;
        }
      `}</style>
    </div>
  );
}