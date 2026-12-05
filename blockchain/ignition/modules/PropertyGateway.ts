import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const PropertyGatewayModule = buildModule("PropertyGatewayModule", (m) => {
  const admin = m.getAccount(0);
  const baseUri = m.getParameter(
    "baseUri",
    "https://demo.estate-x.local/metadata/{id}.json"
  );

  const propertyUnits = m.contract("PropertyUnits", [baseUri, admin]);
  const demoInr = m.contract("DemoINR", [admin]);
  const dividendDistributor = m.contract("DividendDistributor", [
    demoInr,
    admin,
  ]);
  const propertyMarketplace = m.contract("PropertyMarketplace", [
    propertyUnits,
    demoInr,
    admin,
  ]);

  return {
    propertyUnits,
    demoInr,
    dividendDistributor,
    propertyMarketplace,
  };
});

export default PropertyGatewayModule;
