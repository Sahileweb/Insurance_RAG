# Insurance Policy RAG (`PolicyLens AI`)

Ask questions and compare coverage across Indian health and life insurance policy PDFs with grounded, page-level citations.

**Status:** Runs locally; Docker and cloud deployment are planned.

---

## Problem It Solves

Insurance policy wordings and brochures are dense multi-page PDFs where key terms—such as pre-existing disease waiting periods, room rent limits, free-look periods, and sub-limits—are spread across dozens of pages. This project indexes those PDFs into a hybrid vector and keyword search pipeline and constrains an LLM to answer strictly from retrieved passages, returning exact citations or `"Not found in the documents."` when a clause is absent.

---

## How It Works

1. **Extract & Chunk:** Policy PDFs in `data/pdfs/` are parsed page-by-page with PyMuPDF and split into overlapping 300-word chunks tagged with company and document metadata.
2. **Index:** Each chunk is embedded into a 384-dimensional vector using `fastembed` (`BAAI/bge-small-en-v1.5`) and stored in ChromaDB alongside an in-memory BM25 keyword index.
3. **Hybrid Search:** For every user question, the backend runs both semantic vector search and BM25 keyword search (top 20 candidates each) and merges them with Reciprocal Rank Fusion to select the top 5 passages.
4. **Grounded Answer & History:** Gemini generates an answer strictly from those 5 passages with source citations, and FastAPI logs the query and response to PostgreSQL.

---

## Screenshots

![Ask page](docs/screenshots/ask.png)

![Compare page](docs/screenshots/compare.png)

---

## Features

* **Grounded Q&A (`Ask`):** Natural-language questions across all indexed insurers or filtered to one company, returning cited passages with file name, page number, and RRF score.
* **Side-by-Side Comparison (`Compare`):** Ask one question across 2–4 insurers simultaneously to compare coverage terms and citations.
* **Dynamic PDF Ingestion (`Upload`):** Upload new `.pdf` policy documents with a company label; parses, chunks, embeds, stores in ChromaDB (`source="uploaded"`), updates PostgreSQL, and rebuilds the BM25 index.
* **Persistent Query History (`History`):** Stores `Ask` and `Compare` runs (question, answer, cited chunks, latency) in PostgreSQL (`query_history`).
* **System Diagnostics (`About`):** Live FastAPI health, PostgreSQL connectivity, indexed chunk count, and policy catalog.
* **Isolated Evaluation (`evaluation/run_eval.py`):** Evaluates retrieval strictly against `source="original"` chunks so user uploads never affect benchmark scores.
* **Alternative UI:** Includes a standalone Streamlit interface in `app.py`.

---

## Architecture

```mermaid
flowchart TD
    U["User Browser (Next.js App Router)"] -->|REST / JSON| API["FastAPI Backend (backend/main.py)"]
    API -->|SQLAlchemy + psycopg| PG["PostgreSQL (documents, query_history)"]
    API -->|Upload PDF| ING["Ingestion (src/parse.py + src/chunk_embed.py)"]
    ING -->|300-word chunks + fastembed| CHROMA["ChromaDB (data/chroma/)"]
    ING -->|Rebuild index| BM25["BM25Okapi (src/bm25_search.py)"]
    API -->|answer question, company| RET["Hybrid Retrieval (RRF k=60)"]
    RET -->|Top-20 Dense Cosine| CHROMA
    RET -->|Top-20 Keyword| BM25
    RET -->|Top-5 Passages| LLM["Gemini API (gemini-3.6-flash)"]
    LLM -->|Grounded Answer + Chunks| API
```

---

## Tech Stack

* **Languages:** Python, TypeScript
* **Frontend:** Next.js (App Router), React, Tailwind CSS *(with a standalone Streamlit alternative in `app.py`)*
* **Backend:** FastAPI, Uvicorn, Pydantic, SQLAlchemy, psycopg, psutil
* **Database:** PostgreSQL
* **Vector Store & Retrieval:** ChromaDB, fastembed (ONNX Runtime, `BAAI/bge-small-en-v1.5`), rank-bm25 (`BM25Okapi`)
* **LLM:** Google Gemini (`google-genai`, `gemini-3.6-flash`)
* **PDF Parsing:** PyMuPDF (`pymupdf` / `fitz`)

---

## Results

Evaluated in `hybrid` mode using `evaluation/run_eval.py --skip-refusal` against the 14 answerable questions in `evaluation/questions.json` (which also includes 3 unanswerable questions for refusal checks):

* **File Hit (Top-5):** `14/14` (`100.0%`)
* **Answer Hit (Top-5):** `12/14` (`85.7%`)

*Note: This is a small benchmark of 14 answerable questions (plus 3 unanswerable questions) and measures Top-5 retrieval and keyword presence rather than full end-to-end LLM faithfulness.*

---

## Folder Structure

