import os
import sys
import time
from pathlib import Path
from dotenv import load_dotenv
from google import genai
from google.genai.errors import ServerError

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.bm25_search import hybrid_search
from src.chunk_embed import add_pdf

# Gemini model name (easy to change in one place)
MODEL_NAME = "gemini-3.6-flash"

# Load GEMINI_API_KEY from .env
load_dotenv(BASE_DIR / ".env")

SYSTEM_INSTRUCTION = (
    "Answer only from the given passages. If the answer is not in them, "
    "reply exactly: Not found in the documents. Mention the company name "
    "for each point. Do not use outside knowledge."
)


def answer(
    question: str,
    company: str | None = None,
    source: str | None = None,
) -> dict:
    """Retrieve relevant chunks and generate a grounded answer using Gemini."""
    # Reload .env so API key updates take effect without restarting the app
    load_dotenv(BASE_DIR / ".env", override=True)
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing. Add it to your .env file.")

    # 1. RETRIEVAL: Find the top 5 matching passages using hybrid search
    chunks = hybrid_search(question, k=5, company=company, source=source)
    if not chunks:
        return {"answer": "Not found in the documents.", "chunks": []}

    # 2. AUGMENTATION: Format passages and build the prompt for Gemini
    passages_text = []
    formatted_chunks = []

    for i, chunk in enumerate(chunks, start=1):
        passages_text.append(
            f"[Passage {i} | Company: {chunk['company']} | "
            f"File: {chunk['file_name']} | Page: {chunk['page_number']}]\n"
            f"{chunk['text']}"
        )
        formatted_chunks.append({
            "company": chunk["company"],
            "file": chunk["file_name"],
            "page": chunk["page_number"],
            "text": chunk["text"],
            "score": chunk["score"],
        })

    prompt = (
        f"{SYSTEM_INSTRUCTION}\n\n"
        f"Passages:\n" + "\n\n".join(passages_text) + "\n\n"
        f"Question: {question}\n"
        f"Answer:"
    )

    # 3. GENERATION: Send the augmented prompt to Gemini (retry 503 up to 3 times)
    client = genai.Client(api_key=api_key)
    response = None
    for attempt in range(1, 4):
        try:
            response = client.models.generate_content(
                model=MODEL_NAME,
                contents=prompt,
            )
            break
        except ServerError as err:
            is_503 = (
                getattr(err, "code", None) == 503
                or getattr(err, "status_code", None) == 503
                or "503" in str(err)
            )
            if is_503 and attempt < 3:
                time.sleep(2)
            else:
                raise

    answer_text = (response.text or "").strip()
    return {
        "answer": answer_text,
        "chunks": formatted_chunks,
    }


if __name__ == "__main__":
    test_questions = [
        "What is the free look period in LIC Tech-Term?",
        "How much daily cash does HDFC ERGO Optima Secure give for a shared room?",
        "What is the room rent limit in Bajaj Allianz Health Guard?",
    ]
    for q in test_questions:
        print(f"\nQuestion: {q}")
        result = answer(q)
        print("Answer:\n", result["answer"])
        print("Chunks:")
        for chunk in result["chunks"]:
            print(
                f"- {chunk['company']} | {chunk['file']} | "
                f"Page {chunk['page']} | Score {chunk['score']}"
            )
