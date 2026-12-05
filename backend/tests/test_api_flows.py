from eth_account import Account
from eth_account.messages import encode_defunct
from fastapi import HTTPException, status

from app.services.chain_verifier import ChainVerifier, VerifiedReceipt, get_chain_verifier


class MockChainVerifier(ChainVerifier):
    def __init__(self, *, reject_mint: bool = False):
        super().__init__(rpc_url="http://mock-rpc", chain_id=31337)
        self.reject_mint = reject_mint
        self.mint_calls = 0

    def verify_erc1155_mint(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_recipient: str,
        expected_token_id: int,
        expected_amount: int,
        expected_chain_id: int,
    ) -> VerifiedReceipt:
        self.mint_calls += 1
        if self.reject_mint:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Receipt interacted with unexpected contract address",
            )
        return VerifiedReceipt(tx_hash=tx_hash, block_number=42, chain_id=31337)

    def verify_dividend_claim(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_distribution_id: int,
        expected_investor: str,
        expected_amount: int,
    ) -> VerifiedReceipt:
        return VerifiedReceipt(tx_hash=tx_hash, block_number=55, chain_id=31337)

    def verify_marketplace_listing_created(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_seller: str,
        expected_token_id: int,
        expected_quantity: int,
        expected_price_per_token: int,
    ) -> VerifiedReceipt:
        return VerifiedReceipt(
            tx_hash=tx_hash,
            block_number=60,
            chain_id=31337,
            extra={"onchain_listing_id": 1},
        )

    def verify_marketplace_fill(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_listing_id: int,
        expected_buyer: str,
        expected_quantity: int,
        expected_total_price: int,
    ) -> VerifiedReceipt:
        return VerifiedReceipt(tx_hash=tx_hash, block_number=65, chain_id=31337)


