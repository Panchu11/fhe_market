#!/usr/bin/env node

/**
 * FHE Market Relayer
 * 
 * A Node.js Express server that acts as a gateway between clients and coprocessors:
 * 1. Stores ciphertext blobs uploaded by clients
 * 2. Coordinates job events between clients and coprocessors  
 * 3. Provides storage and retrieval for encrypted results
 * 4. Manages blockchain interaction (mocked for demo)
 * 
 * ZAMA-TODO: Integrate with Zama Gateway for decryption oracle
 * ZAMA-TODO: Add proper ciphertext validation and format checking
 */

const express = require('express');
const multer = require('multer');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

// Import Zama Gateway integration
const { gatewayClient } = require('./gateway');

// Configuration
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';
const STORAGE_DIR = path.join(__dirname, 'storage');
const EVENTS_DIR = path.join(__dirname, 'events');
const BLOCKCHAIN_URL = process.env.BLOCKCHAIN_URL || 'http://localhost:8545';

// Ensure directories exist
fs.ensureDirSync(STORAGE_DIR);
fs.ensureDirSync(EVENTS_DIR);

// Initialize Express app
const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(morgan('combined'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, STORAGE_DIR);
  },
  filename: function (req, file, cb) {
    const handle = generateHandle();
    req.uploadHandle = handle;
    cb(null, `${handle}.bin`);
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB limit
  }
});

// In-memory storage for demo (use Redis/database in production)
const jobEvents = [];
const commitQueue = [];

/**
 * Generate a unique handle for ciphertext blobs
 * @returns {string} Hex-encoded handle
 */
function generateHandle() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Log with timestamp
 */
function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [${level}] ${message}`);
}

/**
 * Save event to file system for coprocessor polling
 */
function saveEvent(event) {
  const eventId = uuidv4();
  const eventFile = path.join(EVENTS_DIR, `${eventId}.json`);
  
  const eventData = {
    id: eventId,
    timestamp: new Date().toISOString(),
    ...event
  };
  
  fs.writeJsonSync(eventFile, eventData);
  jobEvents.push(eventData);
  
  log(`Event saved: ${eventId} (${event.type || 'unknown'})`);
  return eventId;
}

/**
 * Mock blockchain interaction (replace with real Web3 calls)
 * ZAMA-TODO: Replace with actual smart contract calls using ethers.js
 */
async function mockBlockchainCall(method, params) {
  log(`[MOCK] Blockchain call: ${method}(${JSON.stringify(params)})`);
  
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 100));
  
  // Mock responses
  switch (method) {
    case 'commit':
      return { txHash: `0x${crypto.randomBytes(32).toString('hex')}`, success: true };
    case 'getJob':
      return { id: params.jobId, fulfilled: false, commitCount: 0 };
    default:
      return { success: true };
  }
}

// Routes

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

/**
 * Upload ciphertext blob
 * POST /upload
 * Body: multipart/form-data with 'file' field
 * Returns: { handle: string, size: number }
 */
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const handle = req.uploadHandle;
    const fileSize = req.file.size;
    
    log(`Ciphertext uploaded: ${handle} (${fileSize} bytes)`);
    
    res.json({
      handle: handle,
      size: fileSize,
      filename: req.file.filename,
      uploadTime: new Date().toISOString()
    });
    
  } catch (error) {
    log(`Upload error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Upload failed' });
  }
});

/**
 * Retrieve ciphertext blob or result
 * GET /results/:handle
 * Returns: Binary data or 404
 */
