import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.getOrCreate();

function hashLeaf(
  distributionId: bigint,
  investor: string,
  amount: bigint
): string {
  const inner = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint256", "address", "uint256"],
      [distributionId, investor, amount]
    )
  );
  return ethers.keccak256(inner);
}

function sortPair(a: string, b: string): [string, string] {
  return BigInt(a) <= BigInt(b) ? [a, b] : [b, a];
}

function hashPair(a: string, b: string): string {
  const [left, right] = sortPair(a, b);
  return ethers.keccak256(ethers.concat([left, right]));
}

describe("Real Estate Tokenization Gateway Contracts", function () {
  describe("PropertyUnits (ERC-1155)", function () {
    async function deployPropertyUnitsFixture() {
      const [admin, issuer, investorA, investorB, outsider] =
        await ethers.getSigners();
      const propertyUnits = await ethers.deployContract("PropertyUnits", [
        "https://demo.estate-x.local/metadata/{id}.json",
        admin.address,
      ]);
      await propertyUnits.waitForDeployment();
      return { propertyUnits, admin, issuer, investorA, investorB, outsider };
    }

    it("allows admin to create a property scheme and rejects non-admin", async function () {
      const { propertyUnits, outsider } = await deployPropertyUnitsFixture();

      await expect(propertyUnits.createScheme(1n, 1000n))
        .to.emit(propertyUnits, "PropertySchemeCreated")
        .withArgs(1n, 1000n);

      expect(await propertyUnits.maxSupply(1n)).to.equal(1000n);

      await expect(
        propertyUnits.connect(outsider).createScheme(2n, 500n)
      ).to.be.revertedWithCustomError(
        propertyUnits,
        "AccessControlUnauthorizedAccount"
      );
    });

    it("allows issuer to mint up to cap and rejects minting above cap", async function () {
      const { propertyUnits, investorA, investorB } =
        await deployPropertyUnitsFixture();
      await propertyUnits.createScheme(1n, 100n);

      await expect(propertyUnits.issue(investorA.address, 1n, 60n))
        .to.emit(propertyUnits, "UnitsIssued")
        .withArgs(investorA.address, 1n, 60n);

      expect(await propertyUnits.balanceOf(investorA.address, 1n)).to.equal(60n);
      expect(await propertyUnits.minted(1n)).to.equal(60n);

      await propertyUnits.issue(investorB.address, 1n, 40n);
      expect(await propertyUnits.balanceOf(investorB.address, 1n)).to.equal(40n);
      expect(await propertyUnits.minted(1n)).to.equal(100n);

      await expect(
        propertyUnits.issue(investorA.address, 1n, 1n)
      ).to.be.revertedWith("cap exceeded");
    });

    it("rejects non-issuer, zero address, and zero amount", async function () {
      const { propertyUnits, investorA, outsider } =
        await deployPropertyUnitsFixture();
      await propertyUnits.createScheme(1n, 100n);

      await expect(
        propertyUnits.connect(outsider).issue(investorA.address, 1n, 10n)
      ).to.be.revertedWithCustomError(
        propertyUnits,
        "AccessControlUnauthorizedAccount"
      );

      await expect(
        propertyUnits.issue(ethers.ZeroAddress, 1n, 10n)
      ).to.be.revertedWith("zero investor");

      await expect(
        propertyUnits.issue(investorA.address, 1n, 0n)
      ).to.be.revertedWith("zero amount");
    });

    it("blocks minting and transfers while paused, and restores them on unpause", async function () {
      const { propertyUnits, investorA, investorB } =
        await deployPropertyUnitsFixture();
      await propertyUnits.createScheme(1n, 100n);
      await propertyUnits.issue(investorA.address, 1n, 25n);

      await propertyUnits.pause();

      await expect(
        propertyUnits.issue(investorA.address, 1n, 5n)
      ).to.be.revertedWithCustomError(propertyUnits, "EnforcedPause");

      await expect(
        propertyUnits
          .connect(investorA)
          .safeTransferFrom(investorA.address, investorB.address, 1n, 5n, "0x")
      ).to.be.revertedWith("transfers paused");

      await propertyUnits.unpause();

      await propertyUnits
        .connect(investorA)
        .safeTransferFrom(investorA.address, investorB.address, 1n, 5n, "0x");

      expect(await propertyUnits.balanceOf(investorA.address, 1n)).to.equal(20n);
      expect(await propertyUnits.balanceOf(investorB.address, 1n)).to.equal(5n);
    });
  });

  describe("DividendDistributor (Merkle Claims)", function () {
    async function deployDistributorFixture() {
      const [admin, investorA, investorB, outsider] =
        await ethers.getSigners();
      const demoInr = await ethers.deployContract("DemoINR", [admin.address]);
      await demoInr.waitForDeployment();

      const distributor = await ethers.deployContract("DividendDistributor", [
        await demoInr.getAddress(),
        admin.address,
      ]);
      await distributor.waitForDeployment();

      const distributionId = 1n;
      const amountA = 75_000n; // INR 750.00 in paise
      const amountB = 25_000n; // INR 250.00 in paise
      const totalAmount = amountA + amountB;

      const leafA = hashLeaf(distributionId, investorA.address, amountA);
      const leafB = hashLeaf(distributionId, investorB.address, amountB);
      const root = hashPair(leafA, leafB);

      await distributor.createDistribution(
        distributionId,
        1n,
        100n,
        totalAmount,
        root
      );

      return {
        demoInr,
        distributor,
        admin,
        investorA,
        investorB,
        outsider,
        distributionId,
        amountA,
        amountB,
        totalAmount,
        leafA,
        leafB,
      };
    }

    it("allows valid Merkle proof claim once and prevents replay", async function () {
      const {
        demoInr,
        distributor,
        admin,
        investorA,
        distributionId,
        amountA,
        totalAmount,
        leafB,
      } = await deployDistributorFixture();

      await demoInr.mint(admin.address, totalAmount);
      await demoInr.approve(await distributor.getAddress(), totalAmount);
      await distributor.fundDistribution(distributionId, totalAmount);

      await expect(
        distributor.connect(investorA).claim(distributionId, amountA, [leafB])
      )
        .to.emit(distributor, "DividendClaimed")
        .withArgs(distributionId, investorA.address, amountA);

      expect(await demoInr.balanceOf(investorA.address)).to.equal(amountA);

      await expect(
        distributor.connect(investorA).claim(distributionId, amountA, [leafB])
      ).to.be.revertedWith("already claimed");
    });

    it("reverts on modified amount or invalid proof", async function () {
      const {
        demoInr,
        distributor,
        admin,
        investorA,
        outsider,
        distributionId,
        amountA,
        totalAmount,
        leafB,
      } = await deployDistributorFixture();

      await demoInr.mint(admin.address, totalAmount);
      await demoInr.approve(await distributor.getAddress(), totalAmount);
      await distributor.fundDistribution(distributionId, totalAmount);

      await expect(
        distributor
          .connect(investorA)
          .claim(distributionId, amountA + 100n, [leafB])
      ).to.be.revertedWith("invalid proof");

      await expect(
        distributor.connect(outsider).claim(distributionId, amountA, [leafB])
      ).to.be.revertedWith("invalid proof");
    });

    it("reverts safely on insufficient distributor balance and respects pause", async function () {
      const { distributor, investorA, distributionId, amountA, leafB } =
        await deployDistributorFixture();

      await expect(
        distributor.connect(investorA).claim(distributionId, amountA, [leafB])
      ).to.be.revertedWith("insufficient distributor balance");

      await distributor.pause();

      await expect(
        distributor.connect(investorA).claim(distributionId, amountA, [leafB])
      ).to.be.revertedWithCustomError(distributor, "EnforcedPause");

      await distributor.unpause();
    });
  });

  describe("PropertyMarketplace (Fixed-price Escrow)", function () {
    async function deployMarketplaceFixture() {
      const [admin, seller, buyer] = await ethers.getSigners();
      const propertyUnits = await ethers.deployContract("PropertyUnits", [
        "https://demo.estate-x.local/metadata/{id}.json",
        admin.address,
      ]);
      await propertyUnits.waitForDeployment();

      const demoInr = await ethers.deployContract("DemoINR", [admin.address]);
      await demoInr.waitForDeployment();

      const marketplace = await ethers.deployContract("PropertyMarketplace", [
        await propertyUnits.getAddress(),
        await demoInr.getAddress(),
        admin.address,
      ]);
      await marketplace.waitForDeployment();

      await propertyUnits.createScheme(1n, 10_000n);
      await propertyUnits.issue(seller.address, 1n, 50n);
      await demoInr.mint(buyer.address, 10_000_000n);

      return { propertyUnits, demoInr, marketplace, admin, seller, buyer };
    }

    it("supports escrowed listing, partial/full fill, self-buy guard, and cancellation", async function () {
      const { propertyUnits, demoInr, marketplace, seller, buyer } =
        await deployMarketplaceFixture();

      const marketplaceAddr = await marketplace.getAddress();
      await propertyUnits.connect(seller).setApprovalForAll(marketplaceAddr, true);

      // Cannot list more than owned
      await expect(
        marketplace.connect(seller).createListing(1n, 51n, 100_000n)
      ).to.be.revertedWith("insufficient token balance");

      await expect(
        marketplace.connect(seller).createListing(1n, 20n, 100_000n)
      )
        .to.emit(marketplace, "ListingCreated")
        .withArgs(1n, seller.address, 1n, 20n, 100_000n);

      expect(await propertyUnits.balanceOf(marketplaceAddr, 1n)).to.equal(20n);

      // Prevent buying own listing
      await expect(
        marketplace.connect(seller).buyListing(1n, 5n)
      ).to.be.revertedWith("cannot buy own listing");

      // Partial buy by buyer
      await demoInr.connect(buyer).approve(marketplaceAddr, 2_000_000n);
      await expect(marketplace.connect(buyer).buyListing(1n, 8n))
        .to.emit(marketplace, "ListingFilled")
        .withArgs(1n, buyer.address, seller.address, 8n, 800_000n, 1n);

      expect(await propertyUnits.balanceOf(buyer.address, 1n)).to.equal(8n);
      expect(await demoInr.balanceOf(seller.address)).to.equal(800_000n);

      // Cancel remaining 12 units
      await expect(marketplace.connect(seller).cancelListing(1n))
        .to.emit(marketplace, "ListingCancelled")
        .withArgs(1n, seller.address, 12n);

      expect(await propertyUnits.balanceOf(seller.address, 1n)).to.equal(42n);
    });
  });
});
