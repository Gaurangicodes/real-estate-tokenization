from datetime import datetime
from pydantic import BaseModel, Field


class InvestmentIntentCreate(BaseModel):
    property_id: str
    unit_id: str | None = None
    quantity: int = Field(gt=0)
    wallet_address: str = Field(pattern="^0x[a-fA-F0-9]{40}$")
    idempotency_key: str | None = Field(default=None, max_length=120)


class InvestmentIntentOut(BaseModel):
    id: str
    property_id: str
    property_name: str
    unit_id: str | None
    wallet_address: str
    token_id: str
    quantity: int
    unit_price_paise: int
    amount_paise: int
    amount_display: str
    ownership_percent: float
    chain_id: int
    contract_address: str
    status: str
    payment_reference: str | None = None
    tx_hash: str | None = None
    created_at: datetime


class SimulatePaymentRequest(BaseModel):
    note: str | None = Field(default="Demo simulated payment", max_length=160)


class ConfirmInvestmentRequest(BaseModel):
    tx_hash: str = Field(pattern="^0x[a-fA-F0-9]{64}$")
    idempotency_key: str | None = Field(default=None, max_length=120)


class PortfolioHoldingOut(BaseModel):
    property_id: str
    property_slug: str
    property_name: str
    token_id: str
    wallet_address: str
    token_balance: int
    total_property_supply: int
    ownership_percent: float
    cost_basis_paise: int
    cost_basis_display: str
    illustrative_value_paise: int
    illustrative_value_display: str
    unrealized_gain_paise: int
    last_synced_block: int


class PortfolioSummaryOut(BaseModel):
    total_invested_paise: int
    total_invested_display: str
    illustrative_current_value_paise: int
    illustrative_current_value_display: str
    unrealized_gain_paise: int
    realized_income_paise: int
    realized_income_display: str
    total_tokens_held: int
    valuation_timestamp: datetime
    valuation_source: str
    holdings: list[PortfolioHoldingOut]


class TransactionOut(BaseModel):
    id: str
    property_id: str | None
    tx_hash: str | None
    tx_type: str
    status: str
    chain_id: int
    amount_paise: int | None
    amount_display: str | None
    token_quantity: int | None
    explorer_url: str | None
    created_at: datetime


class PaginatedTransactionsOut(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int
