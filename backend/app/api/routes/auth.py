from datetime import datetime, timedelta, timezone
import secrets

from eth_account import Account
from eth_account.messages import encode_defunct
from eth_utils import to_checksum_address
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import (
    auth_rate_limiter,
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.user import KycRecord, User, Wallet
from app.schemas.auth import (
    KycSubmitRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    WalletNonceRequest,
    WalletNonceResponse,
    WalletSummary,
    WalletVerifyRequest,
)
from app.services.audit_service import record_audit

router = APIRouter(tags=["auth-wallet"])


def _build_user_out(db: Session, user: User) -> UserOut:
    kyc = db.scalar(select(KycRecord).where(KycRecord.user_id == user.id))
    wallets = db.scalars(select(Wallet).where(Wallet.user_id == user.id)).all()
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        kyc_status=kyc.status if kyc else "PENDING",
        wallets=[WalletSummary.model_validate(w) for w in wallets],
    )


@router.post(
    "/auth/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_rate_limiter)],
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.lower().strip()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="INVESTOR",
    )
    db.add(user)
    db.flush()

    kyc = KycRecord(
        user_id=user.id,
        status="PENDING",
        mock_risk_level="LOW",
        notes="Registered for educational demo",
    )
    db.add(kyc)
    record_audit(
        db,
        actor_user_id=user.id,
        action="USER_REGISTERED",
        entity_type="user",
        entity_id=user.id,
        details={"email": normalized_email},
    )
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=_build_user_out(db, user),
    )


@router.post(
    "/auth/login",
    response_model=TokenResponse,
    dependencies=[Depends(auth_rate_limiter)],
)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=_build_user_out(db, user),
    )


@router.get("/auth/me", response_model=UserOut)
def me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _build_user_out(db, current_user)


@router.post(
    "/auth/kyc/submit",
    response_model=UserOut,
    dependencies=[Depends(auth_rate_limiter)],
)
def submit_mock_kyc(
    payload: KycSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    kyc = db.scalar(select(KycRecord).where(KycRecord.user_id == current_user.id))
    if not kyc:
        kyc = KycRecord(user_id=current_user.id)
        db.add(kyc)

    kyc.mock_risk_level = payload.mock_risk_level
    kyc.notes = payload.notes or "Mock KYC submitted by demo investor"
    if kyc.status != "VERIFIED":
        kyc.status = "PENDING"
    record_audit(
        db,
        actor_user_id=current_user.id,
        action="MOCK_KYC_SUBMITTED",
        entity_type="kyc_record",
        entity_id=current_user.id,
        details={"mock_risk_level": payload.mock_risk_level},
    )
    db.commit()
    return _build_user_out(db, current_user)


@router.post("/wallet/nonce", response_model=WalletNonceResponse)
def request_wallet_nonce(
    payload: WalletNonceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    normalized_addr = payload.address.lower()
    checksum_addr = to_checksum_address(payload.address)

    existing_wallet = db.scalar(
        select(Wallet).where(Wallet.address == normalized_addr)
    )
    if existing_wallet and existing_wallet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Wallet address is already linked to another demo account",
        )

    nonce = secrets.token_hex(16)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    if not existing_wallet:
        existing_wallet = Wallet(
            user_id=current_user.id,
            address=normalized_addr,
            checksum_address=checksum_addr,
            chain_id=payload.chain_id,
        )
        db.add(existing_wallet)

    existing_wallet.chain_id = payload.chain_id
    existing_wallet.nonce = nonce
    existing_wallet.nonce_expires_at = expires_at
    db.commit()

    message = (
        "ESTATE / X Educational Prototype\n"
        "Verify wallet ownership (no funds or real ownership transferred).\n"
        f"Address: {checksum_addr}\n"
        f"Chain ID: {payload.chain_id}\n"
        f"Nonce: {nonce}"
    )
    return WalletNonceResponse(
        address=normalized_addr,
        checksum_address=checksum_addr,
        nonce=nonce,
        message=message,
        expires_at=expires_at,
    )


@router.post("/wallet/verify", response_model=WalletSummary)
def verify_wallet_signature(
    payload: WalletVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    normalized_addr = payload.address.lower()
    wallet = db.scalar(
        select(Wallet).where(
            Wallet.user_id == current_user.id,
            Wallet.address == normalized_addr,
        )
    )
    if not wallet or not wallet.nonce:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active wallet verification challenge found. Request a nonce first.",
        )

    now = datetime.now(timezone.utc)
    if wallet.nonce_expires_at:
        expires = (
            wallet.nonce_expires_at
            if wallet.nonce_expires_at.tzinfo
            else wallet.nonce_expires_at.replace(tzinfo=timezone.utc)
        )
        if expires < now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Wallet challenge nonce expired. Request a new nonce.",
            )

    expected_message = (
        "ESTATE / X Educational Prototype\n"
        "Verify wallet ownership (no funds or real ownership transferred).\n"
        f"Address: {wallet.checksum_address}\n"
        f"Chain ID: {wallet.chain_id}\n"
        f"Nonce: {wallet.nonce}"
    )

    try:
        recovered = Account.recover_message(
            encode_defunct(text=expected_message),
            signature=payload.signature,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed wallet signature",
        ) from exc

    if recovered.lower() != normalized_addr:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Signature does not match the requested wallet address",
        )

    wallet.verified_at = now
    wallet.nonce = None
    wallet.nonce_expires_at = None
    wallet.chain_id = payload.chain_id
    record_audit(
        db,
        actor_user_id=current_user.id,
        action="WALLET_VERIFIED",
        entity_type="wallet",
        entity_id=wallet.id,
        details={"address": normalized_addr, "chain_id": payload.chain_id},
    )
    db.commit()
    db.refresh(wallet)
    return WalletSummary.model_validate(wallet)
