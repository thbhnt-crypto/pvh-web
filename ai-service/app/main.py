import os
import sys
import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Response, status
from pydantic import BaseModel
from app.ai_api import router as ai_router
from app.research_api import router as research_router

@asynccontextmanager
async def lifespan(application):
    try:
        from app.knowledge import encoder
        await asyncio.to_thread(encoder)
        application.state.encoder_loaded = True
    except Exception as error:
        application.state.encoder_failed = True
        logging.getLogger(__name__).warning('Local encoder unavailable at startup (%s)', type(error).__name__)
    yield


app = FastAPI(
    title="THPT Phan Van Hon AI Service",
    description="Python 3.12 AI Service handling RAG, multi-rate learning and PostgreSQL ingestion jobs",
    version="0.1.0",
    lifespan=lifespan,
)

app.include_router(ai_router)
app.include_router(research_router)


class LivenessResponse(BaseModel):
    status: str
    service: str
    version: str
    python_version: str


class ReadinessResponse(BaseModel):
    status: str
    service: str
    version: str
    postgres_connected: bool
    encoder_status: str
    llm_enabled: bool
    detail: str


def check_database_health() -> bool:
    try:
        from app.knowledge import connect_db
        with connect_db() as conn:
            return conn.execute("select to_regclass('ai_ingestion_jobs') is not null and to_regclass('ai_request_nonces') is not null").fetchone()[0]
    except Exception:
        return False


def check_encoder_health() -> bool:
    from app.encoder_setup import verify_model
    try:
        verify_model(hashes=False)
        return True
    except RuntimeError:
        return False


@app.get("/health/live", response_model=LivenessResponse)
def get_liveness():
    """Liveness probe: verifies the FastAPI application process is alive and responding."""
    return LivenessResponse(
        status="live",
        service="ai-service",
        version="0.1.0",
        python_version=f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    )


@app.get("/health/ready", response_model=ReadinessResponse)
def get_readiness(response: Response):
    """
    Readiness probe: verifies PostgreSQL tables and prepared encoder files without loading large models.
    Returns HTTP 200 if ready; HTTP 503 Service Unavailable if critical dependency is unreachable.
    """
    postgres_ok = check_database_health()
    encoder_ok = check_encoder_health() and not getattr(app.state, 'encoder_failed', False)
    if not postgres_ok or not encoder_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return ReadinessResponse(
            status="not_ready",
            service="ai-service",
            version="0.1.0",
            postgres_connected=postgres_ok,
            encoder_status="prepared" if encoder_ok else "missing_or_invalid",
            llm_enabled=os.getenv("LLM_ENABLED", "false").lower() == "true",
            detail="PostgreSQL dependency/migrations or prepared local encoder unavailable; run app.encoder_setup if needed"
        )

    return ReadinessResponse(
        status="ready",
        service="ai-service",
        version="0.1.0",
        postgres_connected=True,
        encoder_status="loaded" if getattr(app.state, 'encoder_loaded', False) else "prepared",
        llm_enabled=os.getenv("LLM_ENABLED", "false").lower() == "true",
        detail="PostgreSQL tables and prepared encoder files present; inference, checkpoint and LLM provider are not probed here"
    )


@app.get("/health")
def get_health(response: Response):
    """
    Data dependency health; feature availability is reported separately.
    """
    ready = get_readiness(response).model_dump()
    ready["status"] = "healthy" if ready["status"] == "ready" else "degraded"
    ready["python_version"] = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    return ready


@app.get("/")
def get_root():
    return {
        "service": "THPT Phan Van Hon AI Service",
        "status": "online",
        "docs": "/docs"
    }
