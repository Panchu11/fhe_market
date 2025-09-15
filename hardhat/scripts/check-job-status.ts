import { ethers } from "hardhat";

async function main() {
  console.log("Checking job status...");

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

  // Get recent job events
  const filter = marketplace.filters.JobPosted();
  const events = await marketplace.queryFilter(filter, -100); // Last 100 blocks

  if (events.length === 0) {
    console.log("No jobs found");
    return;
  }

  console.log(`Found ${events.length} job(s):`);

  for (const event of events) {
    const jobId = event.args.id;
    const job = await marketplace.getJob(jobId);
    
    console.log(`\n📋 Job ${jobId.substring(0, 10)}...`);
    console.log(`  Client: ${job.client}`);
    console.log(`  Price: ${ethers.utils.formatEther(job.price)} ETH`);
    console.log(`  Min Commits: ${job.minCommitCount}`);
    console.log(`  Fulfilled: ${job.fulfilled ? '✅ Yes' : '❌ No'}`);
    
    if (job.fulfilled) {
      const winningDigest = await marketplace.getWinningDigest(jobId);
      console.log(`  Winning Digest: ${winningDigest.substring(0, 20)}...`);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Status check failed:", error);
    process.exit(1);
  });