app.get('/results/:handle', async (req, res) => {
  try {
    const handle = req.params.handle;
    const filePath = path.join(STORAGE_DIR, `${handle}.bin`);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Handle not found' });
    }
    
    const stats = fs.statSync(filePath);
    log(`Serving ciphertext: ${handle} (${stats.size} bytes)`);
    
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', stats.size);
    res.sendFile(filePath);
    
  } catch (error) {
    log(`Retrieval error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Retrieval failed' });
  }
});

/**
 * Post a new job to the marketplace
 * POST /postJob
 * Body: { jobId, ciphertextHandle, modelId, price, minCommitCount }
 * Returns: { eventId: string }
 */
app.post('/postJob', async (req, res) => {
  try {
    const { jobId, ciphertextHandle, modelId, price, minCommitCount } = req.body;
    
    if (!jobId || !ciphertextHandle) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    // Create job event for coprocessors
    const jobEvent = {
      type: 'job_posted',
      jobId,
      ciphertextHandle,
      modelId: modelId || 'default',
      price: price || '0',
      minCommitCount: minCommitCount || 1,
      status: 'pending'
    };
    
    const eventId = saveEvent(jobEvent);
    
    log(`Job posted: ${jobId} with ciphertext ${ciphertextHandle}`);
    
    res.json({
      eventId,
      jobId,
      status: 'job_posted',
      message: 'Job successfully posted and broadcasted to coprocessors'
    });
    
  } catch (error) {
    log(`Job posting error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Failed to post job' });
  }
});

/**
 * Get all events (for coprocessor polling)
 * GET /events
 * Query params: ?since=timestamp&limit=number
 * Returns: Array of events
 */
