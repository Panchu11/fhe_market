// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title Marketplace
 * @dev A marketplace for encrypted LLM inference jobs using FHE
 * @notice This contract handles job posting, coprocessor commits, and escrow
 * 
 * ZAMA-TODO: Integrate fhevm-solidity encrypted types for ciphertext handles
 * ZAMA-TODO: Replace bytes32 handles with encrypted uint types from fhevm-solidity
 * ZAMA-TODO: Add encrypted access control for job results
 */
contract Marketplace {
    /// @dev Job structure containing all job metadata
    struct Job {
        bytes32 id;
        address client;
        bytes32 ciphertextHandle;    // ZAMA-TODO: Replace with encrypted handle type
        address token;
        uint256 price;
        uint8 minCommitCount;
        bool fulfilled;
    }

    /// @dev Mapping from job ID to job details
    mapping(bytes32 => Job) public jobs;
    
    /// @dev Mapping from job ID to digest to commit count (for consensus)
    mapping(bytes32 => mapping(bytes32 => uint256)) public commitCounts;
    
    /// @dev Mapping from job ID to winning digest (after consensus)
    mapping(bytes32 => bytes32) public winningDigest;

    /// @dev Emitted when a new job is posted
    event JobPosted(
        bytes32 indexed id, 
        address indexed client, 
        bytes32 ciphertextHandle, 
        uint256 price, 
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
        uint256 amount
    );

    /**
     * @notice Post a new encrypted job to the marketplace
     * @param id Unique job identifier
     * @param ciphertextHandle Handle to the encrypted job payload stored off-chain
     * @param token ERC20 token address for payment (ZAMA-TODO: replace with FHEVM token)
     * @param price Amount to pay for job completion
     * @param minCommitCount Minimum number of coprocessor commits required for consensus
     * @dev Transfers payment from client to this contract as escrow
     */
    function postJob(
        bytes32 id, 
        bytes32 ciphertextHandle, 
        address token, 
        uint256 price, 
        uint8 minCommitCount
    ) external {
        require(jobs[id].client == address(0), "Marketplace: job exists");
        require(minCommitCount > 0, "Marketplace: minCommitCount must > 0");
        
        // Transfer payment to escrow
        IERC20(token).transferFrom(msg.sender, address(this), price);
        
        // Store job details
        jobs[id] = Job({
            id: id, 
            client: msg.sender, 
            ciphertextHandle: ciphertextHandle, 
            token: token, 
            price: price, 
            minCommitCount: minCommitCount, 
            fulfilled: false
        });
        
        emit JobPosted(id, msg.sender, ciphertextHandle, price, minCommitCount);
    }

    /**
     * @notice Submit a computation result commit for a job
     * @param jobId The ID of the job being committed to
     * @param digest Hash of the computed result (ZAMA-TODO: use encrypted result hash)
     * @dev When enough commits are received for the same digest, job is fulfilled and payment released
     */
    function commit(bytes32 jobId, bytes32 digest) external {
        require(jobs[jobId].client != address(0), "Marketplace: invalid job");
        require(!jobs[jobId].fulfilled, "Marketplace: already fulfilled");
        
        // Increment commit count for this digest
        commitCounts[jobId][digest] += 1;
        emit CoprocessorCommitted(jobId, digest, msg.sender);
        
        // Check if consensus reached
        if (commitCounts[jobId][digest] >= jobs[jobId].minCommitCount) {
            jobs[jobId].fulfilled = true;
            winningDigest[jobId] = digest;
            
            // Release payment to the committer (simplified - could split among all committers)
            // ZAMA-TODO: Implement fair payment distribution among all consensus participants
            IERC20(jobs[jobId].token).transfer(msg.sender, jobs[jobId].price);
            emit Paid(jobId, msg.sender, jobs[jobId].price);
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
     * @notice Get the winning digest for a fulfilled job
     * @param jobId The job ID to query
     * @return The digest that achieved consensus (zero if not fulfilled)
     */
    function getWinningDigest(bytes32 jobId) external view returns (bytes32) {
        require(jobs[jobId].fulfilled, "Marketplace: job not fulfilled");
        return winningDigest[jobId];
    }
}