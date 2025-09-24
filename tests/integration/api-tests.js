const axios = require('axios');
const crypto = require('crypto');

/**
 * Advanced Integration Test Suite for FHE Market
 * Comprehensive API and workflow testing
 */

class IntegrationTestSuite {
    constructor(config = {}) {
        this.config = {
            clientUrl: config.clientUrl || 'http://localhost:3000',
            relayerUrl: config.relayerUrl || 'http://localhost:8080',
            coprocessorUrl: config.coprocessorUrl || 'http://localhost:8000',
            timeout: config.timeout || 30000,
            retries: config.retries || 3,
            ...config
        };
        
        this.testResults = {
            total: 0,
            passed: 0,
            failed: 0,
            skipped: 0,
            errors: []
        };
        
        this.testData = {
            generatedKeys: null,
            submittedJobId: null,
            inferenceResults: []
        };
    }

    // Utility methods
    async makeRequest(url, options = {}) {
        const config = {
            timeout: this.config.timeout,
            ...options
        };
        
        for (let attempt = 1; attempt <= this.config.retries; attempt++) {
            try {
                const response = await axios(url, config);
                return response;
            } catch (error) {
                if (attempt === this.config.retries) {
                    throw error;
                }
                await this.sleep(1000 * attempt); // Exponential backoff
            }
        }
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    logTest(testName, status, details = '') {
        const timestamp = new Date().toISOString();
        const statusIcon = status === 'PASS' ? '✓' : status === 'FAIL' ? '✗' : '⚠';
        console.log(`[${timestamp}] ${statusIcon} ${testName} - ${status} ${details}`);
        
        if (status === 'PASS') {
            this.testResults.passed++;
        } else if (status === 'FAIL') {
            this.testResults.failed++;
            this.testResults.errors.push({ testName, details });
        } else {
            this.testResults.skipped++;
        }
        this.testResults.total++;
    }

    // Test Cases

    async testHealthEndpoints() {
        console.log('\n=== Testing Health Endpoints ===');
        
        const endpoints = [
            { name: 'Client Health', url: `${this.config.clientUrl}/api/health` },
            { name: 'Relayer Health', url: `${this.config.relayerUrl}/health` },
            { name: 'Coprocessor Health', url: `${this.config.coprocessorUrl}/health` }
        ];

        for (const endpoint of endpoints) {
            try {
                const response = await this.makeRequest(endpoint.url);
                if (response.status === 200) {
                    this.logTest(endpoint.name, 'PASS', `Status: ${response.status}`);
                } else {
                    this.logTest(endpoint.name, 'FAIL', `Unexpected status: ${response.status}`);
                }
            } catch (error) {
                this.logTest(endpoint.name, 'FAIL', `Error: ${error.message}`);
            }
        }
    }

    async testFHEKeyGeneration() {
        console.log('\n=== Testing FHE Key Generation ===');
        
        try {
            const response = await this.makeRequest(`${this.config.clientUrl}/api/keys/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });

            if (response.status === 200 && response.data.publicKey && response.data.privateKey) {
                this.testData.generatedKeys = response.data;
                this.logTest('FHE Key Generation', 'PASS', 'Keys generated successfully');
                
                // Validate key format
                if (typeof response.data.publicKey === 'string' && response.data.publicKey.length > 0) {
                    this.logTest('Public Key Format', 'PASS', `Length: ${response.data.publicKey.length}`);
                } else {
                    this.logTest('Public Key Format', 'FAIL', 'Invalid public key format');
                }
                
            } else {
                this.logTest('FHE Key Generation', 'FAIL', 'Invalid response format');
            }
        } catch (error) {
            this.logTest('FHE Key Generation', 'FAIL', `Error: ${error.message}`);
        }
    }

    async testFHEEncryption() {
        console.log('\n=== Testing FHE Encryption ===');
        
        if (!this.testData.generatedKeys) {
            this.logTest('FHE Encryption', 'SKIP', 'No keys available from previous test');
            return;
        }

        try {
            const testData = 'Integration test data ' + Date.now();
            const response = await this.makeRequest(`${this.config.clientUrl}/api/encrypt`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                data: {
                    data: testData,
                    publicKey: this.testData.generatedKeys.publicKey
                }
            });

            if (response.status === 200 && response.data.ciphertext) {
                this.logTest('FHE Encryption', 'PASS', 'Data encrypted successfully');
                
                // Verify ciphertext is different from plaintext
                if (response.data.ciphertext !== testData) {
                    this.logTest('Encryption Verification', 'PASS', 'Ciphertext differs from plaintext');
                } else {
                    this.logTest('Encryption Verification', 'FAIL', 'Ciphertext matches plaintext');
                }
                
                this.testData.encryptedData = response.data.ciphertext;
                
            } else {
                this.logTest('FHE Encryption', 'FAIL', 'Invalid encryption response');
            }
        } catch (error) {
            this.logTest('FHE Encryption', 'FAIL', `Error: ${error.message}`);
        }
    }

    async testJobSubmission() {
        console.log('\n=== Testing Job Submission ===');
        
        try {
            const jobPayload = {
                description: 'Integration test job',
                data: Buffer.from('Test job data').toString('base64'),
                price: 100,
                minCommitCount: 1,
                metadata: {
                    testRun: true,
                    timestamp: Date.now()
                }
            };

            const response = await this.makeRequest(`${this.config.relayerUrl}/api/jobs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                data: jobPayload
            });

            if (response.status === 201 && response.data.jobId) {
                this.testData.submittedJobId = response.data.jobId;
                this.logTest('Job Submission', 'PASS', `Job ID: ${response.data.jobId}`);
                
                // Test job retrieval
                await this.sleep(1000);
                const jobResponse = await this.makeRequest(`${this.config.relayerUrl}/api/jobs/${response.data.jobId}`);
                
                if (jobResponse.status === 200 && jobResponse.data.id === response.data.jobId) {
                    this.logTest('Job Retrieval', 'PASS', 'Job retrieved successfully');
                } else {
                    this.logTest('Job Retrieval', 'FAIL', 'Job not found after submission');
                }
                
            } else {
                this.logTest('Job Submission', 'FAIL', 'Invalid job submission response');
            }
        } catch (error) {
            this.logTest('Job Submission', 'FAIL', `Error: ${error.message}`);
        }
    }

