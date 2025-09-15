/**
 * Relayer API Client for FHE Market
 * 
 * This module provides functions to interact with the relayer service
 */

import axios, { AxiosResponse } from 'axios';

const RELAYER_URL = process.env.NEXT_PUBLIC_RELAYER_URL || 'http://localhost:3001';

// API Response types
export interface UploadResponse {
  handle: string;
  size: number;
  filename: string;
  uploadTime: string;
}

export interface JobPostResponse {
  eventId: string;
  jobId: string;
  status: string;
  message: string;
}

export interface JobStatus {
  jobId: string;
  status: 'pending' | 'fulfilled';
  commits: number;
  digestCounts: Record<string, number>;
  minCommitCount: number;
  coprocessors: string[];
  lastUpdate: string;
}

export interface RelayerStats {
  uptime: number;
  jobsPosted: number;
  commitsReceived: number;
  filesStored: number;
  totalStorageBytes: number;
  eventsProcessed: number;
  activeJobs: number;
}

// Configure axios instance
const api = axios.create({
  baseURL: RELAYER_URL,
  timeout: 30000, // 30 second timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Upload ciphertext blob to relayer storage
 */
export async function uploadCiphertext(data: Uint8Array): Promise<UploadResponse> {
  try {
    const formData = new FormData();
    const blob = new Blob([data], { type: 'application/octet-stream' });
    formData.append('file', blob, 'ciphertext.bin');

    const response: AxiosResponse<UploadResponse> = await api.post('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    console.log('✅ Ciphertext uploaded:', response.data.handle);
    return response.data;
  } catch (error) {
    console.error('❌ Upload failed:', error);
    throw new Error(`Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Post a new job to the marketplace
 */
export async function postJob(params: {
  jobId: string;
  ciphertextHandle: string;
  modelId?: string;
  price?: string;
  minCommitCount?: number;
}): Promise<JobPostResponse> {
  try {
    const response: AxiosResponse<JobPostResponse> = await api.post('/postJob', {
      jobId: params.jobId,
      ciphertextHandle: params.ciphertextHandle,
      modelId: params.modelId || 'llama2-7b',
      price: params.price || '1000000000000000000', // 1 ETH in wei
      minCommitCount: params.minCommitCount || 2,
    });

    console.log('✅ Job posted:', response.data.jobId);
    return response.data;
  } catch (error) {
    console.error('❌ Job posting failed:', error);
    throw new Error(`Job posting failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get job status and commit information
 */
export async function getJobStatus(jobId: string): Promise<JobStatus> {
  try {
    const response: AxiosResponse<JobStatus> = await api.get(`/jobs/${jobId}/status`);
    return response.data;
  } catch (error) {
    console.error('❌ Failed to get job status:', error);
    throw new Error(`Failed to get job status: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Fetch encrypted result by handle
 */
export async function fetchResult(handle: string): Promise<Uint8Array> {
  try {
    const response: AxiosResponse<ArrayBuffer> = await api.get(`/results/${handle}`, {
      responseType: 'arraybuffer',
    });

    console.log('✅ Result fetched:', handle);
    return new Uint8Array(response.data);
  } catch (error) {
    console.error('❌ Failed to fetch result:', error);
    throw new Error(`Failed to fetch result: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get relayer health status
 */
export async function getHealth(): Promise<{ status: string; uptime: number; timestamp: string; version: string }> {
  try {
    const response = await api.get('/health');
    return response.data;
  } catch (error) {
    console.error('❌ Health check failed:', error);
    throw new Error(`Health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get relayer statistics
 */
export async function getStats(): Promise<RelayerStats> {
  try {
    const response: AxiosResponse<RelayerStats> = await api.get('/stats');
    return response.data;
  } catch (error) {
    console.error('❌ Failed to get stats:', error);
    throw new Error(`Failed to get stats: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Poll for job completion with timeout
 */
export async function pollJobCompletion(
  jobId: string,
  timeoutMs: number = 60000,
  intervalMs: number = 2000
): Promise<JobStatus> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeoutMs) {
    try {
      const status = await getJobStatus(jobId);
      
      if (status.status === 'fulfilled') {
        console.log('✅ Job completed:', jobId);
        return status;
      }
      
      console.log(`⏳ Job ${jobId} still pending (${status.commits}/${status.minCommitCount} commits)`);
      
      // Wait before next poll
      await new Promise(resolve => setTimeout(resolve, intervalMs));
      
    } catch (error) {
      console.warn('⚠️  Polling error:', error);
      // Continue polling even if individual requests fail
    }
  }
  
  throw new Error('Job completion timeout');
}

/**
 * Check if relayer is reachable
 */
export async function isRelayerReachable(): Promise<boolean> {
  try {
    await getHealth();
    return true;
  } catch {
    return false;
  }
}

/**
 * Get all available events (for debugging)
 */
export async function getEvents(since?: string, limit?: number) {
  try {
    const params = new URLSearchParams();
    if (since) params.append('since', since);
    if (limit) params.append('limit', limit.toString());
    
    const response = await api.get(`/events?${params.toString()}`);
    return response.data;
  } catch (error) {
    console.error('❌ Failed to get events:', error);
    throw new Error(`Failed to get events: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}