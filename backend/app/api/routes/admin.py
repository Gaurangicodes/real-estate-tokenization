import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.config import get_settings
from app.db.session import get_db
from app.models.distribution import Claim, Distribution
from app.models.investment import HoldingsCache, InvestmentIntent
from app.models.marketplace import Listing, Trade
from app.models.property import Floor, Property, Unit
from app.models.user import KycRecord, User
from app.schemas.auth import KycRecordOut, KycReviewRequest
from app.schemas.distribution import (
    CapTableOut,
    CapTableRowOut,
    DistributionCreateRequest,
    DistributionOut,
)
from app.schemas.investment import InvestmentIntentOut
from app.schemas.property import PropertyCreateRequest, PropertyOut
from app.services.audit_service import record_audit
from app.services.dividend_service import (
    allocate_pro_rata_floor,
    build_merkle_tree,
    hash_dividend_leaf,
)
from app.services.formatting import format_inr

router = APIRouter(prefix="/admin", tags=["admin"])


@router.post(
    "/properties",
    response_model=PropertyOut,
    status_code=status.HTTP_201_CREATED,
)
def create_property(
    payload: PropertyCreateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    existing = db.scalar(select(Property).where(Property.slug == payload.slug))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A property with this slug already exists",
        )

    prop = Property(
        slug=payload.slug,
        name=payload.name,
        city=payload.city,
        address_label=payload.address_label,
        description=payload.description,
        valuation_paise=payload.valuation_paise,
        token_id=payload.token_id,
        total_supply=payload.total_supply,
        available_supply=payload.total_supply,
        token_price_paise=payload.token_price_paise,
        chain_id=settings.CHAIN_ID,
        contract_address=settings.PROPERTY_TOKEN_ADDRESS,
        image_url=payload.image_url,
        status="ACTIVE",
    )
    db.add(prop)
    db.flush()

    for num in range(1, payload.floors_count + 1):
        floor = Floor(
            property_id=prop.id,
            floor_number=num,
            label=f"Floor {num:02d}",
            display_order=num,
        )
        db.add(floor)
        db.flush()
        db.add(
            Unit(
                floor_id=floor.id,
                unit_code=f"{payload.slug[:3].upper()}-{num:02d}01",
                name=f"Level {num:02d} · Suite 01",
                area_sqft=1200,
                occupancy=90,
                valuation_paise=max(1, payload.valuation_paise // payload.floors_count),
                token_price_paise=payload.token_price_paise,
                total_supply=payload.total_supply,
                available_supply=payload.total_supply,
                illustrative_monthly_rent_paise=15_000_000,
                status="AVAILABLE",
            )
        )

    record_audit(
        db,
        actor_user_id=admin_user.id,
        action="ADMIN_PROPERTY_CREATED",
        entity_type="property",
        entity_id=prop.id,
        details={"slug": prop.slug, "token_id": prop.token_id},
    )
    db.commit()
    db.refresh(prop)

    return PropertyOut(
        id=prop.id,
        slug=prop.slug,
        name=prop.name,
        city=prop.city,
        address_label=prop.address_label,
        description=prop.description,
        valuation_paise=prop.valuation_paise,
        valuation_display=format_inr(prop.valuation_paise),
        token_id=prop.token_id,
        total_supply=prop.total_supply,
        available_supply=prop.available_supply,
        token_price_paise=prop.token_price_paise,
        token_price_display=format_inr(prop.token_price_paise),
        chain_id=prop.chain_id,
        contract_address=prop.contract_address,
        image_url=prop.image_url,
        status=prop.status,
        floors_count=payload.floors_count,
    )


@router.get("/kyc", response_model=list[KycRecordOut])
def list_kyc_records(
    _admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(KycRecord, User).join(User, KycRecord.user_id == User.id)
    ).all()
    return [
        KycRecordOut(
            id=kyc.id,
            user_id=user.id,
            user_email=user.email,
            user_name=user.full_name,
            status=kyc.status,
            mock_risk_level=kyc.mock_risk_level,
            notes=kyc.notes,
            updated_at=kyc.updated_at,
        )
        for kyc, user in rows
    ]


@router.post("/kyc/{record_or_user_id}/review", response_model=KycRecordOut)
def review_mock_kyc(
    record_or_user_id: str,
    payload: KycReviewRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    kyc = db.scalar(
        select(KycRecord).where(
            (KycRecord.id == record_or_user_id)
            | (KycRecord.user_id == record_or_user_id)
        )
    )
    if not kyc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KYC record not found",
        )
    user = db.scalar(select(User).where(User.id == kyc.user_id))
    assert user is not None

    kyc.status = payload.status
    if payload.mock_risk_level:
        kyc.mock_risk_level = payload.mock_risk_level
    if payload.notes is not None:
        kyc.notes = payload.notes
    kyc.reviewed_by = admin_user.id

    record_audit(
        db,
        actor_user_id=admin_user.id,
        action="ADMIN_KYC_REVIEWED",
        entity_type="kyc_record",
        entity_id=kyc.id,
        details={"target_user_id": user.id, "status": payload.status},
    )
    db.commit()
    db.refresh(kyc)

    return KycRecordOut(
        id=kyc.id,
        user_id=user.id,
        user_email=user.email,
        user_name=user.full_name,
        status=kyc.status,
        mock_risk_level=kyc.mock_risk_level,
        notes=kyc.notes,
        updated_at=kyc.updated_at,
    )


@router.post(
    "/distributions",
    response_model=DistributionOut,
    status_code=status.HTTP_201_CREATED,
)
def prepare_distribution(
    payload: DistributionCreateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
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

    holdings = db.scalars(
        select(HoldingsCache).where(
            HoldingsCache.property_id == prop.id,
            HoldingsCache.token_balance > 0,
        )
    ).all()
    if not holdings:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No confirmed investor holdings exist for this property snapshot",
        )

    balances = [(h.user_id, h.wallet_address, h.token_balance) for h in holdings]
    try:
        allocations, remainder = allocate_pro_rata_floor(
            balances, payload.total_amount_paise
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    if not allocations:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Distribution amount is too small to allocate non-zero paise",
        )

    max_existing_id = (
        db.scalar(select(func.coalesce(func.max(Distribution.onchain_distribution_id), 0)))
        or 0
    )
    onchain_dist_id = int(max_existing_id) + 1

    leaves = [
        hash_dividend_leaf(onchain_dist_id, wallet_addr, amount)
        for _, wallet_addr, _, amount in allocations
    ]
    merkle_root, proofs = build_merkle_tree(leaves)

    dist = Distribution(
        onchain_distribution_id=onchain_dist_id,
        property_id=prop.id,
        title=payload.title,
        snapshot_block=payload.snapshot_block,
        total_amount_paise=payload.total_amount_paise,
        merkle_root=merkle_root,
        status="PUBLISHED",
        created_by=admin_user.id,
    )
    db.add(dist)
    db.flush()

    for idx, (uid, wallet_addr, eligible_units, amount) in enumerate(allocations):
        db.add(
            Claim(
                distribution_id=dist.id,
                user_id=uid,
                wallet_address=wallet_addr.lower(),
                eligible_units=eligible_units,
                amount_paise=amount,
                proof_json=json.dumps(proofs[idx]),
                status="ELIGIBLE",
            )
        )

    record_audit(
        db,
        actor_user_id=admin_user.id,
        action="ADMIN_DISTRIBUTION_CREATED",
        entity_type="distribution",
        entity_id=dist.id,
        details={
            "onchain_distribution_id": onchain_dist_id,
            "total_amount_paise": payload.total_amount_paise,
            "rounding_remainder_paise": remainder,
            "recipient_count": len(allocations),
        },
    )
    db.commit()
    db.refresh(dist)

    return DistributionOut(
        id=dist.id,
        onchain_distribution_id=dist.onchain_distribution_id,
        property_id=dist.property_id,
        property_name=prop.name,
        title=dist.title,
        snapshot_block=dist.snapshot_block,
        total_amount_paise=dist.total_amount_paise,
        total_amount_display=format_inr(dist.total_amount_paise),
        merkle_root=dist.merkle_root,
        status=dist.status,
        created_at=dist.created_at,
    )


@router.get("/cap-table/{property_id}", response_model=CapTableOut)
def get_cap_table(
    property_id: str,
    _admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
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

    rows_data = db.execute(
        select(HoldingsCache, User)
        .join(User, HoldingsCache.user_id == User.id)
        .where(
            HoldingsCache.property_id == prop.id,
            HoldingsCache.token_balance > 0,
        )
        .order_by(HoldingsCache.token_balance.desc())
    ).all()

    total_eligible = sum(h.token_balance for h, _ in rows_data)
    cap_rows = [
        CapTableRowOut(
            user_id=user.id,
            email=user.email,
            wallet_address=h.wallet_address,
            token_balance=h.token_balance,
            ownership_percent=(
                round((h.token_balance / total_eligible) * 100, 4)
                if total_eligible > 0
                else 0.0
            ),
        )
        for h, user in rows_data
    ]

    # Analytics metrics from Section 18.3
    units = db.scalars(
        select(Unit)
        .join(Floor, Unit.floor_id == Floor.id)
        .where(Floor.property_id == prop.id)
    ).all()
    total_area = sum(u.area_sqft for u in units)
    occupied_area = sum((u.area_sqft * u.occupancy) / 100 for u in units)
    demo_gross_rent = sum(u.illustrative_monthly_rent_paise for u in units)

    dist_paid = (
        db.scalar(
            select(func.coalesce(func.sum(Claim.amount_paise), 0))
            .join(Distribution, Claim.distribution_id == Distribution.id)
            .where(
                Distribution.property_id == prop.id,
                Claim.status == "CLAIMED",
            )
        )
        or 0
    )
    market_volume = (
        db.scalar(
            select(func.coalesce(func.sum(Trade.total_amount_paise), 0))
            .join(Listing, Trade.listing_id == Listing.id)
            .where(Listing.property_id == prop.id)
        )
        or 0
    )
    active_listings = (
        db.scalar(
            select(func.count(Listing.id)).where(
                Listing.property_id == prop.id,
                Listing.status.in_(["ACTIVE", "PARTIAL"]),
            )
        )
        or 0
    )

    minted_units = prop.total_supply - prop.available_supply
    return CapTableOut(
        property_id=prop.id,
        property_name=prop.name,
        token_id=prop.token_id,
        total_supply=prop.total_supply,
        total_eligible_balance=total_eligible,
        treasury_unminted_supply=prop.available_supply,
        denominator_definition=(
            "Total eligible issued investor balances (excludes unminted treasury supply)"
        ),
        rows=cap_rows,
        analytics={
            "token_supply_used_pct": (
                round((minted_units / prop.total_supply) * 100, 2)
                if prop.total_supply > 0
                else 0.0
            ),
            "available_supply": prop.available_supply,
            "occupancy_pct": (
                round((occupied_area / total_area) * 100, 2) if total_area > 0 else 0.0
            ),
            "demo_gross_rent_paise": int(demo_gross_rent),
            "distribution_paid_paise": int(dist_paid),
            "marketplace_volume_paise": int(market_volume),
            "active_listings": int(active_listings),
        },
    )


@router.get("/intents", response_model=list[InvestmentIntentOut])
def list_all_intents(
    _admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    intents = db.scalars(
        select(InvestmentIntent).order_by(InvestmentIntent.created_at.desc()).limit(50)
    ).all()
    props_by_id = {
        p.id: p
        for p in db.scalars(
            select(Property).where(Property.id.in_([i.property_id for i in intents]))
        ).all()
    } if intents else {}
    return [
        InvestmentIntentOut(
            id=intent.id,
            property_id=props_by_id[intent.property_id].id,
            property_name=props_by_id[intent.property_id].name,
            unit_id=intent.unit_id,
            wallet_address=intent.wallet_address,
            token_id=props_by_id[intent.property_id].token_id,
            quantity=intent.quantity,
            unit_price_paise=intent.unit_price_paise,
            amount_paise=intent.amount_paise,
            amount_display=format_inr(intent.amount_paise),
            ownership_percent=round(intent.ownership_bps / 100, 4),
            chain_id=props_by_id[intent.property_id].chain_id,
            contract_address=(
                props_by_id[intent.property_id].contract_address
                or settings.PROPERTY_TOKEN_ADDRESS
            ),
            status=intent.status,
            payment_reference=intent.payment_reference,
            tx_hash=intent.tx_hash,
            created_at=intent.created_at,
        )
        for intent in intents
        if intent.property_id in props_by_id
    ]
