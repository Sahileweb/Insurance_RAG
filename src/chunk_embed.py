import json
import sys
from pathlib import Path
from uuid import uuid4
import chromadb
from sentence_transformers import SentenceTransformer

# Chunking and model settings (easy to adjust)
CHUNK_SIZE = 300
CHUNK_OVERLAP = 50
MODEL_NAME = "BAAI/bge-small-en-v1.5"
COLLECTION_NAME = "insurance_policies"

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.parse import extract_pdf_pages
from src.search import _get_resources, reset_collection_cache
from src.bm25_search import rebuild_bm25

PAGES_FILE = BASE_DIR / "data" / "pages.json"
CHROMA_DIR = BASE_DIR / "data" / "chroma"


def split_into_chunks(text: str, chunk_size: int, overlap: int) -> list[str]:
    """Split text into word chunks with overlap."""
    words = text.split()
    if not words:
        return []

    step = max(1, chunk_size - overlap)
    chunks = []

    for start in range(0, len(words), step):
        chunk_words = words[start : start + chunk_size]
        chunks.append(" ".join(chunk_words))
        if start + chunk_size >= len(words):
            break

    return chunks


def _prepare_page_chunks(
    pages: list[dict],
    chunk_size: int,
    overlap: int,
    source: str,
    id_prefix: str = "",
) -> tuple[list[str], list[dict], list[str]]:
    """Turn page records into prefixed chunks, metadata dicts, and unique IDs."""
    documents = []
    metadatas = []
    ids = []

    for page in pages:
        doc_name = Path(page["file_name"]).stem
        prefix = f"Company: {page['company']}. Document: {doc_name}."
        chunks = split_into_chunks(page["text"], chunk_size, overlap)
        for idx, chunk in enumerate(chunks):
            # Prepend company and document name for embedding and BM25 indexing
            documents.append(f"{prefix} {chunk}")
            metadatas.append({
                "company": page["company"],
                "file_name": page["file_name"],
                "page_number": page["page_number"],
                # Keep original chunk text without prefix for display
                "original_text": chunk,
                "source": source,
            })
            ids.append(f"{id_prefix}{page['file_name']}_p{page['page_number']}_c{idx}")

    return documents, metadatas, ids


def _add_in_batches(
    collection,
    ids: list[str],
    documents: list[str],
    embeddings: list[list[float]],
    metadatas: list[dict],
    batch_size: int = 500,
) -> None:
    """Add embedded chunks to ChromaDB in batches to stay under DB limits."""
    for i in range(0, len(documents), batch_size):
        collection.add(
            ids=ids[i : i + batch_size],
            documents=documents[i : i + batch_size],
            embeddings=embeddings[i : i + batch_size],
            metadatas=metadatas[i : i + batch_size],
        )


def add_pdf(path: str | Path, company_name: str) -> int:
    """Parse a PDF, chunk and embed it as uploaded, add to ChromaDB, and rebuild BM25."""
    pdf_path = Path(path)
    if not pdf_path.is_file():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    company = company_name.strip()
    if not company:
        raise ValueError("company_name must not be empty.")

    pages = extract_pdf_pages(pdf_path, company=company)
    documents, metadatas, ids = _prepare_page_chunks(
        pages,
        chunk_size=CHUNK_SIZE,
        overlap=CHUNK_OVERLAP,
        source="uploaded",
        id_prefix=f"uploaded_{uuid4().hex[:8]}_",
    )
    if not documents:
        return 0

    model, collection = _get_resources()
    embeddings = model.encode(documents, normalize_embeddings=True).tolist()
    _add_in_batches(collection, ids, documents, embeddings, metadatas)
    rebuild_bm25()
    return len(documents)


def build_vector_db(chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> None:
    with open(PAGES_FILE, "r", encoding="utf-8") as f:
        pages = json.load(f)

    # Turn every page into smaller overlapping chunks marked as original
    documents, metadatas, ids = _prepare_page_chunks(
        pages,
        chunk_size=chunk_size,
        overlap=overlap,
        source="original",
    )

    if not documents:
        print("No chunks found to store. Run src/parse.py first.")
        return

    # Create embeddings for all chunks
    model = SentenceTransformer(MODEL_NAME)
    embeddings = model.encode(documents, normalize_embeddings=True).tolist()

    # Save chunks, embeddings, and metadata in persistent ChromaDB
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    try:
        client.delete_collection(COLLECTION_NAME)
    except Exception:
        pass
    collection = client.create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )

    _add_in_batches(collection, ids, documents, embeddings, metadatas)
    reset_collection_cache()
    rebuild_bm25()

    print(f"Chunk settings: size={chunk_size}, overlap={overlap}")
    print(f"Total chunks stored: {len(documents)}")


if __name__ == "__main__":
    size = int(sys.argv[1]) if len(sys.argv) > 1 else CHUNK_SIZE
    ovlp = int(sys.argv[2]) if len(sys.argv) > 2 else CHUNK_OVERLAP
    build_vector_db(size, ovlp)
