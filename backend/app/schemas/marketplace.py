from datetime import datetime
from pydantic import BaseModel, Field


class ListingCreateRequest(BaseModel):
    property_id: str
    quantity: int = Field(gt=0)
    price_per_token_paise: int = Field(gt=0)
    wallet_address: str = Field(pattern="^0x[a-fA-F0-9]{40}$")
    expires_in_days: int = Field(default=14, ge=1, le=90)


class ListingActivateRequest(BaseModel):
    tx_hash: str = Field(pattern="^0x[a-fA-F0-9]{64}$")
    onchain_listing_id: int | None = Field(default=None, ge=1)


class ListingBuyRequest(BaseModel):
    quantity: int = Field(gt=0)
    wallet_address: str = Field(pattern="^0x[a-fA-F0-9]{40}$")
    tx_hash: str = Field(pattern="^0x[a-fA-F0-9]{64}$")


class ListingOut(BaseModel):
    id: str
    onchain_listing_id: int | None
    seller_id: str
    seller_wallet: str
    property_id: str
    property_name: str
    token_id: str
    quantity: int
    remaining_quantity: int
    price_per_token_paise: int
    price_per_token_display: str
    total_remaining_paise: int
    total_remaining_display: str
    status: str
    escrow_tx_hash: str | None
    expires_at: datetime | None
    created_at: datetime


class PaginatedListingsOut(BaseModel):
    items: list[ListingOut]
    total: int
    page: int
    page_size: int
