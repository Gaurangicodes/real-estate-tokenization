import { network } from "hardhat";

/**
 * Local development deployment script.
 * Deploys PropertyUnits, DemoINR, DividendDistributor, and PropertyMarketplace
 * and seeds the two demo property schemes matching the backend seed data.
 */
async function main() {
  const { ethers } = await network.getOrCreate();
  const [admin] = await ethers.getSigners();

  console.log("Deploying contracts with admin:", admin.address);

  const propertyUnits = await ethers.deployContract("PropertyUnits", [
    "https://demo.estate-x.local/metadata/{id}.json",
    admin.address,
  ]);
  await propertyUnits.waitForDeployment();

  const demoInr = await ethers.deployContract("DemoINR", [admin.address]);
  await demoInr.waitForDeployment();

  const dividendDistributor = await ethers.deployContract(
    "DividendDistributor",
    [await demoInr.getAddress(), admin.address]
  );
  await dividendDistributor.waitForDeployment();

  const propertyMarketplace = await ethers.deployContract(
    "PropertyMarketplace",
    [await propertyUnits.getAddress(), await demoInr.getAddress(), admin.address]
  );
  await propertyMarketplace.waitForDeployment();

  // Seed initial demo property schemes:
  // Token ID 1 -> The Meridian (10,000 total units)
  // Token ID 2 -> Aster Business Tower (10,000 total units)
  await (await propertyUnits.createScheme(1n, 10_000n)).wait();
  await (await propertyUnits.createScheme(2n, 10_000n)).wait();

  const addresses = {
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    admin: admin.address,
    propertyUnits: await propertyUnits.getAddress(),
    demoInr: await demoInr.getAddress(),
    dividendDistributor: await dividendDistributor.getAddress(),
    propertyMarketplace: await propertyMarketplace.getAddress(),
  };

  console.log("Deployed addresses:");
  console.log(JSON.stringify(addresses, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
