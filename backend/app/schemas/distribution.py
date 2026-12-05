from datetime import datetime
from pydantic import BaseModel, Field


class DistributionCreateRequest(BaseModel):
    property_id: str
    title: str = Field(min_length=3, max_length=160)
    snapshot_block: int = Field(ge=0)
    total_amount_paise: int = Field(gt=0)


class DistributionOut(BaseModel):
    id: str
    onchain_distribution_id: int
    property_id: str
    property_name: str
    title: str
    snapshot_block: int
    total_amount_paise: int
    total_amount_display: str
    merkle_root: str
    status: str
    eligible_amount_paise: int | None = None
    claim_status: str | None = None
    claim_tx_hash: str | None = None
    created_at: datetime


class DistributionProofOut(BaseModel):
    distribution_id: str
    onchain_distribution_id: int
    wallet_address: str
    eligible_units: int
    amount_paise: int
    amount_display: str
    merkle_root: str
    proof: list[str]
    contract_address: str
    claim_status: str


class ClaimConfirmRequest(BaseModel):
    tx_hash: str = Field(pattern="^0x[a-fA-F0-9]{64}$")
    wallet_address: str = Field(pattern="^0x[a-fA-F0-9]{40}$")


class CapTableRowOut(BaseModel):
    user_id: str
    email: str
    wallet_address: str
    token_balance: int
    ownership_percent: float


class CapTableOut(BaseModel):
    property_id: str
    property_name: str
    token_id: str
    total_supply: int
    total_eligible_balance: int
    treasury_unminted_supply: int
    denominator_definition: str
    rows: list[CapTableRowOut]
    analytics: dict[str, int | float | str]
