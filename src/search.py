import os
from pathlib import Path
import chromadb
import numpy as np
from fastembed import TextEmbedding

MODEL_NAME = "BAAI/bge-small-en-v1.5"
COLLECTION_NAME = "insurance_policies"
USE_QUERY_PREFIX = False
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "

BASE_DIR = Path(__file__).resolve().parent.parent
CHROMA_DIR = BASE_DIR / "data" / "chroma"
FASTEMBED_CACHE_DIR = os.getenv("FASTEMBED_CACHE_DIR", str(BASE_DIR / ".fastembed_cache"))

# Keep model and collection in memory so we only load them once
_model = None
_collection = None


def encode_texts(model: TextEmbedding, texts: list[str]) -> list[list[float]]:
    """Embed texts with fastembed and return L2-normalized float lists."""
    vectors = []
    for vec in model.embed(texts):
        arr = np.asarray(vec, dtype=np.float32)
        norm = float(np.linalg.norm(arr))
        if norm > 0:
            arr = arr / norm
        vectors.append(arr.tolist())
    return vectors


def _get_resources():
    global _model, _collection
    if _model is None:
        _model = TextEmbedding(
            model_name=MODEL_NAME,
            cache_dir=FASTEMBED_CACHE_DIR,
            threads=1,
        )
    if _collection is None:
        client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        _collection = client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
    return _model, _collection


def reset_collection_cache() -> None:
    """Clear the cached ChromaDB collection handle so it reloads on next access."""
    global _collection
    _collection = None


def build_where_filter(
    company: str | None = None,
    source: str | None = None,
) -> dict | None:
    """Build a ChromaDB metadata filter for optional company and source constraints."""
    clauses = []
    if company:
        clauses.append({"company": company})
    if source:
        clauses.append({"source": source})
    if not clauses:
        return None
    if len(clauses) == 1:
        return clauses[0]
    return {"$and": clauses}


def search(
    question: str,
    k: int = 5,
    company: str | None = None,
    source: str | None = None,
) -> list[dict]:
    """Embed the question and return the top k matching policy chunks."""
    model, collection = _get_resources()

    total_docs = collection.count()
    if total_docs == 0:
        return []

    # Optionally add BGE query prefix before embedding (chunks stay unprefixed)
    query_text = f"{QUERY_PREFIX}{question}" if USE_QUERY_PREFIX else question
    query_embedding = encode_texts(model, [query_text])

    query_kwargs = {
        "query_embeddings": query_embedding,
        "n_results": min(k, total_docs),
        "include": ["documents", "metadatas", "distances"],
    }
    where_filter = build_where_filter(company=company, source=source)
    if where_filter is not None:
        query_kwargs["where"] = where_filter

    results = collection.query(**query_kwargs)

    matches = []
    docs = results["documents"][0]
    metas = results["metadatas"][0]
    dists = results["distances"][0]

    for doc, meta, dist in zip(docs, metas, dists):
        matches.append({
            "text": meta.get("original_text", doc),
            "company": meta["company"],
            "file_name": meta["file_name"],
            "page_number": meta["page_number"],
            # Convert cosine distance to similarity score (higher is better)
            "score": round(1 - dist, 4),
        })

    return matches


if __name__ == "__main__":
    sample_questions = [
        "What is the waiting period for pre-existing diseases in Tata AIG Medicare?",
        "What is the free look period in ICICI Lombard Complete Health Insurance?",
        "Does LIC Tech-Term pay any maturity benefit?",
    ]

    for q in sample_questions:
        print(f"\nQuestion: {q}")
        hits = search(q, k=5)
        for idx, hit in enumerate(hits, start=1):
            preview = hit["text"][:120].replace("\n", " ")
            print(
                f"  {idx}. [{hit['company']}] {hit['file_name']} "
                f"(Page {hit['page_number']}, Score: {hit['score']}) -> {preview}..."
            )