def _register_and_verify_wallet(client, email: str, password: str = "StrongPass123!"):
    reg = client.post(
        "/auth/register",
        json={"email": email, "password": password, "full_name": "Test Investor"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    user = reg.json()["user"]

    acct = Account.create()
    headers = {"Authorization": f"Bearer {token}"}
    nonce_resp = client.post(
        "/wallet/nonce",
        json={"address": acct.address, "chain_id": 31337},
        headers=headers,
    )
    assert nonce_resp.status_code == 200
    msg = nonce_resp.json()["message"]
    signed = acct.sign_message(encode_defunct(text=msg))

    verify_resp = client.post(
        "/wallet/verify",
        json={
            "address": acct.address,
            "signature": "0x" + signed.signature.hex(),
            "chain_id": 31337,
        },
        headers=headers,
    )
    assert verify_resp.status_code == 200
    return headers, user, acct


def _login(client, email: str, password: str):
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}, resp.json()["user"]


def test_health_and_properties(client):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    props = client.get("/properties")
    assert props.status_code == 200
    data = props.json()
    assert len(data) >= 2
    meridian = next(p for p in data if p["slug"] == "the-meridian")

    floors = client.get(f"/properties/{meridian['id']}/floors")
    assert floors.status_code == 200
    floor_list = floors.json()
    assert len(floor_list) == 14
    floor8 = next(f for f in floor_list if f["floor_number"] == 8)
    assert len(floor8["units"]) == 3


def test_investment_guardrails_and_idempotent_confirm(client):
    investor_headers, investor_user, acct = _register_and_verify_wallet(
        client, "alice@example.com"
    )
    props = client.get("/properties").json()
    meridian = next(p for p in props if p["slug"] == "the-meridian")

    # 1. Unverified KYC user cannot create investment intent (403)
    unverified_resp = client.post(
        "/investments/intents",
        json={
            "property_id": meridian["id"],
            "quantity": 5,
            "wallet_address": acct.address,
        },
        headers=investor_headers,
    )
    assert unverified_resp.status_code == 403

    # Non-admin cannot approve KYC
    forbidden_admin = client.post(
        f"/admin/kyc/{investor_user['id']}/review",
        json={"status": "VERIFIED"},
        headers=investor_headers,
    )
    assert forbidden_admin.status_code == 403

    # Admin approves mock KYC
    admin_headers, _ = _login(client, "admin@estatex.demo", "DemoAdmin123!")
    kyc_ok = client.post(
        f"/admin/kyc/{investor_user['id']}/review",
        json={"status": "VERIFIED", "mock_risk_level": "LOW"},
        headers=admin_headers,
    )
    assert kyc_ok.status_code == 200
    assert kyc_ok.json()["status"] == "VERIFIED"

    # 2. Zero or negative quantity rejected
    bad_qty = client.post(
        "/investments/intents",
        json={
            "property_id": meridian["id"],
            "quantity": 0,
            "wallet_address": acct.address,
        },
        headers=investor_headers,
    )
    assert bad_qty.status_code in (400, 422)

    # 3. Quantity exceeds available supply -> 409 conflict
    too_many = client.post(
        "/investments/intents",
        json={
            "property_id": meridian["id"],
            "quantity": 999999,
            "wallet_address": acct.address,
        },
        headers=investor_headers,
    )
    assert too_many.status_code == 409

    # 4. Valid intent creation with idempotency key
    intent_resp = client.post(
        "/investments/intents",
        json={
            "property_id": meridian["id"],
            "quantity": 10,
            "wallet_address": acct.address,
            "idempotency_key": "idem-alice-1",
        },
        headers=investor_headers,
    )
    assert intent_resp.status_code == 201
    intent = intent_resp.json()
    assert intent["amount_paise"] == 10 * meridian["token_price_paise"]

    # Duplicate create returns same intent
    dup_intent = client.post(
        "/investments/intents",
        json={
            "property_id": meridian["id"],
            "quantity": 10,
            "wallet_address": acct.address,
            "idempotency_key": "idem-alice-1",
        },
        headers=investor_headers,
    )
    assert dup_intent.json()["id"] == intent["id"]

    # 5. Simulate payment
    sim = client.post(
        f"/investments/{intent['id']}/simulate-payment",
        json={},
        headers=investor_headers,
    )
    assert sim.status_code == 200
    assert sim.json()["status"] == "PENDING_CHAIN"
    assert sim.json()["payment_reference"].startswith("DEMO-PAY-")

    # 6. Receipt from wrong contract rejected
    reject_verifier = MockChainVerifier(reject_mint=True)
    client.app.dependency_overrides[get_chain_verifier] = lambda: reject_verifier
    tx_hash = "0x" + "ab" * 32
    bad_confirm = client.post(
        f"/investments/{intent['id']}/confirm",
        json={"tx_hash": tx_hash},
        headers=investor_headers,
    )
    assert bad_confirm.status_code == 400

    # 7. Valid receipt confirms and duplicate confirm is idempotent
    ok_verifier = MockChainVerifier(reject_mint=False)
    client.app.dependency_overrides[get_chain_verifier] = lambda: ok_verifier
    ok_confirm = client.post(
        f"/investments/{intent['id']}/confirm",
        json={"tx_hash": tx_hash},
        headers=investor_headers,
    )
    assert ok_confirm.status_code == 200
    assert ok_confirm.json()["status"] == "CONFIRMED"

    idem_confirm = client.post(
        f"/investments/{intent['id']}/confirm",
        json={"tx_hash": tx_hash},
        headers=investor_headers,
    )
    assert idem_confirm.status_code == 200
    assert ok_verifier.mint_calls == 1

    # Portfolio reflects confirmed holding
    portfolio = client.get("/portfolio", headers=investor_headers).json()
    assert portfolio["total_tokens_held"] == 10
    assert portfolio["total_invested_paise"] == 10 * meridian["token_price_paise"]


def test_dividends_and_marketplace_end_to_end(client):
    ok_verifier = MockChainVerifier(reject_mint=False)
    client.app.dependency_overrides[get_chain_verifier] = lambda: ok_verifier

    seller_headers, seller_user, seller_acct = _register_and_verify_wallet(
        client, "seller@example.com"
    )
    buyer_headers, buyer_user, buyer_acct = _register_and_verify_wallet(
        client, "buyer@example.com"
    )
    admin_headers, _ = _login(client, "admin@estatex.demo", "DemoAdmin123!")

    client.post(
        f"/admin/kyc/{seller_user['id']}/review",
        json={"status": "VERIFIED"},
        headers=admin_headers,
    )
    client.post(
        f"/admin/kyc/{buyer_user['id']}/review",
        json={"status": "VERIFIED"},
        headers=admin_headers,
    )

    meridian = next(
        p for p in client.get("/properties").json() if p["slug"] == "the-meridian"
    )

    # Mint 20 units to seller
    intent = client.post(
        "/investments/intents",
        json={
            "property_id": meridian["id"],
            "quantity": 20,
            "wallet_address": seller_acct.address,
        },
        headers=seller_headers,
    ).json()
    client.post(
        f"/investments/{intent['id']}/simulate-payment",
        json={},
        headers=seller_headers,
    )
    client.post(
        f"/investments/{intent['id']}/confirm",
        json={"tx_hash": "0x" + "11" * 32},
        headers=seller_headers,
    )

    # Admin creates distribution snapshot -> Merkle proof -> investor claims once
    dist_resp = client.post(
        "/admin/distributions",
        json={
            "property_id": meridian["id"],
            "title": "Q4 Demo Rental Payout",
            "snapshot_block": 42,
            "total_amount_paise": 50_000,
        },
        headers=admin_headers,
    )
    assert dist_resp.status_code == 201
    dist_id = dist_resp.json()["id"]

    proof_resp = client.get(f"/distributions/{dist_id}/proof", headers=seller_headers)
    assert proof_resp.status_code == 200
    assert proof_resp.json()["amount_paise"] == 50_000

    claim_ok = client.post(
        f"/distributions/{dist_id}/claims/confirm",
        json={"tx_hash": "0x" + "22" * 32, "wallet_address": seller_acct.address},
        headers=seller_headers,
    )
    assert claim_ok.status_code == 200
    assert claim_ok.json()["claim_status"] == "CLAIMED"

    # Marketplace: cannot list more than balance (20)
    over_list = client.post(
        "/marketplace/listings",
        json={
            "property_id": meridian["id"],
            "quantity": 25,
            "price_per_token_paise": 105_000,
            "wallet_address": seller_acct.address,
        },
        headers=seller_headers,
    )
    assert over_list.status_code == 409

    # Create draft & activate with verified tx
    draft = client.post(
        "/marketplace/listings",
        json={
            "property_id": meridian["id"],
            "quantity": 5,
            "price_per_token_paise": 105_000,
            "wallet_address": seller_acct.address,
        },
        headers=seller_headers,
    ).json()
    assert draft["status"] == "DRAFT"

    active = client.post(
        f"/marketplace/listings/{draft['id']}/activate",
        json={"tx_hash": "0x" + "33" * 32},
        headers=seller_headers,
    )
    assert active.status_code == 200
    assert active.json()["status"] == "ACTIVE"

    # Cannot buy own listing
    self_buy = client.post(
        f"/marketplace/listings/{draft['id']}/buy",
        json={
            "quantity": 2,
            "wallet_address": seller_acct.address,
            "tx_hash": "0x" + "44" * 32,
        },
        headers=seller_headers,
    )
    assert self_buy.status_code == 403

    # Buyer fills 5 units
    buy_ok = client.post(
        f"/marketplace/listings/{draft['id']}/buy",
        json={
            "quantity": 5,
            "wallet_address": buyer_acct.address,
            "tx_hash": "0x" + "55" * 32,
        },
        headers=buyer_headers,
    )
    assert buy_ok.status_code == 200
    assert buy_ok.json()["status"] == "SOLD"

    buyer_portfolio = client.get("/portfolio", headers=buyer_headers).json()
    assert buyer_portfolio["total_tokens_held"] == 5

    cap_table = client.get(
        f"/admin/cap-table/{meridian['id']}", headers=admin_headers
    ).json()
    assert cap_table["total_eligible_balance"] == 20
    assert round(sum(r["ownership_percent"] for r in cap_table["rows"]), 2) == 100.0
