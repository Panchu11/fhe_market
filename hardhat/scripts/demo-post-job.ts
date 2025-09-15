import { ethers } from "hardhat";

async function main() {
  console.log("Running demo job posting...");

  const [deployer, client] = await ethers.getSigners();
  
  // Load deployment info
  const fs = require('fs');
  let deploymentInfo;
  try {
    deploymentInfo = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));
  } catch (error) {
    console.error("Could not load deployment info. Make sure contracts are deployed.");
    return;
  }

  const marketplace = await ethers.getContractAt("Marketplace", deploymentInfo.marketplace);
  const testToken = await ethers.getContractAt("TestToken", deploymentInfo.testToken);

  // Generate job data
  const jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("demo-job-" + Date.now()));
  const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("demo-ciphertext"));
  const price = ethers.utils.parseEther("1.0");
  const minCommitCount = 2;

  console.log("Job details:");
  console.log("  Job ID:", jobId);
  console.log("  Client:", client.address);
  console.log("  Price:", ethers.utils.formatEther(price), "ETH");
  console.log("  Min Commits:", minCommitCount);

  // Mint tokens to client
  await testToken.mint(client.address, ethers.utils.parseEther("10"));
  console.log("✅ Minted test tokens to client");

  // Approve marketplace to spend tokens
  await testToken.connect(client).approve(marketplace.address, price);
  console.log("✅ Approved marketplace to spend tokens");

  // Post job
  const tx = await marketplace.connect(client).postJob(
    jobId,
    ciphertextHandle,
    testToken.address,
    price,
    minCommitCount
  );
  
  const receipt = await tx.wait();
  console.log("✅ Job posted successfully!");
  console.log("  Transaction hash:", receipt.transactionHash);
  console.log("  Gas used:", receipt.gasUsed.toString());

  // Check job details
  const job = await marketplace.getJob(jobId);
  console.log("📋 Job confirmed on-chain:");
  console.log("  Client:", job.client);
  console.log("  Price:", ethers.utils.formatEther(job.price));
  console.log("  Fulfilled:", job.fulfilled);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Demo script failed:", error);
    process.exit(1);
  });