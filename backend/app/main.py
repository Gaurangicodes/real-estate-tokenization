from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    admin,
    auth,
    investments,
    marketplace,
    portfolio,
    properties,
)
from app.core.config import get_settings
from app.db.session import SessionLocal
from app.db.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.APP_ENV.lower() != "test":
        try:
            with SessionLocal() as db:
                seed_demo_data(db)
        except Exception:
            # Allow /health to remain inspectable before migrations are run
            pass
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Property Gateway API",
        version="0.1.0",
        description=(
            "Educational prototype API for the Real Estate Tokenization Gateway. "
            "All properties, payments, rental figures, and tokens are fictional."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    def health():
        return {"status": "ok", "service": "property-gateway"}

    app.include_router(auth.router)
    app.include_router(properties.router)
    app.include_router(investments.router)
    app.include_router(portfolio.router)
    app.include_router(marketplace.router)
    app.include_router(admin.router)

    return app


app = create_app()
