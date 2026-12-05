from datetime import datetime, timezone
import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.distribution import Claim, Distribution
from app.models.investment import HoldingsCache
from app.models.property import Property
from app.models.transaction import Transaction
from app.models.user import User, Wallet
from app.schemas.distribution import (
    ClaimConfirmRequest,
    DistributionOut,
    DistributionProofOut,
)
from app.schemas.investment import (
    PaginatedTransactionsOut,
    PortfolioHoldingOut,
    PortfolioSummaryOut,
    TransactionOut,
)
from app.services.audit_service import record_audit
from app.services.chain_verifier import ChainVerifier, get_chain_verifier
from app.services.formatting import format_inr

router = APIRouter(tags=["portfolio-income"])


@router.get("/portfolio", response_model=PortfolioSummaryOut)
def get_portfolio(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    holdings = db.scalars(
        select(HoldingsCache).where(
            HoldingsCache.user_id == current_user.id,
            HoldingsCache.token_balance > 0,
        )
    ).all()

    props_by_id = {
        p.id: p
        for p in db.scalars(
            select(Property).where(Property.id.in_([h.property_id for h in holdings]))
        ).all()
    } if holdings else {}

    realized_income_paise = (
        db.scalar(
            select(func.coalesce(func.sum(Claim.amount_paise), 0)).where(
                Claim.user_id == current_user.id,
                Claim.status == "CLAIMED",
            )
        )
        or 0
    )

    holding_rows: list[PortfolioHoldingOut] = []
    total_invested = 0
    total_illustrative = 0
    total_tokens = 0

    for h in holdings:
        prop = props_by_id.get(h.property_id)
        if not prop:
            continue
        illustrative_val = h.token_balance * prop.token_price_paise
        ownership_pct = (
            round((h.token_balance / prop.total_supply) * 100, 4)
            if prop.total_supply > 0
            else 0.0
        )
        total_invested += h.cost_basis_paise
        total_illustrative += illustrative_val
        total_tokens += h.token_balance

        holding_rows.append(
            PortfolioHoldingOut(
                property_id=prop.id,
                property_slug=prop.slug,
                property_name=prop.name,
                token_id=prop.token_id,
                wallet_address=h.wallet_address,
                token_balance=h.token_balance,
                total_property_supply=prop.total_supply,
                ownership_percent=ownership_pct,
                cost_basis_paise=h.cost_basis_paise,
                cost_basis_display=format_inr(h.cost_basis_paise),
                illustrative_value_paise=illustrative_val,
                illustrative_value_display=format_inr(illustrative_val),
                unrealized_gain_paise=illustrative_val - h.cost_basis_paise,
                last_synced_block=h.last_synced_block,
            )
        )

    return PortfolioSummaryOut(
        total_invested_paise=total_invested,
        total_invested_display=format_inr(total_invested),
        illustrative_current_value_paise=total_illustrative,
        illustrative_current_value_display=format_inr(total_illustrative),
        unrealized_gain_paise=total_illustrative - total_invested,
        realized_income_paise=int(realized_income_paise),
        realized_income_display=format_inr(int(realized_income_paise)),
        total_tokens_held=total_tokens,
        valuation_timestamp=datetime.now(timezone.utc),
        valuation_source="Fictional Demo Reference Token Price (On-chain Indexed Holdings)",
        holdings=holding_rows,
    )


@router.get("/transactions", response_model=PaginatedTransactionsOut)
def list_transactions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    total = (
        db.scalar(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == current_user.id
            )
        )
        or 0
    )
    items = db.scalars(
        select(Transaction)
        .where(Transaction.user_id == current_user.id)
        .order_by(Transaction.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return PaginatedTransactionsOut(
        items=[
            TransactionOut(
                id=t.id,
                property_id=t.property_id,
                tx_hash=t.tx_hash,
                tx_type=t.tx_type,
                status=t.status,
                chain_id=t.chain_id,
                amount_paise=t.amount_paise,
                amount_display=(
                    format_inr(t.amount_paise) if t.amount_paise is not None else None
                ),
                token_quantity=t.token_quantity,
                explorer_url=t.explorer_url,
                created_at=t.created_at,
            )
            for t in items
        ],
        total=int(total),
        page=page,
        page_size=page_size,
    )


@router.get("/distributions", response_model=list[DistributionOut])
def list_distributions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dists = db.scalars(
        select(Distribution).order_by(Distribution.created_at.desc())
    ).all()
    if not dists:
        return []

    props_by_id = {
        p.id: p
        for p in db.scalars(
            select(Property).where(Property.id.in_([d.property_id for d in dists]))
        ).all()
    }
    claims_by_dist = {
        c.distribution_id: c
        for c in db.scalars(
            select(Claim).where(
                Claim.user_id == current_user.id,
                Claim.distribution_id.in_([d.id for d in dists]),
            )
        ).all()
    }

    result: list[DistributionOut] = []
    for d in dists:
        prop = props_by_id.get(d.property_id)
        claim = claims_by_dist.get(d.id)
        result.append(
            DistributionOut(
                id=d.id,
                onchain_distribution_id=d.onchain_distribution_id,
                property_id=d.property_id,
                property_name=prop.name if prop else "Property",
                title=d.title,
                snapshot_block=d.snapshot_block,
                total_amount_paise=d.total_amount_paise,
                total_amount_display=format_inr(d.total_amount_paise),
                merkle_root=d.merkle_root,
                status=d.status,
                eligible_amount_paise=claim.amount_paise if claim else None,
                claim_status=claim.status if claim else None,
                claim_tx_hash=claim.tx_hash if claim else None,
                created_at=d.created_at,
            )
        )
    return result


@router.get("/distributions/{distribution_id}/proof", response_model=DistributionProofOut)
def get_distribution_proof(
    distribution_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    dist = db.scalar(select(Distribution).where(Distribution.id == distribution_id))
    if not dist:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Distribution not found",
        )

    claim = db.scalar(
        select(Claim).where(
            Claim.distribution_id == dist.id,
            Claim.user_id == current_user.id,
        )
    )
    if not claim:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No eligible allocation found for your account in this distribution",
        )

    return DistributionProofOut(
        distribution_id=dist.id,
        onchain_distribution_id=dist.onchain_distribution_id,
        wallet_address=claim.wallet_address,
        eligible_units=claim.eligible_units,
        amount_paise=claim.amount_paise,
        amount_display=format_inr(claim.amount_paise),
        merkle_root=dist.merkle_root,
        proof=json.loads(claim.proof_json),
        contract_address=settings.DIVIDEND_CONTRACT_ADDRESS,
        claim_status=claim.status,
    )


@router.post("/distributions/{distribution_id}/claims/confirm", response_model=DistributionOut)
def confirm_distribution_claim(
    distribution_id: str,
    payload: ClaimConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    chain_verifier: ChainVerifier = Depends(get_chain_verifier),
):
    settings = get_settings()
    dist = db.scalar(select(Distribution).where(Distribution.id == distribution_id))
    if not dist:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Distribution not found",
        )

    normalized_wallet = payload.wallet_address.lower()
    verified_wallet = db.scalar(
        select(Wallet).where(
            Wallet.user_id == current_user.id,
            Wallet.address == normalized_wallet,
            Wallet.verified_at.is_not(None),
        )
    )
    if not verified_wallet:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Wallet must be verified before confirming claim",
        )

    claim = db.scalar(
        select(Claim).where(
            Claim.distribution_id == dist.id,
            Claim.user_id == current_user.id,
            Claim.wallet_address == normalized_wallet,
        )
    )
    if not claim:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Eligible claim record not found",
        )

    prop = db.scalar(select(Property).where(Property.id == dist.property_id))
    if claim.status == "CLAIMED":
        if claim.tx_hash and claim.tx_hash.lower() == payload.tx_hash.lower():
            return DistributionOut(
                id=dist.id,
                onchain_distribution_id=dist.onchain_distribution_id,
                property_id=dist.property_id,
                property_name=prop.name if prop else "Property",
                title=dist.title,
                snapshot_block=dist.snapshot_block,
                total_amount_paise=dist.total_amount_paise,
                total_amount_display=format_inr(dist.total_amount_paise),
                merkle_root=dist.merkle_root,
                status=dist.status,
                eligible_amount_paise=claim.amount_paise,
                claim_status=claim.status,
                claim_tx_hash=claim.tx_hash,
                created_at=dist.created_at,
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Dividend allocation has already been claimed",
        )

    verified = chain_verifier.verify_dividend_claim(
        tx_hash=payload.tx_hash,
        contract_address=settings.DIVIDEND_CONTRACT_ADDRESS,
        expected_distribution_id=dist.onchain_distribution_id,
        expected_investor=normalized_wallet,
        expected_amount=claim.amount_paise,
    )

    claim.status = "CLAIMED"
    claim.tx_hash = payload.tx_hash.lower()
    claim.claimed_at = datetime.now(timezone.utc)

    explorer_url = (
        f"{settings.BLOCK_EXPLORER_BASE_URL.rstrip('/')}/tx/{payload.tx_hash}"
        if settings.BLOCK_EXPLORER_BASE_URL
        else None
    )
    db.add(
        Transaction(
            user_id=current_user.id,
            property_id=dist.property_id,
            tx_hash=payload.tx_hash.lower(),
            tx_type="DIVIDEND_CLAIM",
            status="CONFIRMED",
            chain_id=verified.chain_id,
            amount_paise=claim.amount_paise,
            token_quantity=claim.eligible_units,
            explorer_url=explorer_url,
        )
    )
    record_audit(
        db,
        actor_user_id=current_user.id,
        action="DIVIDEND_CLAIMED",
        entity_type="claim",
        entity_id=claim.id,
        details={"tx_hash": payload.tx_hash.lower(), "amount_paise": claim.amount_paise},
    )
    db.commit()
    db.refresh(claim)

    return DistributionOut(
        id=dist.id,
        onchain_distribution_id=dist.onchain_distribution_id,
        property_id=dist.property_id,
        property_name=prop.name if prop else "Property",
        title=dist.title,
        snapshot_block=dist.snapshot_block,
        total_amount_paise=dist.total_amount_paise,
        total_amount_display=format_inr(dist.total_amount_paise),
        merkle_root=dist.merkle_root,
        status=dist.status,
        eligible_amount_paise=claim.amount_paise,
        claim_status=claim.status,
        claim_tx_hash=claim.tx_hash,
        created_at=dist.created_at,
    )
