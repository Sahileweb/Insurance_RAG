from collections import Counter
from pathlib import Path
from typing import Generator

import chromadb
from fastapi import HTTPException
from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from backend.config import BASE_DIR, ORIGINAL_POLICY_CATALOG, get_database_url
from backend.models import Base, PolicyDocument

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None
_configured_url: str | None = None


def configure_database(database_url: str | None = None) -> Engine | None:
    """Create or refresh the SQLAlchemy engine and session factory."""
    global _engine, _session_factory, _configured_url
    url = database_url or get_database_url()
    if not url:
        return None

    if _engine is not None and url == _configured_url:
        return _engine

    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    _engine = create_engine(url, pool_pre_ping=True, connect_args=connect_args)
    _session_factory = sessionmaker(bind=_engine, autocommit=False, autoflush=False)
    _configured_url = url
    return _engine


def _get_original_chunk_counts() -> Counter:
    """Count chunks per original file_name currently stored in ChromaDB."""
    chroma_dir = BASE_DIR / "data" / "chroma"
    if not chroma_dir.exists():
        return Counter()
    try:
        client = chromadb.PersistentClient(path=str(chroma_dir))
        col = client.get_collection("insurance_policies")
        data = col.get(where={"source": "original"}, include=["metadatas"])
        return Counter(meta["file_name"] for meta in (data.get("metadatas") or []))
    except Exception:
        return Counter()


def seed_original_policies(db: Session) -> None:
    """Seed the 8 original policies from data/pdfs/ if none are recorded yet."""
    existing = db.scalar(select(PolicyDocument.id).where(PolicyDocument.source == "original").limit(1))
    if existing is not None:
        return

    pdf_dir = BASE_DIR / "data" / "pdfs"
    if not pdf_dir.exists():
        return

    chunk_counts = _get_original_chunk_counts()
    for pdf_path in sorted(pdf_dir.glob("*.pdf")):
        company = pdf_path.stem.split("_")[0]
        default_policy = pdf_path.stem.replace("_", " ").title()
        display_name, policy_name = ORIGINAL_POLICY_CATALOG.get(
            pdf_path.name,
            (company.upper(), default_policy),
        )
        db.add(
            PolicyDocument(
                company=company,
                display_name=display_name,
                policy_name=policy_name,
                file_name=pdf_path.name,
                source="original",
                chunk_count=chunk_counts.get(pdf_path.name, 0),
            )
        )
    db.commit()


def init_db(database_url: str | None = None) -> bool:
    """Create tables and seed original policies; returns False if DB is unconfigured."""
    engine = configure_database(database_url)
    if engine is None or _session_factory is None:
        return False

    Base.metadata.create_all(bind=engine)
    with _session_factory() as db:
        seed_original_policies(db)
    return True


def check_db_connection() -> tuple[bool, str]:
    """Verify live database connectivity for health checks."""
    engine = configure_database()
    if engine is None:
        return False, "DATABASE_URL is not set in .env"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, "connected"
    except Exception as exc:
        return False, str(exc)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a SQLAlchemy session."""
    if _session_factory is None:
        configure_database()
    if _session_factory is None:
        raise HTTPException(
            status_code=503,
            detail="PostgreSQL is not configured. Set DATABASE_URL in .env and restart.",
        )

    db = _session_factory()
    try:
        yield db
    finally:
        db.close()
