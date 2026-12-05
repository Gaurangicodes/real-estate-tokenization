# API Contract

Interactive OpenAPI documentation is served automatically by FastAPI at `http://127.0.0.1:8000/docs`.

## Endpoints

| Method + Path | Purpose | Access |
| --- | --- | --- |
| `GET /health` | Service health check | Public |
| `GET /properties` | List fictional properties (`?q=&status=`) | Public |
| `GET /properties/{id}` | Property detail by UUID or slug | Public |
| `GET /properties/{id}/floors` | Ordered floors and units | Public |
| `POST /auth/register` | Register demo investor | Public (rate-limited) |
| `POST /auth/login` | Authenticate & issue JWTs | Public (rate-limited) |
| `GET /auth/me` | Current user, KYC status, verified wallets | Authenticated |
| `POST /auth/kyc/submit` | Submit mock KYC record | Authenticated (rate-limited) |
| `POST /wallet/nonce` | Request EIP-191 sign-in challenge | Authenticated |
| `POST /wallet/verify` | Verify wallet signature | Authenticated |
| `POST /investments/intents` | Create server-calculated intent | Investor (KYC + wallet verified) |
| `POST /investments/{id}/simulate-payment` | Record demo simulated payment | Investor |
| `POST /investments/{id}/confirm` | Verify mint tx receipt via RPC | Investor / Admin |
| `GET /portfolio` | Portfolio totals & indexed holdings | Investor |
| `GET /transactions` | Paginated transaction history | Investor |
| `GET /distributions` | List distributions & user claim status | Investor |
| `GET /distributions/{id}/proof` | Fetch claim amount & Merkle proof | Investor |
| `POST /distributions/{id}/claims/confirm` | Verify `DividendClaimed` receipt | Investor |
| `GET /marketplace/listings` | Paginated marketplace listings | Public |
| `POST /marketplace/listings` | Create draft listing (checks balance) | Investor |
| `POST /marketplace/listings/{id}/activate` | Verify `ListingCreated` escrow tx | Seller |
| `POST /marketplace/listings/{id}/buy` | Verify `ListingFilled` purchase tx | Buyer (not seller) |
| `POST /marketplace/listings/{id}/cancel` | Cancel listing | Seller |
| `POST /admin/properties` | Create fictional property + floors | Admin |
| `GET /admin/kyc` | List mock KYC queue | Admin |
| `POST /admin/kyc/{id}/review` | Approve/reject mock KYC | Admin |
| `GET /admin/intents` | List recent investment intents | Admin |
| `POST /admin/distributions` | Compute snapshot & Merkle tree | Admin |
| `GET /admin/cap-table/{property_id}` | Cap table & property analytics | Admin |