    async testCoprocessorInference() {
        console.log('\n=== Testing Coprocessor Inference ===');
        
        try {
            // Test model listing
            const modelsResponse = await this.makeRequest(`${this.config.coprocessorUrl}/models`);
            
            if (modelsResponse.status === 200 && modelsResponse.data.models) {
                this.logTest('Model Listing', 'PASS', `${modelsResponse.data.models.length} models available`);
                
                // Test inference with default model
                const inferencePayload = {
                    modelId: 'default',
                    data: Buffer.from('Test inference data').toString('base64'),
                    encrypted: false
                };

                const inferenceResponse = await this.makeRequest(`${this.config.coprocessorUrl}/inference`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    data: inferencePayload
                });

                if (inferenceResponse.status === 200 && inferenceResponse.data.result) {
                    this.testData.inferenceResults.push(inferenceResponse.data);
                    this.logTest('Inference Execution', 'PASS', 'Inference completed successfully');
                } else {
                    this.logTest('Inference Execution', 'FAIL', 'Invalid inference response');
                }
                
            } else {
                this.logTest('Model Listing', 'FAIL', 'Unable to retrieve model list');
            }
        } catch (error) {
            this.logTest('Coprocessor Inference', 'FAIL', `Error: ${error.message}`);
        }
    }

    async testEndToEndWorkflow() {
        console.log('\n=== Testing End-to-End Workflow ===');
        
        try {
            // 1. Generate keys
            const keyResponse = await this.makeRequest(`${this.config.clientUrl}/api/keys/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });

            if (keyResponse.status !== 200) {
                this.logTest('E2E Workflow - Key Generation', 'FAIL', 'Key generation failed');
                return;
            }

            // 2. Encrypt data
            const testData = { value: 42, operation: 'multiply', factor: 2 };
            const encryptResponse = await this.makeRequest(`${this.config.clientUrl}/api/encrypt`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                data: {
                    data: JSON.stringify(testData),
                    publicKey: keyResponse.data.publicKey
                }
            });

            if (encryptResponse.status !== 200) {
                this.logTest('E2E Workflow - Encryption', 'FAIL', 'Encryption failed');
                return;
            }

            // 3. Submit job
            const jobPayload = {
                description: 'E2E test job',
                data: encryptResponse.data.ciphertext,
                price: 100,
                minCommitCount: 1,
                publicKey: keyResponse.data.publicKey
            };

            const jobResponse = await this.makeRequest(`${this.config.relayerUrl}/api/jobs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                data: jobPayload
            });

            if (jobResponse.status !== 201) {
                this.logTest('E2E Workflow - Job Submission', 'FAIL', 'Job submission failed');
                return;
            }

            // 4. Wait for processing and check status
            await this.sleep(5000);
            const statusResponse = await this.makeRequest(`${this.config.relayerUrl}/api/jobs/${jobResponse.data.jobId}`);

            if (statusResponse.status === 200) {
                this.logTest('E2E Workflow', 'PASS', `Job status: ${statusResponse.data.status}`);
            } else {
                this.logTest('E2E Workflow', 'FAIL', 'Job status check failed');
            }

        } catch (error) {
            this.logTest('E2E Workflow', 'FAIL', `Error: ${error.message}`);
        }
    }

    async testPerformanceBaseline() {
        console.log('\n=== Testing Performance Baseline ===');
        
        const performanceTests = [
            {
                name: 'Client Response Time',
                url: `${this.config.clientUrl}/api/health`,
                threshold: 1000 // 1 second
            },
            {
                name: 'Relayer Response Time',
                url: `${this.config.relayerUrl}/health`,
                threshold: 1000
            },
            {
                name: 'Coprocessor Response Time',
                url: `${this.config.coprocessorUrl}/health`,
                threshold: 2000 // 2 seconds (ML operations can be slower)
            }
        ];

        for (const test of performanceTests) {
            try {
                const startTime = Date.now();
                const response = await this.makeRequest(test.url);
                const responseTime = Date.now() - startTime;

                if (response.status === 200 && responseTime < test.threshold) {
                    this.logTest(test.name, 'PASS', `${responseTime}ms (threshold: ${test.threshold}ms)`);
                } else if (response.status === 200) {
                    this.logTest(test.name, 'FAIL', `${responseTime}ms exceeds threshold ${test.threshold}ms`);
                } else {
                    this.logTest(test.name, 'FAIL', `HTTP ${response.status}`);
                }
            } catch (error) {
                this.logTest(test.name, 'FAIL', `Error: ${error.message}`);
            }
        }
    }

    async testConcurrentRequests() {
        console.log('\n=== Testing Concurrent Requests ===');
        
        try {
            const concurrentRequests = 10;
            const promises = [];

            for (let i = 0; i < concurrentRequests; i++) {
                promises.push(this.makeRequest(`${this.config.relayerUrl}/health`));
            }

            const startTime = Date.now();
            const results = await Promise.allSettled(promises);
            const totalTime = Date.now() - startTime;

            const successful = results.filter(r => r.status === 'fulfilled' && r.value.status === 200).length;
            const successRate = (successful / concurrentRequests) * 100;

            if (successRate >= 90) {
                this.logTest('Concurrent Requests', 'PASS', `${successful}/${concurrentRequests} successful (${successRate.toFixed(1)}%) in ${totalTime}ms`);
            } else {
                this.logTest('Concurrent Requests', 'FAIL', `Low success rate: ${successRate.toFixed(1)}%`);
            }

        } catch (error) {
            this.logTest('Concurrent Requests', 'FAIL', `Error: ${error.message}`);
        }
    }

    async testErrorHandling() {
        console.log('\n=== Testing Error Handling ===');
        
        const errorTests = [
            {
                name: 'Invalid Endpoint',
                url: `${this.config.relayerUrl}/api/nonexistent`,
                expectedStatus: 404
            },
            {
                name: 'Invalid Job ID',
                url: `${this.config.relayerUrl}/api/jobs/invalid-id`,
                expectedStatus: 404
            },
            {
                name: 'Malformed Request',
                url: `${this.config.coprocessorUrl}/inference`,
                method: 'POST',
                data: 'invalid json',
                expectedStatus: 400
            }
        ];

        for (const test of errorTests) {
            try {
                const response = await this.makeRequest(test.url, {
                    method: test.method || 'GET',
                    data: test.data,
                    headers: test.data ? { 'Content-Type': 'application/json' } : {},
                    validateStatus: () => true // Don't throw on error status codes
                });

                if (response.status === test.expectedStatus) {
                    this.logTest(test.name, 'PASS', `Correctly returned ${response.status}`);
                } else {
                    this.logTest(test.name, 'FAIL', `Expected ${test.expectedStatus}, got ${response.status}`);
                }
            } catch (error) {
                this.logTest(test.name, 'FAIL', `Unexpected error: ${error.message}`);
            }
        }
    }

    generateReport() {
        const timestamp = new Date().toISOString();
        const successRate = this.testResults.total > 0 
            ? ((this.testResults.passed / this.testResults.total) * 100).toFixed(1)
            : 0;

        const report = {
            timestamp,
            summary: {
                total: this.testResults.total,
                passed: this.testResults.passed,
                failed: this.testResults.failed,
                skipped: this.testResults.skipped,
                successRate: `${successRate}%`
            },
            errors: this.testResults.errors,
            testData: this.testData,
            config: this.config
        };

        console.log('\n======================================');
        console.log('  Integration Test Report');
        console.log('======================================');
        console.log(`Timestamp: ${timestamp}`);
        console.log(`Total Tests: ${this.testResults.total}`);
        console.log(`Passed: ${this.testResults.passed}`);
        console.log(`Failed: ${this.testResults.failed}`);
        console.log(`Skipped: ${this.testResults.skipped}`);
        console.log(`Success Rate: ${successRate}%`);

        if (this.testResults.errors.length > 0) {
            console.log('\nFailed Tests:');
            this.testResults.errors.forEach(error => {
                console.log(`  - ${error.testName}: ${error.details}`);
            });
        }

        return report;
    }

    async runAllTests() {
        console.log('Starting FHE Market Integration Tests...\n');
        
        await this.testHealthEndpoints();
        await this.testFHEKeyGeneration();
        await this.testFHEEncryption();
        await this.testJobSubmission();
        await this.testCoprocessorInference();
        await this.testEndToEndWorkflow();
        await this.testPerformanceBaseline();
        await this.testConcurrentRequests();
        await this.testErrorHandling();
        
        return this.generateReport();
    }
}

// Export for use as a module or run directly
if (require.main === module) {
    const testSuite = new IntegrationTestSuite();
    testSuite.runAllTests()
        .then(report => {
            process.exit(report.summary.failed === 0 ? 0 : 1);
        })
        .catch(error => {
            console.error('Test suite failed:', error);
            process.exit(1);
        });
}

module.exports = IntegrationTestSuite;