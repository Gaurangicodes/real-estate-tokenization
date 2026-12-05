import uuid

from sqlalchemy import BigInteger, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Property(Base):
    __tablename__ = "properties"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False, default="Mumbai")
    address_label: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    valuation_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    token_id: Mapped[str] = mapped_column(String(78), nullable=False, index=True)
    total_supply: Mapped[int] = mapped_column(BigInteger, nullable=False)
    available_supply: Mapped[int] = mapped_column(BigInteger, nullable=False)
    token_price_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    chain_id: Mapped[int] = mapped_column(Integer, nullable=False, default=31337)
    contract_address: Mapped[str] = mapped_column(String(42), nullable=False, default="")
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE", index=True)

    floors: Mapped[list["Floor"]] = relationship(
        back_populates="property",
        order_by="Floor.display_order",
        cascade="all, delete-orphan",
    )


class Floor(Base):
    __tablename__ = "floors"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    property_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("properties.id", ondelete="CASCADE"), index=True, nullable=False
    )
    floor_number: Mapped[int] = mapped_column(Integer, nullable=False)
    label: Mapped[str] = mapped_column(String(64), nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False)

    property: Mapped["Property"] = relationship(back_populates="floors")
    units: Mapped[list["Unit"]] = relationship(
        back_populates="floor",
        order_by="Unit.unit_code",
        cascade="all, delete-orphan",
    )


class Unit(Base):
    __tablename__ = "units"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    floor_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("floors.id", ondelete="CASCADE"), index=True, nullable=False
    )
    unit_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    area_sqft: Mapped[int] = mapped_column(Integer, nullable=False)
    occupancy: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    valuation_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    token_price_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    total_supply: Mapped[int] = mapped_column(BigInteger, nullable=False)
    available_supply: Mapped[int] = mapped_column(BigInteger, nullable=False)
    illustrative_monthly_rent_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="AVAILABLE", index=True)

    floor: Mapped["Floor"] = relationship(back_populates="units")
