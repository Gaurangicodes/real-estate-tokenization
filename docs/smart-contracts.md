# Smart Contracts (`blockchain/`)

Educational contracts compiled with Solidity `0.8.28` and OpenZeppelin `5.6.1`.

## Contracts

1. **`PropertyUnits.sol`** (`ERC1155`, `AccessControl`, `Pausable`):
   - `DEFAULT_ADMIN_ROLE` creates property token schemes (`createScheme(tokenId, cap)`) and pauses/unpauses transfers.
   - `ISSUER_ROLE` mints up to `maxSupply[tokenId]` via `issue(investor, tokenId, amount)`.
2. **`DemoINR.sol`** (`ERC20`, `AccessControl`):
   - Fictional 2-decimal settlement token (`1 unit = 1 paise`) for demo dividend payouts and secondary trades.
3. **`DividendDistributor.sol`** (`AccessControl`, `Pausable`, `ReentrancyGuard`, `SafeERC20`, `MerkleProof`):
   - Stores distribution Merkle root, snapshot block, and funded amount.
   - Double-hashed leaf: `keccak256(bytes.concat(keccak256(abi.encode(distributionId, investor, amount))))`.
   - Enforces one claim per wallet per distribution and reverts safely if distributor balance is insufficient.
4. **`PropertyMarketplace.sol`** (`AccessControl`, `Pausable`, `ReentrancyGuard`, `ERC1155Holder`, `SafeERC20`):
   - Escrows ERC-1155 tokens on `createListing`, supports full/partial fills (`buyListing`), prevents buying your own listing, and returns remaining escrowed units on `cancelListing`.

## Local Hardhat Commands

```powershell
cd blockchain
npx hardhat compile
npx hardhat test
npx hardhat node
npx hardhat run scripts/deploy-local.ts --network localhost
```
