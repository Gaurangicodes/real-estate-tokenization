# Deployment & Environment Guide

## Local Development Summary

1. **PostgreSQL 19**: Start PostgreSQL on `localhost:5432`, create user `gateway_app` and database `property_gateway`, copy `backend/.env.example` to `backend/.env` with your local DB password, and run `.\.venv\Scripts\alembic.exe upgrade head`.
2. **Hardhat Local Node**: In Terminal 3 (`blockchain/`), start `npx hardhat node` and run `npx hardhat run scripts/deploy-local.ts --network localhost`. Copy the printed contract addresses into `backend/.env` and `frontend/.env.local`.
3. **FastAPI**: In Terminal 2 (`backend/`), run `.\.venv\Scripts\uvicorn.exe app.main:app --reload`.
4. **Vite**: In Terminal 1 (`frontend/`), run `npm run dev`.

## Production / Testnet Notes

- **Frontend**: Deploy `frontend/` as a static site (`npm install && npm run build`, publish `dist/`). Set public `VITE_API_BASE_URL`, `VITE_CHAIN_ID`, and contract addresses only.
- **Backend**: Deploy `backend/` as a Python web service (`pip install -r requirements.txt`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`). Configure `DATABASE_URL`, strong `JWT_SECRET` (>=32 chars), `CORS_ORIGINS`, `RPC_URL`, and contract addresses in the host secret manager. Run `alembic upgrade head` on release.
- **Smart Contracts**: Deploy only to a public testnet (e.g. Sepolia) for educational demos; never use mainnet or real assets.
