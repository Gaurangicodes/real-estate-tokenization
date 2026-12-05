from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.db.session import get_db
from app.models.property import Floor, Property
from app.schemas.property import FloorOut, PropertyOut, UnitOut
from app.services.formatting import format_inr

router = APIRouter(prefix="/properties", tags=["properties"])


def _to_property_out(db: Session, prop: Property) -> PropertyOut:
    settings = get_settings()
    floors_count = db.scalar(
        select(func.count(Floor.id)).where(Floor.property_id == prop.id)
    ) or 0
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
        contract_address=prop.contract_address or settings.PROPERTY_TOKEN_ADDRESS,
        image_url=prop.image_url,
        status=prop.status,
        floors_count=int(floors_count),
    )


def _find_property_or_404(db: Session, property_id: str) -> Property:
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
    return prop


@router.get("", response_model=list[PropertyOut])
def list_properties(
    q: str | None = Query(default=None, max_length=80),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    stmt = select(Property).order_by(Property.token_id.asc())
    if status_filter:
        stmt = stmt.where(Property.status == status_filter)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            Property.name.ilike(pattern)
            | Property.city.ilike(pattern)
            | Property.address_label.ilike(pattern)
        )
    props = db.scalars(stmt).all()
    return [_to_property_out(db, prop) for prop in props]


@router.get("/{property_id}", response_model=PropertyOut)
def get_property(property_id: str, db: Session = Depends(get_db)):
    prop = _find_property_or_404(db, property_id)
    return _to_property_out(db, prop)


@router.get("/{property_id}/floors", response_model=list[FloorOut])
def get_property_floors(property_id: str, db: Session = Depends(get_db)):
    prop = _find_property_or_404(db, property_id)
    floors = db.scalars(
        select(Floor)
        .where(Floor.property_id == prop.id)
        .options(selectinload(Floor.units))
        .order_by(Floor.display_order.asc())
    ).all()

    return [
        FloorOut(
            id=floor.id,
            property_id=floor.property_id,
            floor_number=floor.floor_number,
            label=floor.label,
            display_order=floor.display_order,
            units=[
                UnitOut(
                    id=u.id,
                    floor_id=u.floor_id,
                    floor_number=floor.floor_number,
                    unit_code=u.unit_code,
                    name=u.name,
                    area_sqft=u.area_sqft,
                    occupancy=u.occupancy,
                    valuation_paise=u.valuation_paise,
                    valuation_display=format_inr(u.valuation_paise),
                    token_price_paise=u.token_price_paise,
                    token_price_display=format_inr(u.token_price_paise),
                    total_supply=u.total_supply,
                    available_supply=u.available_supply,
                    illustrative_monthly_rent_paise=u.illustrative_monthly_rent_paise,
                    illustrative_monthly_rent_display=format_inr(
                        u.illustrative_monthly_rent_paise
                    ),
                    status=u.status,
                )
                for u in floor.units
            ],
        )
        for floor in floors
    ]
