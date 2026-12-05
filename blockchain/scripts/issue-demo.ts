import { network } from "hardhat";

/**
 * Local demo issuer helper.
 * Usage:
 *   $env:PROPERTY_UNITS_ADDRESS="0x..."
 *   $env:INVESTOR_ADDRESS="0x..."
 *   $env:TOKEN_ID="1"
 *   $env:AMOUNT="5"
 *   npx hardhat run scripts/issue-demo.ts --network localhost
 */
async function main() {
  const { ethers } = await network.getOrCreate();
  const [admin] = await ethers.getSigners();

  const contractAddress = process.env.PROPERTY_UNITS_ADDRESS;
  const investorAddress = process.env.INVESTOR_ADDRESS;
  const tokenId = BigInt(process.env.TOKEN_ID || "1");
  const amount = BigInt(process.env.AMOUNT || "5");

  if (!contractAddress || !investorAddress) {
    throw new Error(
      "Set PROPERTY_UNITS_ADDRESS and INVESTOR_ADDRESS environment variables first."
    );
  }

  const propertyUnits = await ethers.getContractAt(
    "PropertyUnits",
    contractAddress,
    admin
  );

  const tx = await propertyUnits.issue(investorAddress, tokenId, amount);
  const receipt = await tx.wait();
  console.log("Issued demo units successfully.");
  console.log("Transaction hash:", receipt?.hash);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