```text
insurance-policy-rag/
├── .env                        # Local environment variables (gitignored)
├── .gitignore
├── .streamlit/config.toml        # Streamlit theme configuration
├── app.py                        # Standalone Streamlit UI
├── requirements.txt              # Python dependencies
├── scripts/
│   └── download_model.py         # Pre-downloads fastembed ONNX model into .fastembed_cache/
├── backend/
│   ├── config.py                 # Env loading, DB URL normalization, CORS origins
│   ├── database.py               # SQLAlchemy engine, session management, original policy seeding
│   ├── main.py                   # FastAPI routes, lifespan preloading, error handling
│   ├── models.py                 # PolicyDocument & QueryHistory ORM models
│   └── schemas.py                # Pydantic request/response schemas
├── src/
│   ├── parse.py                  # PyMuPDF text extraction and cleaning
│   ├── chunk_embed.py            # 300-word overlapping chunker, ChromaDB writer, add_pdf()
│   ├── search.py                 # fastembed dense cosine search & metadata filtering
│   ├── bm25_search.py            # Shared BM25Okapi index & Reciprocal Rank Fusion (hybrid_search)
│   └── answer.py                 # Grounded Gemini prompt construction, retries, answer()
├── evaluation/
│   ├── questions.json            # 17 benchmark questions (14 answerable, 3 unanswerable)
│   └── run_eval.py               # Top-5 File Hit, Answer Hit, and refusal evaluation
├── data/
│   ├── pdfs/                     # 8 original insurance policy PDFs
│   ├── pages.json                # 174 extracted pages
│   └── chroma/                   # Persistent ChromaDB store
└── frontend/                     # Next.js App Router frontend
    ├── app/                      # /, /compare, /upload, /history, /about
    ├── components/               # AppShell, SourceCard, ErrorAlert
    └── lib/                      # api.ts, badges.ts
```

---

## Setup and Installation (Fresh Clone)

Follow these steps in order from the repository root (`insurance-policy-rag/`).

### 1. Set Up Python Environment & Install Dependencies

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**Linux / macOS:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Install Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

### 3. Configure Environment Variables

Create a `.env` file in the repository root (names only—never commit secrets):

* `GEMINI_API_KEY` — Google Gemini API key (required for answer generation)
* `DATABASE_URL` — PostgreSQL connection string (for example: `postgresql+psycopg://postgres:<password>@localhost:5432/insurance_rag`)
* `CORS_ORIGINS` — Optional comma-separated allowed origins (defaults to `http://localhost:3000,http://127.0.0.1:3000`)
* `FASTEMBED_CACHE_DIR` — Optional model cache directory (defaults to `.fastembed_cache/`)

Optional in `frontend/.env.local`:
* `NEXT_PUBLIC_API_URL` — FastAPI base URL (defaults to `http://localhost:8000`)

### 4. Create the PostgreSQL Database

Ensure PostgreSQL is running locally, then create the `insurance_rag` database (tables `documents` and `query_history` are created and seeded automatically when the FastAPI backend starts):

**Windows (PowerShell):**
```powershell
psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE insurance_rag;"
```

**Linux / macOS:**
```bash
psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE insurance_rag;"
```

### 5. Download Embedding Model & Build the ChromaDB Index

Run these commands from the repository root with your virtual environment activated:

```bash
python scripts/download_model.py
python src/parse.py
python src/chunk_embed.py
```

* `scripts/download_model.py` caches `BAAI/bge-small-en-v1.5` into `.fastembed_cache/`.
* `src/parse.py` extracts text from `data/pdfs/*.pdf` into `data/pages.json`.
* `src/chunk_embed.py` chunks `data/pages.json` and builds the ChromaDB collection in `data/chroma/`.

---

## How to Run

Start the backend first (it initializes PostgreSQL tables, seeds the 8 original policies, and preloads the embedding model and BM25 index), then start the frontend in a second terminal.

### Terminal 1 — FastAPI Backend (`http://localhost:8000`)

**Windows (PowerShell):**
```powershell
.\.venv\Scripts\uvicorn.exe backend.main:app --host 0.0.0.0 --port 8000 --workers 1
```

**Linux / macOS:**
```bash
source .venv/bin/activate
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --workers 1
```

### Terminal 2 — Next.js Frontend (`http://localhost:3000`)

```bash
cd frontend
npm run dev
```

Open `http://localhost:3000` in your browser (API docs are at `http://localhost:8000/docs`).

### Run Evaluation

**Windows (PowerShell):**
```powershell
.\.venv\Scripts\python.exe evaluation\run_eval.py --skip-refusal
```

**Linux / macOS:**
```bash
python evaluation/run_eval.py --skip-refusal
```

---

## Example Queries and Outputs

* **Query:** `"What is the waiting period for pre-existing diseases in the Tata AIG Medicare policy?"`
  * **Expected Keyword Match:** `36 months` (`tataaig_medicare_wording.pdf`)
* **Query:** `"How much daily cash does HDFC ERGO Optima Secure give for choosing a shared room?"`
  * **Expected Keyword Match:** `800` (`hdfcergo_optimasecure_wording.pdf`)
* **Out-of-Scope Query:** `"What is the room rent limit in Bajaj Allianz Health Guard?"`
  * **Output:** `"Not found in the documents."`

---

## Limitations

* **Scanned PDFs:** `src/parse.py` uses `page.get_text("text")` via PyMuPDF without OCR, so image-only/scanned PDFs yield no extractable text.
* **Font Encoding Quirks:** Certain brochures (such as `sbilife_eshield_brochure.pdf` page 1) contain custom font encodings that produce garbled characters.
* **Exact Company Matching:** Company filtering in ChromaDB and BM25 uses exact string matching on the `company` metadata field.
* **In-Memory BM25:** The BM25 index lives in process memory, so Uvicorn must run with `--workers 1` to avoid duplicating the index across workers.

---

## Future Improvements

* Add OCR fallback (e.g., Tesseract) for scanned PDFs.
* Migrate vector and full-text search into PostgreSQL (`pgvector` + `tsvector`) for unified persistence across multi-worker deployments.
* Add response streaming (SSE) from FastAPI to Next.js.
* Containerize with Docker and add automated `pytest` checks in CI.
