from fastapi import APIRouter, Depends, Header, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import intent_rate_limiter
from app.db.session import get_db
from app.models.investment import InvestmentIntent
from app.models.property import Property
from app.models.user import User
from app.schemas.investment import (
    ConfirmInvestmentRequest,
    InvestmentIntentCreate,
    InvestmentIntentOut,
    SimulatePaymentRequest,
)
from app.services.chain_verifier import ChainVerifier, get_chain_verifier
from app.services.formatting import format_inr
from app.services.investment_service import (
    confirm_investment_transaction,
    create_investment_intent,
    simulate_intent_payment,
)

router = APIRouter(prefix="/investments", tags=["investments"])


def _to_intent_out(intent: InvestmentIntent, prop: Property) -> InvestmentIntentOut:
    settings = get_settings()
    return InvestmentIntentOut(
        id=intent.id,
        property_id=prop.id,
        property_name=prop.name,
        unit_id=intent.unit_id,
        wallet_address=intent.wallet_address,
        token_id=prop.token_id,
        quantity=intent.quantity,
        unit_price_paise=intent.unit_price_paise,
        amount_paise=intent.amount_paise,
        amount_display=format_inr(intent.amount_paise),
        ownership_percent=round(intent.ownership_bps / 100, 4),
        chain_id=prop.chain_id,
        contract_address=prop.contract_address or settings.PROPERTY_TOKEN_ADDRESS,
        status=intent.status,
        payment_reference=intent.payment_reference,
        tx_hash=intent.tx_hash,
        created_at=intent.created_at,
    )


@router.get("/intents", response_model=list[InvestmentIntentOut])
def list_my_intents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    intents = db.scalars(
        select(InvestmentIntent)
        .where(InvestmentIntent.user_id == current_user.id)
        .order_by(InvestmentIntent.created_at.desc())
    ).all()
    props_by_id = {
        p.id: p
        for p in db.scalars(
            select(Property).where(Property.id.in_([i.property_id for i in intents]))
        ).all()
    } if intents else {}
    return [
        _to_intent_out(intent, props_by_id[intent.property_id])
        for intent in intents
        if intent.property_id in props_by_id
    ]


@router.post(
    "/intents",
    response_model=InvestmentIntentOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(intent_rate_limiter)],
)
def create_intent_endpoint(
    payload: InvestmentIntentCreate,
    idempotency_key_header: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    idem_key = payload.idempotency_key or idempotency_key_header
    intent, prop = create_investment_intent(
        db,
        user=current_user,
        property_id=payload.property_id,
        unit_id=payload.unit_id,
        quantity=payload.quantity,
        wallet_address=payload.wallet_address,
        idempotency_key=idem_key,
    )
    return _to_intent_out(intent, prop)


@router.post("/{intent_id}/simulate-payment", response_model=InvestmentIntentOut)
def simulate_payment_endpoint(
    intent_id: str,
    _payload: SimulatePaymentRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    intent, prop = simulate_intent_payment(db, user=current_user, intent_id=intent_id)
    return _to_intent_out(intent, prop)


@router.post("/{intent_id}/confirm", response_model=InvestmentIntentOut)
def confirm_intent_endpoint(
    intent_id: str,
    payload: ConfirmInvestmentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    chain_verifier: ChainVerifier = Depends(get_chain_verifier),
):
    intent, prop = confirm_investment_transaction(
        db,
        user=current_user,
        intent_id=intent_id,
        tx_hash=payload.tx_hash,
        chain_verifier=chain_verifier,
    )
    return _to_intent_out(intent, prop)