app.get('/events', async (req, res) => {
  try {
    const since = req.query.since ? new Date(req.query.since) : new Date(0);
    const limit = parseInt(req.query.limit) || 100;
    
    // Filter events by timestamp
    const filteredEvents = jobEvents
      .filter(event => new Date(event.timestamp) > since)
      .slice(0, limit);
    
    res.json(filteredEvents);
    
  } catch (error) {
    log(`Events retrieval error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Failed to retrieve events' });
  }
});

/**
 * Submit a commit from coprocessor
 * POST /submitCommit  
 * Body: { jobId, digest, resultHandle, coprocessorId }
 * Returns: { txHash: string, success: boolean }
 */
app.post('/submitCommit', async (req, res) => {
  try {
    const { jobId, digest, resultHandle, coprocessorId } = req.body;
    
    if (!jobId || !digest || !coprocessorId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    // Store commit info
    const commit = {
      jobId,
      digest,
      resultHandle,
      coprocessorId,
      timestamp: new Date().toISOString()
    };
    
    commitQueue.push(commit);
    
    log(`Commit received: ${coprocessorId} -> ${jobId} (digest: ${digest.substring(0, 16)}...)`);
    
    // Mock blockchain commit call
    // ZAMA-TODO: Replace with actual smart contract interaction
    const result = await mockBlockchainCall('commit', { jobId, digest });
    
    // Create commit event
    const commitEvent = {
      type: 'commit_submitted',
      jobId,
      digest,
      coprocessorId,
      resultHandle,
      txHash: result.txHash
    };
    
    saveEvent(commitEvent);
    
    res.json({
      success: result.success,
      txHash: result.txHash,
      message: 'Commit submitted to blockchain'
    });
    
  } catch (error) {
    log(`Commit submission error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Failed to submit commit' });
  }
});

/**
 * Get job status and commits
 * GET /jobs/:jobId/status
 * Returns: Job status with commit information
 */
app.get('/jobs/:jobId/status', async (req, res) => {
  try {
    const jobId = req.params.jobId;
    
    // Find job event
    const jobEvent = jobEvents.find(e => e.jobId === jobId && e.type === 'job_posted');
    if (!jobEvent) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Get commits for this job
    const commits = commitQueue.filter(c => c.jobId === jobId);
    
    // Count commits by digest
    const digestCounts = {};
    commits.forEach(commit => {
      digestCounts[commit.digest] = (digestCounts[commit.digest] || 0) + 1;
    });
    
    // Mock blockchain call to get current status
    const blockchainStatus = await mockBlockchainCall('getJob', { jobId });
    
    res.json({
      jobId,
      status: blockchainStatus.fulfilled ? 'fulfilled' : 'pending',
      commits: commits.length,
      digestCounts,
      minCommitCount: jobEvent.minCommitCount,
      coprocessors: commits.map(c => c.coprocessorId),
      lastUpdate: commits.length > 0 ? commits[commits.length - 1].timestamp : jobEvent.timestamp
    });
    
  } catch (error) {
    log(`Job status error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Failed to get job status' });
  }
});

/**
 * Request decryption of ciphertext via Zama Gateway
 * POST /decrypt
 * Body: { ciphertext, publicKey }
 * Returns: { requestId, status }
 */
app.post('/decrypt', async (req, res) => {
  try {
    const { ciphertext, publicKey } = req.body;
    
    if (!ciphertext || !publicKey) {
      return res.status(400).json({ error: 'Missing ciphertext or publicKey' });
    }
    
    log(`Decryption requested for ciphertext: ${ciphertext.substring(0, 50)}...`);
    
    // Request decryption from Zama Gateway
    const requestId = await gatewayClient.requestDecryption(ciphertext, publicKey);
    
    res.json({
      requestId,
      status: 'pending',
      message: 'Decryption request submitted to Zama Gateway'
    });
    
  } catch (error) {
    log(`Decryption request error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Decryption request failed' });
  }
});

/**
 * Get decryption result by request ID
 * GET /decrypt/:requestId
 * Returns: { status, result?, timestamp }
 */
app.get('/decrypt/:requestId', async (req, res) => {
  try {
    const requestId = req.params.requestId;
    
    const result = await gatewayClient.getDecryptionResult(requestId);
    
    res.json(result);
    
  } catch (error) {
    log(`Decryption result error: ${error.message}`, 'ERROR');
    res.status(404).json({ error: 'Decryption result not found' });
  }
});

/**
 * Reencrypt plaintext for client delivery
 * POST /reencrypt
 * Body: { plaintext, clientPublicKey }
 * Returns: { ciphertext }
 */
app.post('/reencrypt', async (req, res) => {
  try {
    const { plaintext, clientPublicKey } = req.body;
    
    if (!plaintext || !clientPublicKey) {
      return res.status(400).json({ error: 'Missing plaintext or clientPublicKey' });
    }
    
    const reencrypted = await gatewayClient.reencryptForClient(plaintext, clientPublicKey);
    
    log(`Result reencrypted for client: ${clientPublicKey.substring(0, 20)}...`);
    
    res.json({
      ciphertext: reencrypted,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    log(`Reencryption error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Reencryption failed' });
  }
});

/**
 * Get Zama Gateway health and metrics
 * GET /gateway/status
 * Returns: Gateway status and metrics
 */
app.get('/gateway/status', async (req, res) => {
  try {
    const isHealthy = await gatewayClient.isHealthy();
    const metrics = await gatewayClient.getMetrics();
    
    res.json({
      healthy: isHealthy,
      ...metrics
    });
    
  } catch (error) {
    log(`Gateway status error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Gateway status check failed' });
  }
});
app.get('/stats', async (req, res) => {
  try {
    const storageFiles = fs.readdirSync(STORAGE_DIR);
    const totalStorage = storageFiles.reduce((total, file) => {
      const filePath = path.join(STORAGE_DIR, file);
      const stats = fs.statSync(filePath);
      return total + stats.size;
    }, 0);
    
    res.json({
      uptime: process.uptime(),
      jobsPosted: jobEvents.filter(e => e.type === 'job_posted').length,
      commitsReceived: commitQueue.length,
      filesStored: storageFiles.length,
      totalStorageBytes: totalStorage,
      eventsProcessed: jobEvents.length,
      activeJobs: jobEvents.filter(e => e.type === 'job_posted' && e.status !== 'fulfilled').length
    });
    
  } catch (error) {
    log(`Stats error: ${error.message}`, 'ERROR');
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  log(`Unhandled error: ${error.message}`, 'ERROR');
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
const server = app.listen(PORT, '0.0.0.0', () => {
  log(`🚀 FHE Market Relayer started on port ${PORT}`);
  log(`📁 Storage directory: ${STORAGE_DIR}`);
  log(`📋 Events directory: ${EVENTS_DIR}`);
  log(`🌍 Environment: ${NODE_ENV}`);
  
  if (NODE_ENV === 'development') {
    log('🔧 Running in development mode');
    log(`📖 API Documentation available at http://localhost:${PORT}/health`);
  }
});

// Graceful shutdown
process.on('SIGTERM', () => {
  log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  log('SIGINT received, shutting down gracefully');
  server.close(() => {
    log('Server closed');
    process.exit(0);
  });
});

module.exports = app;