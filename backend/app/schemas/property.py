from pydantic import BaseModel, Field


class UnitOut(BaseModel):
    id: str
    floor_id: str
    floor_number: int
    unit_code: str
    name: str
    area_sqft: int
    occupancy: int
    valuation_paise: int
    valuation_display: str
    token_price_paise: int
    token_price_display: str
    total_supply: int
    available_supply: int
    illustrative_monthly_rent_paise: int
    illustrative_monthly_rent_display: str
    status: str


class FloorOut(BaseModel):
    id: str
    property_id: str
    floor_number: int
    label: str
    display_order: int
    units: list[UnitOut] = []


class PropertyOut(BaseModel):
    id: str
    slug: str
    name: str
    city: str
    address_label: str
    description: str
    valuation_paise: int
    valuation_display: str
    token_id: str
    total_supply: int
    available_supply: int
    token_price_paise: int
    token_price_display: str
    chain_id: int
    contract_address: str
    image_url: str | None
    status: str
    floors_count: int = 14


class PropertyCreateRequest(BaseModel):
    slug: str = Field(min_length=2, max_length=80, pattern="^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=160)
    city: str = Field(min_length=2, max_length=80, default="Mumbai")
    address_label: str = Field(min_length=3, max_length=240)
    description: str = Field(default="", max_length=2000)
    valuation_paise: int = Field(gt=0)
    token_id: str = Field(min_length=1, max_length=78)
    total_supply: int = Field(gt=0)
    token_price_paise: int = Field(gt=0)
    floors_count: int = Field(default=14, ge=1, le=50)
    image_url: str | None = None
