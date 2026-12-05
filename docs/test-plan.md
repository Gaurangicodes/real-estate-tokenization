# Test Plan & Verification Matrix

## Automated Test Suites

| Workspace | Command | Coverage |
| --- | --- | --- |
| Blockchain | `cd blockchain; npx hardhat test` | 8 Mocha/Ethers tests covering roles, supply caps, pause/unpause, Merkle proof claims, replay prevention, insufficient balance, marketplace escrow & self-buy guard |
| Backend | `cd backend; .\.venv\Scripts\python.exe -m pytest -q` | 5 unit & FastAPI integration tests covering integer paise math, floor pro-rata allocation, Merkle proof verification, KYC 403 guard, supply 409 conflict, idempotent receipt confirm, distributions, and marketplace |
| Frontend | `cd frontend; npm run build; npm run lint` | TypeScript compilation, Vite production bundle, ESLint React 19 rules |

## Manual Responsive & Browser Checklist

- Verify `375x812`, `390x844`, `768x1024`, `1280x800`, and `1440x900` viewports with no horizontal overflow.
- Verify 3D floor clicks and list-based floor selector stay synchronized.
- Verify stopping the backend displays a clear retry state instead of a blank screen.
- Verify MetaMask wrong-network banner and `Switch network` prompt.
