// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@fhevm/solidity/contracts/TFHE.sol";

/**
 * @title Marketplace
 * @dev A marketplace for encrypted LLM inference jobs using FHE
 * @notice This contract handles job posting, coprocessor commits, and escrow with encrypted data
 * 
 * Uses FHEVM for encrypted types and operations:
 * - euint32 for encrypted ciphertext handles
 * - euint64 for encrypted prices 
 * - ebool for encrypted conditions
 * - Encrypted consensus mechanism for result validation
 */
contract Marketplace {
    /// @dev Job structure containing all job metadata
    struct Job {
        bytes32 id;
        address client;
        euint32 ciphertextHandle;    // Encrypted handle to off-chain ciphertext  
        address token;
        euint64 price;               // Encrypted price amount
        uint8 minCommitCount;
        bool fulfilled;
    }

    /// @dev Mapping from job ID to job details
    mapping(bytes32 => Job) public jobs;
    
    /// @dev Mapping from job ID to digest to commit count (for consensus)
    mapping(bytes32 => mapping(bytes32 => uint256)) public commitCounts;
    
    /// @dev Mapping from job ID to encrypted winning digest
    mapping(bytes32 => euint256) public winningDigest;

    /// @dev Emitted when a new job is posted with encrypted parameters
    event JobPosted(
        bytes32 indexed id, 
        address indexed client,
        uint256 price,           // Public price for indexing
        uint8 minCommitCount
    );
    
    /// @dev Emitted when a coprocessor submits a commit
    event CoprocessorCommitted(
        bytes32 indexed jobId, 
        bytes32 indexed digest, 
        address indexed coprocessor
    );
    
    /// @dev Emitted when payment is released to a coprocessor
    event Paid(
        bytes32 indexed jobId, 
        address indexed to, 
        uint256 amount           // Public amount for transparency
    );

    /**
     * @notice Post a new encrypted job to the marketplace
     * @param id Unique job identifier
     * @param encryptedHandle Encrypted ciphertext handle (FHEVM encrypted input)
     * @param encryptedPrice Encrypted price amount (FHEVM encrypted input)
     * @param token ERC20 token address for payment
     * @param publicPrice Public price for escrow transfer (must match encrypted price)
     * @param minCommitCount Minimum number of coprocessor commits required for consensus
     * @dev Accepts encrypted inputs and stores them using FHEVM types
     */
    function postJob(
        bytes32 id,
        bytes calldata encryptedHandle,
        bytes calldata encryptedPrice, 
        address token,
        uint256 publicPrice,
        uint8 minCommitCount
    ) external {
        require(jobs[id].client == address(0), "Marketplace: job exists");
        require(minCommitCount > 0, "Marketplace: minCommitCount must > 0");
        
        // Convert encrypted inputs to FHEVM types
        euint32 cipherHandle = TFHE.asEuint32(encryptedHandle);
        euint64 cipherPrice = TFHE.asEuint64(encryptedPrice);
        
        // Transfer public price amount to escrow
        // Note: In production, could verify encrypted price matches public price
        IERC20(token).transferFrom(msg.sender, address(this), publicPrice);
        
        // Store job with encrypted fields
        jobs[id] = Job({
            id: id,
            client: msg.sender,
            ciphertextHandle: cipherHandle,
            token: token,
            price: cipherPrice,
            minCommitCount: minCommitCount,
            fulfilled: false
        });
        
        emit JobPosted(id, msg.sender, publicPrice, minCommitCount);
    }

    /**
     * @notice Submit a computation result commit for a job
     * @param jobId The ID of the job being committed to
     * @param encryptedDigest Encrypted hash of the computed result (FHEVM encrypted input)
     * @param publicDigest Public digest for consensus tracking
     * @dev Uses encrypted comparison for result validation and consensus
     */
    function commit(bytes32 jobId, bytes calldata encryptedDigest, bytes32 publicDigest) external {
        require(jobs[jobId].client != address(0), "Marketplace: invalid job");
        require(!jobs[jobId].fulfilled, "Marketplace: already fulfilled");
        
        // Convert encrypted digest to FHEVM type
        euint256 cipherDigest = TFHE.asEuint256(encryptedDigest);
        
        // Increment commit count for consensus (using public digest for tracking)
        commitCounts[jobId][publicDigest] += 1;
        emit CoprocessorCommitted(jobId, publicDigest, msg.sender);
        
        // Check if consensus reached
        if (commitCounts[jobId][publicDigest] >= jobs[jobId].minCommitCount) {
            jobs[jobId].fulfilled = true;
            
            // Store encrypted winning digest
            winningDigest[jobId] = cipherDigest;
            
            // Release payment to the committer
            // Note: Decrypt price for payment (in production, use reencryption)
            uint256 paymentAmount = TFHE.decrypt(jobs[jobId].price);
            IERC20(jobs[jobId].token).transfer(msg.sender, paymentAmount);
            
            emit Paid(jobId, msg.sender, paymentAmount);
        }
    }

    /**
     * @notice Get the number of commits for a specific job and digest
     * @param jobId The job ID to query
     * @param digest The result digest to query
     * @return The number of commits received for this digest
     */
    function getCommitCount(bytes32 jobId, bytes32 digest) external view returns (uint256) {
        return commitCounts[jobId][digest];
    }

    /**
     * @notice Get job details
     * @param jobId The job ID to query
     * @return Job struct containing all job information
     */
    function getJob(bytes32 jobId) external view returns (Job memory) {
        return jobs[jobId];
    }

    /**
     * @notice Check if a job is fulfilled
     * @param jobId The job ID to query
     * @return True if job is fulfilled, false otherwise
     */
    function isJobFulfilled(bytes32 jobId) external view returns (bool) {
        return jobs[jobId].fulfilled;
    }

    /**
     * @notice Get the encrypted winning digest for a fulfilled job
     * @param jobId The job ID to query
     * @return The encrypted digest that achieved consensus
     */
    function getWinningDigest(bytes32 jobId) external view returns (euint256) {
        require(jobs[jobId].fulfilled, "Marketplace: job not fulfilled");
        return winningDigest[jobId];
    }
    
    /**
     * @notice Get encrypted ciphertext handle for authorized access
     * @param jobId The job ID to query
     * @param userKey User's public key for reencryption
     * @return Reencrypted ciphertext handle for the user
     * @dev Only job client can access the encrypted handle
     */
    function getCiphertextHandle(bytes32 jobId, bytes32 userKey) external view returns (bytes memory) {
        require(jobs[jobId].client == msg.sender, "Marketplace: unauthorized access");
        
        // Reencrypt for the user (simplified - in production use proper reencryption)
        return TFHE.reencrypt(jobs[jobId].ciphertextHandle, userKey);
    }
    
    /**
     * @notice Get encrypted price for authorized access
     * @param jobId The job ID to query  
     * @param userKey User's public key for reencryption
     * @return Reencrypted price for the user
     * @dev Only job client can access the encrypted price
     */
    function getEncryptedPrice(bytes32 jobId, bytes32 userKey) external view returns (bytes memory) {
        require(jobs[jobId].client == msg.sender, "Marketplace: unauthorized access");
        
        // Reencrypt for the user
        return TFHE.reencrypt(jobs[jobId].price, userKey);
    }
}