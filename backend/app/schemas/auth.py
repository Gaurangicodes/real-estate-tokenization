from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120, default="Demo Investor")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class WalletSummary(BaseModel):
    id: str
    address: str
    checksum_address: str
    chain_id: int
    verified_at: datetime | None

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    kyc_status: str
    wallets: list[WalletSummary] = []


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class KycSubmitRequest(BaseModel):
    mock_risk_level: str = Field(default="LOW", pattern="^(LOW|MEDIUM)$")
    notes: str | None = Field(default=None, max_length=300)


class KycReviewRequest(BaseModel):
    status: str = Field(pattern="^(VERIFIED|REJECTED|PENDING)$")
    mock_risk_level: str | None = Field(default=None, pattern="^(LOW|MEDIUM|HIGH)$")
    notes: str | None = Field(default=None, max_length=300)


class KycRecordOut(BaseModel):
    id: str
    user_id: str
    user_email: str
    user_name: str
    status: str
    mock_risk_level: str
    notes: str | None
    updated_at: datetime


class WalletNonceRequest(BaseModel):
    address: str = Field(pattern="^0x[a-fA-F0-9]{40}$")
    chain_id: int = Field(default=31337, ge=1)


class WalletNonceResponse(BaseModel):
    address: str
    checksum_address: str
    nonce: str
    message: str
    expires_at: datetime


class WalletVerifyRequest(BaseModel):
    address: str = Field(pattern="^0x[a-fA-F0-9]{40}$")
    signature: str = Field(min_length=10)
    chain_id: int = Field(default=31337, ge=1)
