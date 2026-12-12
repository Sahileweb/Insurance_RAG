from contextlib import asynccontextmanager
import sys
import tempfile
import time
from pathlib import Path

import chromadb
import psutil
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google.genai.errors import ClientError
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.config import BASE_DIR, get_cors_origins
from backend.database import check_db_connection, get_db, init_db
from backend.models import PolicyDocument, QueryHistory
from backend.schemas import (
    AskRequest,
    AskResponse,
    CompanyOption,
    CompareItem,
    CompareRequest,
    CompareResponse,
    HistoryItem,
    PoliciesResponse,
    PolicyOut,
    UploadResponse,
)

if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

CHROMA_DIR = BASE_DIR / "data" / "chroma"
COLLECTION_NAME = "insurance_policies"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        init_db()
    except Exception as exc:
        print(f"Database initialization skipped/failed at startup: {exc}")

    # Preload embedding model and BM25 index once at startup
    try:
        from src.bm25_search import _get_bm25
        from src.search import _get_resources

        _get_resources()
        _get_bm25()
    except Exception as exc:
        print(f"RAG model/index preload skipped/failed at startup: {exc}")
    yield


app = FastAPI(
    title="Insurance Policy RAG API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _call_answer(question: str, company: str | None = None) -> dict:
    """Lazy-import src.answer so server startup and non-LLM routes stay fast."""
    from src.answer import answer

    return answer(question, company=company)


def _run_answer_safe(question: str, company: str | None = None) -> dict:
    """Invoke the RAG answer pipeline and translate API errors into HTTP responses."""
    try:
        return _call_answer(question, company=company)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ClientError as exc:
        status = getattr(exc, "code", None) or getattr(exc, "status_code", None) or 429
        if status == 429 or "429" in str(exc) or "RESOURCE_EXHAUSTED" in str(exc):
            raise HTTPException(
                status_code=429,
                detail="Gemini API quota exhausted (429). Check your project quota or switch model/API key in .env.",
            ) from exc
        raise HTTPException(status_code=502, detail=f"Gemini API error: {exc}") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate answer: {exc}") from exc


@app.get("/api/debug/memory")
def debug_memory():
    """Return current process RSS memory in MB."""
    rss_mb = psutil.Process().memory_info().rss / (1024 * 1024)
    return {"rss_mb": round(rss_mb, 2)}


@app.get("/api/health")
def health():
    db_ok, db_detail = check_db_connection()
    chroma_chunks = 0
    try:
        client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        chroma_chunks = client.get_collection(COLLECTION_NAME).count()
    except Exception:
        chroma_chunks = 0

    return {
        "status": "ok" if db_ok else "degraded",
        "database": db_detail,
        "database_connected": db_ok,
        "indexed_chunks": chroma_chunks,
    }


@app.get("/api/policies", response_model=PoliciesResponse)
def list_policies(db: Session = Depends(get_db)):
    policies = db.scalars(
        select(PolicyDocument).order_by(PolicyDocument.source.asc(), PolicyDocument.display_name.asc())
    ).all()

    company_map: dict[str, CompanyOption] = {}
    for pol in policies:
        if pol.company not in company_map:
            company_map[pol.company] = CompanyOption(
                company=pol.company,
                display_name=pol.display_name,
                policy_count=0,
            )
        company_map[pol.company].policy_count += 1

    return PoliciesResponse(
        policies=[PolicyOut.model_validate(p) for p in policies],
        companies=sorted(company_map.values(), key=lambda c: c.display_name.lower()),
    )


@app.post("/api/ask", response_model=AskResponse)
def ask_question(payload: AskRequest, db: Session = Depends(get_db)):
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question must not be empty.")

    company = payload.company.strip() if payload.company else None
    t0 = time.perf_counter()
    result = _run_answer_safe(question, company=company)
    latency_ms = int((time.perf_counter() - t0) * 1000)

    record = QueryHistory(
        mode="ask",
        question=question,
        company_filter=company,
        answer_text=result["answer"],
        chunks_json=result["chunks"],
        latency_ms=latency_ms,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return AskResponse(
        id=record.id,
        answer=result["answer"],
        chunks=result["chunks"],
        latency_ms=latency_ms,
    )


@app.post("/api/compare", response_model=CompareResponse)
def compare_policies(payload: CompareRequest, db: Session = Depends(get_db)):
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question must not be empty.")

    companies = [c.strip() for c in payload.companies if c.strip()]
    if len(companies) < 2:
        raise HTTPException(status_code=400, detail="Select at least two companies to compare.")

    t0 = time.perf_counter()
    items: list[CompareItem] = []
    for comp in companies:
        res = _run_answer_safe(question, company=comp)
        items.append(CompareItem(company=comp, answer=res["answer"], chunks=res["chunks"]))
    latency_ms = int((time.perf_counter() - t0) * 1000)

    combined_answer = "\n\n".join(f"[{item.company}] {item.answer}" for item in items)
    combined_chunks = [chunk for item in items for chunk in item.chunks]
    db.add(
        QueryHistory(
            mode="compare",
            question=question,
            company_filter=", ".join(companies),
            answer_text=combined_answer,
            chunks_json=[c.model_dump() if hasattr(c, "model_dump") else c for c in combined_chunks],
            latency_ms=latency_ms,
        )
    )
    db.commit()

    return CompareResponse(
        question=question,
        results=items,
        latency_ms=latency_ms,
    )


@app.post("/api/upload", response_model=UploadResponse)
async def upload_policy(
    file: UploadFile = File(...),
    company_name: str = Form(...),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please upload a valid .pdf file.")

    company_clean = company_name.strip()
    if not company_clean:
        raise HTTPException(status_code=400, detail="Company name is required.")

    company_key = company_clean.lower().replace(" ", "")
    safe_filename = Path(file.filename).name
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded PDF is empty.")

    from src.chunk_embed import add_pdf

    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir) / safe_filename
        tmp_path.write_bytes(content)
        chunks_added = add_pdf(tmp_path, company_key)

    if chunks_added == 0:
        raise HTTPException(
            status_code=400,
            detail="No extractable text was found in this PDF (it may be scanned).",
        )

    doc_record = PolicyDocument(
        company=company_key,
        display_name=company_clean,
        policy_name=Path(safe_filename).stem.replace("_", " "),
        file_name=safe_filename,
        source="uploaded",
        chunk_count=chunks_added,
    )
    db.add(doc_record)
    db.commit()
    db.refresh(doc_record)

    return UploadResponse(
        policy=PolicyOut.model_validate(doc_record),
        message=f"Indexed {chunks_added} chunks for {company_clean}.",
    )


@app.delete("/api/policies/{doc_id}")
def delete_uploaded_policy(doc_id: int, db: Session = Depends(get_db)):
    doc = db.get(PolicyDocument, doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Policy document not found.")
    if doc.source != "uploaded":
        raise HTTPException(status_code=400, detail="Original baseline policies cannot be deleted.")

    from src.bm25_search import rebuild_bm25

    try:
        client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        col = client.get_collection(COLLECTION_NAME)
        col.delete(
            where={
                "$and": [
                    {"file_name": doc.file_name},
                    {"company": doc.company},
                    {"source": "uploaded"},
                ]
            }
        )
        rebuild_bm25()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to remove vectors: {exc}") from exc

    db.delete(doc)
    db.commit()
    return {"deleted": True, "id": doc_id}


@app.get("/api/history", response_model=list[HistoryItem])
def get_history(limit: int = 30, db: Session = Depends(get_db)):
    safe_limit = max(1, min(limit, 100))
    rows = db.scalars(
        select(QueryHistory).order_by(desc(QueryHistory.created_at), desc(QueryHistory.id)).limit(safe_limit)
    ).all()
    return [HistoryItem.model_validate(row) for row in rows]


@app.delete("/api/history/{item_id}")
def delete_history_item(item_id: int, db: Session = Depends(get_db)):
    row = db.get(QueryHistory, item_id)
    if row is None:
        raise HTTPException(status_code=404, detail="History item not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": item_id}
