# Database Schema & Migrations

## Local PostgreSQL 19 Setup

1. Ensure the PostgreSQL 19 Windows service is running on port `5432`.
2. Connect as `postgres` in pgAdmin or `psql` and create the application role and database:

```sql
CREATE USER gateway_app WITH PASSWORD 'YOUR_LOCAL_DEV_PASSWORD';
CREATE DATABASE property_gateway OWNER gateway_app;
GRANT ALL PRIVILEGES ON DATABASE property_gateway TO gateway_app;
```

3. Configure `backend/.env` with `DATABASE_URL=postgresql+psycopg://gateway_app:YOUR_LOCAL_DEV_PASSWORD@localhost:5432/property_gateway`.
4. Run Alembic migrations from `backend/`:

```powershell
.\.venv\Scripts\alembic.exe upgrade head
```

## Tables

- `users`, `kyc_records`, `wallets`, `audit_logs`
- `properties`, `floors`, `units`
- `investment_intents`, `holdings_cache`, `transactions`
- `distributions`, `claims`
- `listings`, `trades`

## Money & Precision Rules

- All INR values are stored as integer paise (`BIGINT`).
- Token quantities are stored as whole-integer `BIGINT`.
- Wallet addresses are normalized to lowercase for indexing/lookup while keeping EIP-55 `checksum_address` for display.
