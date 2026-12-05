from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.investment import HoldingsCache
from app.models.marketplace import Listing, Trade
from app.models.property import Property
from app.models.transaction import Transaction
from app.models.user import User, Wallet
from app.schemas.marketplace import (
    ListingActivateRequest,
    ListingBuyRequest,
    ListingCreateRequest,
    ListingOut,
    PaginatedListingsOut,
)
from app.services.audit_service import record_audit
from app.services.chain_verifier import ChainVerifier, get_chain_verifier
from app.services.formatting import format_inr

router = APIRouter(prefix="/marketplace", tags=["marketplace"])


def _to_listing_out(listing: Listing, prop: Property) -> ListingOut:
    total_rem = listing.remaining_quantity * listing.price_per_token_paise
    return ListingOut(
        id=listing.id,
        onchain_listing_id=listing.onchain_listing_id,
        seller_id=listing.seller_id,
        seller_wallet=listing.seller_wallet,
        property_id=prop.id,
        property_name=prop.name,
        token_id=prop.token_id,
        quantity=listing.quantity,
        remaining_quantity=listing.remaining_quantity,
        price_per_token_paise=listing.price_per_token_paise,
        price_per_token_display=format_inr(listing.price_per_token_paise),
        total_remaining_paise=total_rem,
        total_remaining_display=format_inr(total_rem),
        status=listing.status,
        escrow_tx_hash=listing.escrow_tx_hash,
        expires_at=listing.expires_at,
        created_at=listing.created_at,
    )


@router.get("/listings", response_model=PaginatedListingsOut)
def list_marketplace_listings(
    status_filter: str = Query(default="ACTIVE"),
    include_drafts_for_user: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    # Mark expired listings cleanly
    expired_candidates = db.scalars(
        select(Listing).where(
            Listing.status.in_(["ACTIVE", "PARTIAL"]),
            Listing.expires_at.is_not(None),
            Listing.expires_at < now,
        )
    ).all()
    if expired_candidates:
        for item in expired_candidates:
            item.status = "EXPIRED"
        db.commit()

    allowed_statuses = (
        ["ACTIVE", "PARTIAL"]
        if status_filter == "ACTIVE"
        else [status_filter]
    )
    if include_drafts_for_user and "DRAFT" not in allowed_statuses:
        allowed_statuses.append("DRAFT")

    stmt = select(Listing).where(Listing.status.in_(allowed_statuses))
    total = (
        db.scalar(select(func.count(Listing.id)).where(Listing.status.in_(allowed_statuses)))
        or 0
    )
    listings = db.scalars(
        stmt.order_by(Listing.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    props_by_id = {
        p.id: p
        for p in db.scalars(
            select(Property).where(Property.id.in_([l.property_id for l in listings]))
        ).all()
    } if listings else {}

    return PaginatedListingsOut(
        items=[
            _to_listing_out(l, props_by_id[l.property_id])
            for l in listings
            if l.property_id in props_by_id
        ],
        total=int(total),
        page=page,
        page_size=page_size,
    )


@router.post(
    "/listings",
    response_model=ListingOut,
    status_code=status.HTTP_201_CREATED,
)
def create_listing(
    payload: ListingCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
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
            detail="Verified wallet required before creating a listing",
        )

    prop = db.scalar(
        select(Property).where(
            (Property.id == payload.property_id)
            | (Property.slug == payload.property_id)
        )
    )
    if not prop:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )

    holding = db.scalar(
        select(HoldingsCache).where(
            HoldingsCache.user_id == current_user.id,
            HoldingsCache.property_id == prop.id,
        )
    )
    owned_balance = holding.token_balance if holding else 0
    if payload.quantity > owned_balance:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot list {payload.quantity} units; confirmed balance is {owned_balance}",
        )

    listing = Listing(
        seller_id=current_user.id,
        seller_wallet=normalized_wallet,
        property_id=prop.id,
        quantity=payload.quantity,
        remaining_quantity=payload.quantity,
        price_per_token_paise=payload.price_per_token_paise,
        status="DRAFT",
        expires_at=datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days),
    )
    db.add(listing)
    db.flush()
    record_audit(
        db,
        actor_user_id=current_user.id,
        action="LISTING_DRAFT_CREATED",
        entity_type="listing",
        entity_id=listing.id,
        details={
            "property_id": prop.id,
            "quantity": payload.quantity,
            "price_per_token_paise": payload.price_per_token_paise,
        },
    )
    db.commit()
    db.refresh(listing)
    return _to_listing_out(listing, prop)


