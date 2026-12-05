import { defineConfig } from "hardhat/config";
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import "dotenv/config";

const sepoliaRpcUrl = process.env.SEPOLIA_RPC_URL?.trim();
const deployerPrivateKey = process.env.DEPLOYER_PRIVATE_KEY?.trim();

export default defineConfig({
  plugins: [hardhatToolboxMochaEthers],
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    localhost: {
      type: "http",
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    ...(sepoliaRpcUrl && deployerPrivateKey
      ? {
          sepolia: {
            type: "http" as const,
            url: sepoliaRpcUrl,
            accounts: [deployerPrivateKey],
          },
        }
      : {}),
  },
});
