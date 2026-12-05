# Architecture Overview

## System Layers

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, R3F, Drei, Recharts | Responsive UI, interactive 3D building, wallet connection, investment timeline |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic Settings | Auth, mock KYC, server-side calculations, RPC receipt verification, Merkle snapshots |
| Database | PostgreSQL 19 | Profiles, properties, floors, units, intents, holdings cache, audit logs, listings |
| Blockchain | Solidity 0.8.28, OpenZeppelin 5.6.1, Hardhat 3, ethers v6 | ERC-1155 `PropertyUnits`, `DemoINR`, `DividendDistributor`, `PropertyMarketplace` |

## Source of Truth Rules

- **PostgreSQL** is the source of truth for user accounts, mock KYC status, fictional property/floor/unit metadata, investment intents, payment simulations, and marketplace draft listings.
- **Blockchain** is the source of truth for confirmed ERC-1155 token balances, dividend claim redemptions, and escrowed secondary listings.
- Browser requests never directly credit `holdings_cache` or mark an intent `CONFIRMED`; the backend independently fetches and validates transaction receipts over JSON-RPC (`ChainVerifier`).
- Wallet private keys and seed phrases are never stored in PostgreSQL, `localStorage`, frontend `VITE_*` variables, or source code.

## Investment Flow

1. Authenticated, mock-KYC-verified investor with a signed-challenge-verified wallet submits `POST /investments/intents`.
2. Backend checks positive quantity <= available supply and computes integer `amount_paise` and basis points.
3. Investor triggers `POST /investments/{id}/simulate-payment` (explicitly marked as demo simulation).
4. Authorized issuer mints ERC-1155 tokens on-chain via `PropertyUnits.issue(investor, tokenId, quantity)`.
5. `POST /investments/{id}/confirm` fetches the receipt via RPC, verifies `status == 1`, chain ID, contract address, `TransferSingle`/`TransferBatch` event recipient/tokenId/amount, updates `holdings_cache`, decrements supply, and writes `transactions` and `audit_logs`.
