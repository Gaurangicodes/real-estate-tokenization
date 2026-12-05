from datetime import datetime, timezone
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.investment import HoldingsCache, InvestmentIntent
from app.models.property import Property, Unit
from app.models.transaction import Transaction
from app.models.user import KycRecord, User, Wallet
from app.services.audit_service import record_audit
from app.services.chain_verifier import ChainVerifier


def calculate_investment_breakdown(
    *,
    quantity: int,
    unit_price_paise: int,
    total_property_supply: int,
) -> tuple[int, int]:
    """
    Compute exact integer paise amount and basis points (10000 = 100%).
    Never trusts browser-supplied prices or ownership percentages.
    """
    amount_paise = quantity * unit_price_paise
    ownership_bps = (quantity * 10_000) // total_property_supply
    return amount_paise, ownership_bps


def create_investment_intent(
    db: Session,
    *,
    user: User,
    property_id: str,
    unit_id: str | None,
    quantity: int,
    wallet_address: str,
    idempotency_key: str | None,
) -> tuple[InvestmentIntent, Property]:
    if quantity <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quantity must be a positive integer",
        )

    if idempotency_key:
        existing = db.scalar(
            select(InvestmentIntent).where(
                InvestmentIntent.idempotency_key == idempotency_key
            )
        )
        if existing:
            prop = db.scalar(select(Property).where(Property.id == existing.property_id))
            assert prop is not None
            return existing, prop

    kyc = db.scalar(select(KycRecord).where(KycRecord.user_id == user.id))
    if not kyc or kyc.status != "VERIFIED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Mock KYC verification is required before creating an investment intent",
        )

    normalized_wallet = wallet_address.lower()
    verified_wallet = db.scalar(
        select(Wallet).where(
            Wallet.user_id == user.id,
            Wallet.address == normalized_wallet,
            Wallet.verified_at.is_not(None),
        )
    )
    if not verified_wallet:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Connected wallet must be verified with a signed challenge first",
        )

    prop = db.scalar(
        select(Property).where(
            (Property.id == property_id) | (Property.slug == property_id)
        )
    )
    if not prop:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )
    if prop.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Property is currently {prop.status} and cannot accept investments",
        )
    if quantity > prop.available_supply:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Requested quantity ({quantity}) exceeds available supply ({prop.available_supply})",
        )

    unit_price_paise = prop.token_price_paise
    resolved_unit_id: str | None = None
    if unit_id:
        unit = db.scalar(
            select(Unit).where((Unit.id == unit_id) | (Unit.unit_code == unit_id))
        )
        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Unit not found",
            )
        if unit.status != "AVAILABLE":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Unit {unit.unit_code} is {unit.status}",
            )
        if quantity > unit.available_supply:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Requested quantity exceeds unit available supply ({unit.available_supply})",
            )
        unit_price_paise = unit.token_price_paise
        resolved_unit_id = unit.id

    amount_paise, ownership_bps = calculate_investment_breakdown(
        quantity=quantity,
        unit_price_paise=unit_price_paise,
        total_property_supply=prop.total_supply,
    )

    intent = InvestmentIntent(
        user_id=user.id,
        property_id=prop.id,
        unit_id=resolved_unit_id,
        wallet_address=normalized_wallet,
        quantity=quantity,
        unit_price_paise=unit_price_paise,
        amount_paise=amount_paise,
        ownership_bps=ownership_bps,
        status="CREATED",
        idempotency_key=idempotency_key,
    )
    db.add(intent)
    db.flush()
    record_audit(
        db,
        actor_user_id=user.id,
        action="INVESTMENT_INTENT_CREATED",
        entity_type="investment_intent",
        entity_id=intent.id,
        details={
            "property_id": prop.id,
            "quantity": quantity,
            "amount_paise": amount_paise,
            "wallet_address": normalized_wallet,
        },
    )
    db.commit()
    db.refresh(intent)
    return intent, prop


