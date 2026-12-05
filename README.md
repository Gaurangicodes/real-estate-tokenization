# Real Estate Tokenization Gateway (`ESTATE / X`)

An educational, full-stack prototype for exploring fictional commercial real estate buildings in 3D, inspecting floors and units, simulating fractional investments, issuing ERC-1155 testnet/local tokens, tracking portfolio ownership, claiming Merkle-proof simulated distributions, and trading fixed-price demo listings.

> **Educational Prototype Disclaimer:** All properties, valuations, simulated payments, rental yields, and token values are fictional. This software does not create legal ownership of any underlying property and does not constitute a regulated investment offering.

## Workspaces

- [frontend/](file:///c:/Users/Ansh/Desktop/real-estate-tokenization/frontend) — React 19, TypeScript, Vite, Tailwind CSS v4, React Three Fiber, ethers.js v6, Recharts, `qrcode.react`
- [backend/](file:///c:/Users/Ansh/Desktop/real-estate-tokenization/backend) — Python 3.13, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 19, Argon2, PyJWT, Web3.py
- [blockchain/](file:///c:/Users/Ansh/Desktop/real-estate-tokenization/blockchain) — Solidity 0.8.28, OpenZeppelin 5.6.1, Hardhat 3 (`PropertyUnits`, `DemoINR`, `DividendDistributor`, `PropertyMarketplace`)
- [docs/](file:///c:/Users/Ansh/Desktop/real-estate-tokenization/docs) — Architecture, database, API, smart contracts, test plan, and deployment guides

## Quick Start (Windows)

### 1. Database (PostgreSQL 19)

Ensure PostgreSQL 19 is running on port `5432`, then create the database user and schema:

```sql
CREATE USER gateway_app WITH PASSWORD 'CHANGE_ME';
CREATE DATABASE property_gateway OWNER gateway_app;
GRANT ALL PRIVILEGES ON DATABASE property_gateway TO gateway_app;
```

Copy `backend/.env.example` to `backend/.env`, update `DATABASE_URL` with your password, and run migrations:

```powershell
cd backend
.\.venv\Scripts\alembic.exe upgrade head
```

### 2. Local Blockchain (Hardhat 3)

```powershell
cd blockchain
npx hardhat node
```

In another terminal:

```powershell
cd blockchain
npx hardhat run scripts/deploy-local.ts --network localhost
```

Paste the deployed contract addresses into `backend/.env` and `frontend/.env.local`.

### 3. Backend API (FastAPI)

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload
```

### 4. Frontend App (Vite)

```powershell
cd frontend
npm run dev
```

## Verification Commands

```powershell
# Smart contract tests
cd blockchain
npx hardhat test

# Backend unit & API tests
cd ..\backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend production build & lint
cd ..\frontend
npm run build
npm run lint
```

## Seeded Demo Accounts (Development Only)

- **Demo Investor (KYC Verified):** `investor@estatex.demo` / `DemoInvestor123!`
- **Demo Admin:** `admin@estatex.demo` / `DemoAdmin123!`
