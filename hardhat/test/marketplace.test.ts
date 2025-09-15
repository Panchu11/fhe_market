import { expect } from "chai";
import { ethers } from "hardhat";
import { Marketplace, TestToken } from "../typechain-types";
import { SignerWithAddress } from "@nomiclabs/hardhat-ethers/signers";

describe("Marketplace", function () {
  let marketplace: Marketplace;
  let testToken: TestToken;
  let owner: SignerWithAddress;
  let client: SignerWithAddress;
  let coprocessor1: SignerWithAddress;
  let coprocessor2: SignerWithAddress;
  let coprocessor3: SignerWithAddress;

  const JOB_PRICE = ethers.utils.parseEther("1");
  const MIN_COMMIT_COUNT = 2;

  beforeEach(async function () {
    [owner, client, coprocessor1, coprocessor2, coprocessor3] = await ethers.getSigners();

    // Deploy test token
    const TestToken = await ethers.getContractFactory("TestToken");
    testToken = await TestToken.deploy("Test Token", "TST", ethers.utils.parseEther("1000000"));
    await testToken.deployed();

    // Deploy marketplace
    const Marketplace = await ethers.getContractFactory("Marketplace");
    marketplace = await Marketplace.deploy();
    await marketplace.deployed();

    // Transfer tokens to client and approve marketplace
    await testToken.transfer(client.address, ethers.utils.parseEther("100"));
    await testToken.connect(client).approve(marketplace.address, ethers.utils.parseEther("100"));
  });

  describe("Job Posting", function () {
    it("Should post a job successfully", async function () {
      const jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("job1"));
      const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("ciphertext1"));

      await expect(
        marketplace.connect(client).postJob(
          jobId,
          ciphertextHandle,
          testToken.address,
          JOB_PRICE,
          MIN_COMMIT_COUNT
        )
      )
        .to.emit(marketplace, "JobPosted")
        .withArgs(jobId, client.address, ciphertextHandle, JOB_PRICE, MIN_COMMIT_COUNT);

      const job = await marketplace.getJob(jobId);
      expect(job.client).to.equal(client.address);
      expect(job.ciphertextHandle).to.equal(ciphertextHandle);
      expect(job.price).to.equal(JOB_PRICE);
      expect(job.minCommitCount).to.equal(MIN_COMMIT_COUNT);
      expect(job.fulfilled).to.be.false;
    });

    it("Should reject duplicate job IDs", async function () {
      const jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("job1"));
      const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("ciphertext1"));

      await marketplace.connect(client).postJob(
        jobId,
        ciphertextHandle,
        testToken.address,
        JOB_PRICE,
        MIN_COMMIT_COUNT
      );

      await expect(
        marketplace.connect(client).postJob(
          jobId,
          ciphertextHandle,
          testToken.address,
          JOB_PRICE,
          MIN_COMMIT_COUNT
        )
      ).to.be.revertedWith("Marketplace: job exists");
    });

    it("Should reject zero minCommitCount", async function () {
      const jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("job1"));
      const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("ciphertext1"));

      await expect(
        marketplace.connect(client).postJob(
          jobId,
          ciphertextHandle,
          testToken.address,
          JOB_PRICE,
          0
        )
      ).to.be.revertedWith("Marketplace: minCommitCount must > 0");
    });
  });

  describe("Coprocessor Commits", function () {
    let jobId: string;
    let digest: string;

    beforeEach(async function () {
      jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("job1"));
      const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("ciphertext1"));
      digest = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("result1"));

      await marketplace.connect(client).postJob(
        jobId,
        ciphertextHandle,
        testToken.address,
        JOB_PRICE,
        MIN_COMMIT_COUNT
      );
    });

    it("Should accept commits for valid jobs", async function () {
      await expect(marketplace.connect(coprocessor1).commit(jobId, digest))
        .to.emit(marketplace, "CoprocessorCommitted")
        .withArgs(jobId, digest, coprocessor1.address);

      expect(await marketplace.getCommitCount(jobId, digest)).to.equal(1);
    });

    it("Should fulfill job and pay when consensus reached", async function () {
      const initialBalance = await testToken.balanceOf(coprocessor1.address);

      // First commit (not enough for consensus)
      await marketplace.connect(coprocessor1).commit(jobId, digest);
      expect(await marketplace.isJobFulfilled(jobId)).to.be.false;

      // Second commit (reaches consensus)
      await expect(marketplace.connect(coprocessor2).commit(jobId, digest))
        .to.emit(marketplace, "Paid")
        .withArgs(jobId, coprocessor2.address, JOB_PRICE);

      expect(await marketplace.isJobFulfilled(jobId)).to.be.true;
      expect(await marketplace.getWinningDigest(jobId)).to.equal(digest);

      // Verify payment
      const finalBalance = await testToken.balanceOf(coprocessor2.address);
      expect(finalBalance.sub(initialBalance)).to.equal(JOB_PRICE);
    });

    it("Should reject commits for invalid jobs", async function () {
      const invalidJobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("nonexistent"));

      await expect(
        marketplace.connect(coprocessor1).commit(invalidJobId, digest)
      ).to.be.revertedWith("Marketplace: invalid job");
    });

    it("Should reject commits for already fulfilled jobs", async function () {
      // Fulfill the job first
      await marketplace.connect(coprocessor1).commit(jobId, digest);
      await marketplace.connect(coprocessor2).commit(jobId, digest);

      // Try to commit again
      await expect(
        marketplace.connect(coprocessor3).commit(jobId, digest)
      ).to.be.revertedWith("Marketplace: already fulfilled");
    });
  });

  describe("Multiple Coprocessors", function () {
    it("Should handle consensus with multiple coprocessors submitting same digest", async function () {
      const jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("job1"));
      const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("ciphertext1"));
      const digest = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("result1"));

      await marketplace.connect(client).postJob(
        jobId,
        ciphertextHandle,
        testToken.address,
        JOB_PRICE,
        3 // Require 3 commits
      );

      // Three coprocessors commit the same digest
      await marketplace.connect(coprocessor1).commit(jobId, digest);
      await marketplace.connect(coprocessor2).commit(jobId, digest);
      
      // Third commit should fulfill the job
      await expect(marketplace.connect(coprocessor3).commit(jobId, digest))
        .to.emit(marketplace, "Paid");

      expect(await marketplace.isJobFulfilled(jobId)).to.be.true;
      expect(await marketplace.getCommitCount(jobId, digest)).to.equal(3);
    });

    it("Should not fulfill job with conflicting digests", async function () {
      const jobId = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("job1"));
      const ciphertextHandle = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("ciphertext1"));
      const digest1 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("result1"));
      const digest2 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("result2"));

      await marketplace.connect(client).postJob(
        jobId,
        ciphertextHandle,
        testToken.address,
        JOB_PRICE,
        3 // Require 3 commits
      );

      // Coprocessors submit different digests
      await marketplace.connect(coprocessor1).commit(jobId, digest1);
      await marketplace.connect(coprocessor2).commit(jobId, digest2);
      await marketplace.connect(coprocessor3).commit(jobId, digest1);

      // Job should not be fulfilled yet (no single digest has 3 commits)
      expect(await marketplace.isJobFulfilled(jobId)).to.be.false;
      expect(await marketplace.getCommitCount(jobId, digest1)).to.equal(2);
      expect(await marketplace.getCommitCount(jobId, digest2)).to.equal(1);
    });
  });
});