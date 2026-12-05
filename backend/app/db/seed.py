from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.property import Floor, Property, Unit
from app.models.user import KycRecord, User


def seed_demo_data(db: Session) -> None:
    """Populate initial educational demo properties, floors, units, and demo users."""
    settings = get_settings()

    # Seed demo admin and demo investor in non-production environments
    if settings.APP_ENV.lower() != "production":
        admin = db.scalar(select(User).where(User.email == "admin@estatex.demo"))
        if not admin:
            admin = User(
                email="admin@estatex.demo",
                full_name="Demo Platform Admin",
                password_hash=hash_password("DemoAdmin123!"),
                role="ADMIN",
            )
            db.add(admin)
            db.flush()
            db.add(
                KycRecord(
                    user_id=admin.id,
                    status="VERIFIED",
                    mock_risk_level="LOW",
                    notes="Seeded demo admin profile",
                )
            )

        investor = db.scalar(select(User).where(User.email == "investor@estatex.demo"))
        if not investor:
            investor = User(
                email="investor@estatex.demo",
                full_name="Aarav Mehta (Demo Investor)",
                password_hash=hash_password("DemoInvestor123!"),
                role="INVESTOR",
            )
            db.add(investor)
            db.flush()
            db.add(
                KycRecord(
                    user_id=investor.id,
                    status="VERIFIED",
                    mock_risk_level="LOW",
                    notes="Pre-verified educational demo account",
                )
            )

    existing_props = db.scalar(select(Property).limit(1))
    if existing_props:
        db.commit()
        return

    meridian = Property(
        slug="the-meridian",
        name="The Meridian",
        city="Mumbai",
        address_label="Bandra Kurla Complex, Mumbai (Fictional)",
        description=(
            "Fictional Grade-A commercial office tower used to demonstrate fractional "
            "ERC-1155 property tokens, simulated payments, and Merkle rental distributions."
        ),
        valuation_paise=250_000_000_000,
        token_id="1",
        total_supply=10_000,
        available_supply=8_500,
        token_price_paise=100_000,
        chain_id=settings.CHAIN_ID,
        contract_address=settings.PROPERTY_TOKEN_ADDRESS,
        status="ACTIVE",
    )
    db.add(meridian)
    db.flush()

    floor_unit_templates = {
        8: [
            ("A-0801", "North Wing · Office 01", 1250, 92, 2_500_000_000, 100_000, 10_000, 8_500, 17_500_000, "AVAILABLE"),
            ("A-0802", "North Wing · Office 02", 980, 85, 1_960_000_000, 100_000, 10_000, 6_200, 14_000_000, "AVAILABLE"),
            ("A-0803", "South Wing · Office 03", 1500, 100, 3_000_000_000, 100_000, 10_000, 0, 21_000_000, "SOLD OUT"),
        ],
        12: [
            ("A-1201", "Skyline Executive Suite", 1800, 95, 3_600_000_000, 100_000, 10_000, 5_400, 24_500_000, "AVAILABLE"),
            ("A-1202", "West Atrium Studio", 1100, 88, 2_200_000_000, 100_000, 10_000, 3_000, 15_200_000, "RESERVED"),
        ],
        4: [
            ("A-0401", "East Podium Workspace", 1400, 90, 2_400_000_000, 100_000, 10_000, 7_100, 16_000_000, "AVAILABLE"),
        ],
    }

    for num in range(1, 15):
        floor = Floor(
            property_id=meridian.id,
            floor_number=num,
            label=f"Floor {num:02d}",
            display_order=num,
        )
        db.add(floor)
        db.flush()

        templates = floor_unit_templates.get(
            num,
            [
                (
                    f"A-{num:02d}01",
                    f"Level {num:02d} · Commercial Suite",
                    1150,
                    90,
                    2_100_000_000,
                    100_000,
                    10_000,
                    4_500,
                    14_500_000,
                    "AVAILABLE" if num % 3 != 0 else "RESERVED",
                )
            ],
        )
        for code, name, area, occ, val, price, tot, avail, rent, st in templates:
            db.add(
                Unit(
                    floor_id=floor.id,
                    unit_code=code,
                    name=name,
                    area_sqft=area,
                    occupancy=occ,
                    valuation_paise=val,
                    token_price_paise=price,
                    total_supply=tot,
                    available_supply=avail,
                    illustrative_monthly_rent_paise=rent,
                    status=st,
                )
            )

    aster = Property(
        slug="aster-business-tower",
        name="Aster Business Tower",
        city="Bengaluru",
        address_label="Outer Ring Road Tech Corridor, Bengaluru (Fictional)",
        description=(
            "Fictional 12-storey commercial technology campus configured as a secondary "
            "ERC-1155 token scheme (Token ID 2) for multi-property portfolio testing."
        ),
        valuation_paise=195_000_000_000,
        token_id="2",
        total_supply=10_000,
        available_supply=9_200,
        token_price_paise=85_000,
        chain_id=settings.CHAIN_ID,
        contract_address=settings.PROPERTY_TOKEN_ADDRESS,
        status="ACTIVE",
    )
    db.add(aster)
    db.flush()

    for num in range(1, 13):
        floor = Floor(
            property_id=aster.id,
            floor_number=num,
            label=f"Floor {num:02d}",
            display_order=num,
        )
        db.add(floor)
        db.flush()
        db.add(
            Unit(
                floor_id=floor.id,
                unit_code=f"B-{num:02d}01",
                name=f"Aster Level {num:02d} · Innovation Floor",
                area_sqft=1600,
                occupancy=94,
                valuation_paise=1_950_000_000,
                token_price_paise=85_000,
                total_supply=10_000,
                available_supply=9_200,
                illustrative_monthly_rent_paise=15_500_000,
                status="AVAILABLE" if num != 5 else "RESERVED",
            )
        )

    db.commit()