@router.post("/listings/{listing_id}/activate", response_model=ListingOut)
def activate_listing(
    listing_id: str,
    payload: ListingActivateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    chain_verifier: ChainVerifier = Depends(get_chain_verifier),
):
    settings = get_settings()
    listing = db.scalar(
        select(Listing).where(
            Listing.id == listing_id,
            Listing.seller_id == current_user.id,
        )
    )
    if not listing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Listing not found",
        )
    prop = db.scalar(select(Property).where(Property.id == listing.property_id))
    assert prop is not None

    if listing.status == "ACTIVE":
        return _to_listing_out(listing, prop)
    if listing.status != "DRAFT":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Listing in status {listing.status} cannot be activated",
        )

    verified = chain_verifier.verify_marketplace_listing_created(
        tx_hash=payload.tx_hash,
        contract_address=settings.MARKETPLACE_CONTRACT_ADDRESS,
        expected_seller=listing.seller_wallet,
        expected_token_id=int(prop.token_id),
        expected_quantity=listing.quantity,
        expected_price_per_token=listing.price_per_token_paise,
    )
    onchain_id = (
        verified.extra.get("onchain_listing_id")
        if verified.extra
        else payload.onchain_listing_id
    )
    listing.onchain_listing_id = onchain_id
    listing.escrow_tx_hash = payload.tx_hash.lower()
    listing.status = "ACTIVE"

    db.add(
        Transaction(
            user_id=current_user.id,
            property_id=prop.id,
            tx_hash=payload.tx_hash.lower(),
            tx_type="MARKET_LIST",
            status="CONFIRMED",
            chain_id=verified.chain_id,
            amount_paise=listing.quantity * listing.price_per_token_paise,
            token_quantity=listing.quantity,
        )
    )
    db.commit()
    db.refresh(listing)
    return _to_listing_out(listing, prop)


@router.post("/listings/{listing_id}/buy", response_model=ListingOut)
def buy_listing(
    listing_id: str,
    payload: ListingBuyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    chain_verifier: ChainVerifier = Depends(get_chain_verifier),
):
    settings = get_settings()
    listing = db.scalar(select(Listing).where(Listing.id == listing_id))
    if not listing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Listing not found",
        )
    if listing.seller_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot purchase your own listing in the demo marketplace",
        )
    if listing.status not in ("ACTIVE", "PARTIAL"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Listing is {listing.status} and cannot be purchased",
        )
    if payload.quantity > listing.remaining_quantity:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Requested quantity exceeds remaining units ({listing.remaining_quantity})",
        )

    normalized_buyer_wallet = payload.wallet_address.lower()
    verified_wallet = db.scalar(
        select(Wallet).where(
            Wallet.user_id == current_user.id,
            Wallet.address == normalized_buyer_wallet,
            Wallet.verified_at.is_not(None),
        )
    )
    if not verified_wallet:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verified buyer wallet required",
        )

    prop = db.scalar(select(Property).where(Property.id == listing.property_id))
    assert prop is not None

    expected_total_paise = payload.quantity * listing.price_per_token_paise
    verified = chain_verifier.verify_marketplace_fill(
        tx_hash=payload.tx_hash,
        contract_address=settings.MARKETPLACE_CONTRACT_ADDRESS,
        expected_listing_id=listing.onchain_listing_id or 1,
        expected_buyer=normalized_buyer_wallet,
        expected_quantity=payload.quantity,
        expected_total_price=expected_total_paise,
    )

    listing.remaining_quantity -= payload.quantity
    listing.status = "SOLD" if listing.remaining_quantity == 0 else "PARTIAL"

    seller_holding = db.scalar(
        select(HoldingsCache).where(
            HoldingsCache.user_id == listing.seller_id,
            HoldingsCache.property_id == prop.id,
        )
    )
    if seller_holding and seller_holding.token_balance >= payload.quantity:
        seller_holding.token_balance -= payload.quantity
        seller_holding.last_synced_block = verified.block_number

    buyer_holding = db.scalar(
        select(HoldingsCache).where(
            HoldingsCache.user_id == current_user.id,
            HoldingsCache.property_id == prop.id,
        )
    )
    if buyer_holding:
        buyer_holding.token_balance += payload.quantity
        buyer_holding.cost_basis_paise += expected_total_paise
        buyer_holding.last_synced_block = verified.block_number
    else:
        db.add(
            HoldingsCache(
                user_id=current_user.id,
                property_id=prop.id,
                wallet_address=normalized_buyer_wallet,
                token_balance=payload.quantity,
                cost_basis_paise=expected_total_paise,
                last_synced_block=verified.block_number,
            )
        )

    db.add(
        Trade(
            listing_id=listing.id,
            buyer_id=current_user.id,
            seller_id=listing.seller_id,
            buyer_wallet=normalized_buyer_wallet,
            seller_wallet=listing.seller_wallet,
            quantity=payload.quantity,
            total_amount_paise=expected_total_paise,
            tx_hash=payload.tx_hash.lower(),
        )
    )
    db.add(
        Transaction(
            user_id=current_user.id,
            property_id=prop.id,
            tx_hash=payload.tx_hash.lower(),
            tx_type="MARKET_BUY",
            status="CONFIRMED",
            chain_id=verified.chain_id,
            amount_paise=expected_total_paise,
            token_quantity=payload.quantity,
        )
    )
    db.commit()
    db.refresh(listing)
    return _to_listing_out(listing, prop)


@router.post("/listings/{listing_id}/cancel", response_model=ListingOut)
def cancel_listing(
    listing_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    listing = db.scalar(
        select(Listing).where(
            Listing.id == listing_id,
            Listing.seller_id == current_user.id,
        )
    )
    if not listing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Listing not found",
        )
    if listing.status not in ("DRAFT", "ACTIVE", "PARTIAL"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Listing in status {listing.status} cannot be cancelled",
        )
    prop = db.scalar(select(Property).where(Property.id == listing.property_id))
    assert prop is not None

    listing.status = "CANCELLED"
    listing.remaining_quantity = 0
    record_audit(
        db,
        actor_user_id=current_user.id,
        action="LISTING_CANCELLED",
        entity_type="listing",
        entity_id=listing.id,
    )
    db.commit()
    db.refresh(listing)
    return _to_listing_out(listing, prop)