def simulate_intent_payment(
    db: Session, *, user: User, intent_id: str
) -> tuple[InvestmentIntent, Property]:
    intent = db.scalar(
        select(InvestmentIntent).where(
            InvestmentIntent.id == intent_id,
            InvestmentIntent.user_id == user.id,
        )
    )
    if not intent:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investment intent not found",
        )
    prop = db.scalar(select(Property).where(Property.id == intent.property_id))
    assert prop is not None

    if intent.status in ("PAYMENT_SIMULATED", "PENDING_CHAIN", "CONFIRMED"):
        return intent, prop

    if intent.status in ("FAILED", "EXPIRED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot simulate payment for {intent.status} intent",
        )

    intent.payment_reference = f"DEMO-PAY-{uuid.uuid4().hex[:10].upper()}"
    intent.payment_simulated_at = datetime.now(timezone.utc)
    intent.status = "PENDING_CHAIN"
    record_audit(
        db,
        actor_user_id=user.id,
        action="PAYMENT_SIMULATED",
        entity_type="investment_intent",
        entity_id=intent.id,
        details={"payment_reference": intent.payment_reference},
    )
    db.commit()
    db.refresh(intent)
    return intent, prop


def confirm_investment_transaction(
    db: Session,
    *,
    user: User,
    intent_id: str,
    tx_hash: str,
    chain_verifier: ChainVerifier,
) -> tuple[InvestmentIntent, Property]:
    settings = get_settings()
    stmt = select(InvestmentIntent).where(InvestmentIntent.id == intent_id)
    if user.role != "ADMIN":
        stmt = stmt.where(InvestmentIntent.user_id == user.id)
    intent = db.scalar(stmt)
    if not intent:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investment intent not found",
        )
    owner_user_id = intent.user_id
    prop = db.scalar(select(Property).where(Property.id == intent.property_id))
    assert prop is not None

    # Idempotent return when confirming the same intent again
    if intent.status == "CONFIRMED":
        if intent.tx_hash and intent.tx_hash.lower() == tx_hash.lower():
            return intent, prop
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Investment intent has already been confirmed",
        )

    if intent.status not in ("PENDING_CHAIN", "PAYMENT_SIMULATED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Complete simulated payment step before confirming on-chain mint",
        )

    existing_tx = db.scalar(
        select(Transaction).where(Transaction.tx_hash == tx_hash.lower())
    )
    if existing_tx:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Transaction hash has already been used",
        )

    contract_address = prop.contract_address or settings.PROPERTY_TOKEN_ADDRESS
    verified = chain_verifier.verify_erc1155_mint(
        tx_hash=tx_hash,
        contract_address=contract_address,
        expected_recipient=intent.wallet_address,
        expected_token_id=int(prop.token_id),
        expected_amount=intent.quantity,
        expected_chain_id=prop.chain_id,
    )

    if intent.quantity > prop.available_supply:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Insufficient property supply remaining",
        )

    prop.available_supply -= intent.quantity
    if prop.available_supply == 0:
        prop.status = "SOLD_OUT"

    if intent.unit_id:
        unit = db.scalar(select(Unit).where(Unit.id == intent.unit_id))
        if unit and unit.available_supply >= intent.quantity:
            unit.available_supply -= intent.quantity
            if unit.available_supply == 0:
                unit.status = "SOLD OUT"

    holding = db.scalar(
        select(HoldingsCache).where(
            HoldingsCache.user_id == owner_user_id,
            HoldingsCache.property_id == prop.id,
        )
    )
    if holding:
        holding.token_balance += intent.quantity
        holding.cost_basis_paise += intent.amount_paise
        holding.wallet_address = intent.wallet_address
        holding.last_synced_block = verified.block_number
    else:
        holding = HoldingsCache(
            user_id=owner_user_id,
            property_id=prop.id,
            wallet_address=intent.wallet_address,
            token_balance=intent.quantity,
            cost_basis_paise=intent.amount_paise,
            last_synced_block=verified.block_number,
        )
        db.add(holding)

    intent.tx_hash = tx_hash.lower()
    intent.status = "CONFIRMED"

    explorer_url = (
        f"{settings.BLOCK_EXPLORER_BASE_URL.rstrip('/')}/tx/{tx_hash}"
        if settings.BLOCK_EXPLORER_BASE_URL
        else None
    )
    tx_record = Transaction(
        user_id=owner_user_id,
        property_id=prop.id,
        tx_hash=tx_hash.lower(),
        tx_type="MINT",
        status="CONFIRMED",
        chain_id=verified.chain_id,
        amount_paise=intent.amount_paise,
        token_quantity=intent.quantity,
        explorer_url=explorer_url,
    )
    db.add(tx_record)
    record_audit(
        db,
        actor_user_id=user.id,
        action="INVESTMENT_CONFIRMED",
        entity_type="investment_intent",
        entity_id=intent.id,
        details={
            "tx_hash": tx_hash.lower(),
            "block_number": verified.block_number,
            "quantity": intent.quantity,
        },
    )
    db.commit()
    db.refresh(intent)
    return intent, prop
