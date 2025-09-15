import { ethers } from "hardhat";

async function main() {
  console.log("Deploying FHE Market contracts...");

  // Get the ContractFactory and Signers
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await deployer.getBalance()).toString());

  // Deploy Marketplace contract
  const Marketplace = await ethers.getContractFactory("Marketplace");
  const marketplace = await Marketplace.deploy();

  await marketplace.deployed();

  console.log("✅ Marketplace deployed to:", marketplace.address);

  // Deploy a test ERC20 token for demo purposes
  const TestToken = await ethers.getContractFactory("TestToken");
  const testToken = await TestToken.deploy("FHE Test Token", "FTT", ethers.utils.parseEther("1000000"));
  
  await testToken.deployed();
  
  console.log("✅ Test Token deployed to:", testToken.address);

  // Save deployment info
  const deploymentInfo = {
    marketplace: marketplace.address,
    testToken: testToken.address,
    deployer: deployer.address,
    network: "localhost",
    timestamp: new Date().toISOString(),
  };

  console.log("\n📋 Deployment Summary:");
  console.log(JSON.stringify(deploymentInfo, null, 2));

  // Write deployment info to file for other scripts to use
  const fs = require("fs");
  fs.writeFileSync("deployment.json", JSON.stringify(deploymentInfo, null, 2));
  
  console.log("\n✅ Deployment info saved to deployment.json");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });