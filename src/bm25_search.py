import sys
from pathlib import Path
import chromadb
from rank_bm25 import BM25Okapi

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.search import search, CHROMA_DIR, COLLECTION_NAME

RRF_CONSTANT = 60
TOP_CANDIDATES = 20

# Single shared BM25 index and chunk list in memory
_bm25: BM25Okapi | None = None
_chunks: list[dict] = []


def _get_bm25() -> tuple[BM25Okapi | None, list[dict]]:
    global _bm25, _chunks
    if _bm25 is not None or _chunks:
        return _bm25, _chunks

    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )
    data = collection.get(include=["documents", "metadatas"])
    docs = data.get("documents") or []
    metas = data.get("metadatas") or []

    chunks = []
    tokenized_corpus = []
    for doc, meta in zip(docs, metas):
        chunks.append({
            "text": meta.get("original_text", doc),
            "company": meta["company"],
            "file_name": meta["file_name"],
            "page_number": meta["page_number"],
            "source": meta.get("source"),
        })
        # Lowercase and split prefixed text into words for BM25 matching
        tokenized_corpus.append(doc.lower().split())

    _chunks = chunks
    _bm25 = BM25Okapi(tokenized_corpus) if tokenized_corpus else None
    return _bm25, _chunks


def rebuild_bm25() -> None:
    """Reset and rebuild the single shared BM25 index from ChromaDB."""
    global _bm25, _chunks
    _bm25 = None
    _chunks = []
    _get_bm25()


def bm25_search(
    question: str,
    k: int = 20,
    company: str | None = None,
    source: str | None = None,
) -> list[dict]:
    """Run BM25 keyword search over chunks stored in ChromaDB."""
    bm25, chunks = _get_bm25()
    if bm25 is None or not chunks:
        return []

    query_tokens = question.lower().split()
    scores = bm25.get_scores(query_tokens)

    candidate_indices = [
        i for i, chunk in enumerate(chunks)
        if (not company or chunk["company"] == company)
        and (not source or chunk.get("source") == source)
    ]
    if not candidate_indices:
        return []

    # Sort matching chunk indices from highest BM25 score to lowest
    top_indices = sorted(
        candidate_indices, key=lambda i: scores[i], reverse=True
    )[:k]

    return [
        {
            "text": chunks[i]["text"],
            "company": chunks[i]["company"],
            "file_name": chunks[i]["file_name"],
            "page_number": chunks[i]["page_number"],
            "score": round(float(scores[i]), 4),
        }
        for i in top_indices
    ]


def hybrid_search(
    question: str,
    k: int = 5,
    company: str | None = None,
    source: str | None = None,
) -> list[dict]:
    """Combine BM25 and embedding search using Reciprocal Rank Fusion (RRF)."""
    bm25_hits = bm25_search(question, k=TOP_CANDIDATES, company=company, source=source)
    embed_hits = search(question, k=TOP_CANDIDATES, company=company, source=source)

    rrf_scores = {}
    chunk_map = {}

    # Add RRF scores from BM25 rankings
    for rank, hit in enumerate(bm25_hits, start=1):
        key = (hit["file_name"], hit["page_number"], hit["text"])
        chunk_map[key] = hit
        rrf_scores[key] = rrf_scores.get(key, 0.0) + 1.0 / (RRF_CONSTANT + rank)

    # Add RRF scores from embedding rankings
    for rank, hit in enumerate(embed_hits, start=1):
        key = (hit["file_name"], hit["page_number"], hit["text"])
        chunk_map[key] = hit
        rrf_scores[key] = rrf_scores.get(key, 0.0) + 1.0 / (RRF_CONSTANT + rank)

    ranked_keys = sorted(
        rrf_scores, key=lambda key: rrf_scores[key], reverse=True
    )[:k]

    return [
        {
            "text": chunk_map[key]["text"],
            "company": chunk_map[key]["company"],
            "file_name": chunk_map[key]["file_name"],
            "page_number": chunk_map[key]["page_number"],
            "score": round(rrf_scores[key], 6),
        }
        for key in ranked_keys
    ]


if __name__ == "__main__":
    test_q = "What is the compassionate travel limit in Tata AIG Medicare?"
    for idx, hit in enumerate(hybrid_search(test_q, k=5), start=1):
        preview = hit["text"][:100].replace("\n", " ")
        print(
            f"{idx}. [{hit['company']}] {hit['file_name']} "
            f"(Page {hit['page_number']}, RRF: {hit['score']}) -> {preview}..."
        )
