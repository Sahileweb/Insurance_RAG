import json
import os
import sys
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.search import search
from src.bm25_search import hybrid_search
from src.answer import answer

# Switch between "embedding" and "hybrid"
SEARCH_MODE = "hybrid"
SKIP_REFUSAL = False

QUESTIONS_FILE = Path(__file__).resolve().parent / "questions.json"
NOT_FOUND_TEXT = "Not found in the documents."


def run_evaluation(mode: str = SEARCH_MODE, skip_refusal: bool = SKIP_REFUSAL) -> None:
    if mode not in ("embedding", "hybrid"):
        raise ValueError(f"Invalid search mode: {mode}. Use 'embedding' or 'hybrid'.")

    search_fn = hybrid_search if mode == "hybrid" else search
    print(f"Search Mode: {mode}")

    load_dotenv(BASE_DIR / ".env")
    has_gemini_key = bool(os.getenv("GEMINI_API_KEY"))

    with open(QUESTIONS_FILE, "r", encoding="utf-8") as f:
        questions = json.load(f)

    file_hit_total = 0
    file_hit_passed = 0
    answer_hit_total = 0
    answer_hit_passed = 0
    answer_hit_failed = []

    unanswerable_total = 0
    unanswerable_passed = 0
    unanswerable_skipped = 0
    unanswerable_failed = []
    unanswerable_errors = []

    for item in questions:
        question = item["question"]
        correct_file = item.get("correct_file") or ""
        is_answerable = item["answerable"]

        if is_answerable:
            hits = search_fn(question, k=5, source="original")

            # 1. File hit: correct_file appears anywhere in top 5 chunks
            file_hit_total += 1
            if any(hit["file_name"] == correct_file for hit in hits):
                file_hit_passed += 1

            # 2. Answer hit: only scored if answer_keyword is provided
            keyword = (item.get("answer_keyword") or "").strip()
            if keyword:
                answer_hit_total += 1
                matched = any(
                    hit["file_name"] == correct_file
                    and keyword.lower() in hit["text"].lower()
                    for hit in hits
                )
                if matched:
                    answer_hit_passed += 1
                else:
                    top_files = [hit["file_name"] for hit in hits]
                    answer_hit_failed.append({
                        "question": question,
                        "correct_file": correct_file,
                        "keyword": keyword,
                        "top_files": top_files,
                    })
        else:
            if skip_refusal:
                unanswerable_skipped += 1
            elif has_gemini_key:
                try:
                    reply = answer(question, source="original")["answer"].strip()
                    unanswerable_total += 1
                    if reply == NOT_FOUND_TEXT:
                        unanswerable_passed += 1
                    else:
                        unanswerable_failed.append({
                            "question": question,
                            "reply": reply,
                        })
                except Exception as exc:
                    unanswerable_errors.append(f"{question} -> {exc}")
            else:
                unanswerable_skipped += 1

    # Print File Hit score
    if file_hit_total > 0:
        file_pct = (file_hit_passed / file_hit_total) * 100
        print(f"File Hit (Top-5): {file_hit_passed}/{file_hit_total} ({file_pct:.1f}%)")
    else:
        print("File Hit (Top-5): No answerable questions found.")

    # Print Answer Hit score
    if answer_hit_total > 0:
        ans_pct = (answer_hit_passed / answer_hit_total) * 100
        print(f"Answer Hit (Top-5): {answer_hit_passed}/{answer_hit_total} ({ans_pct:.1f}%)")
    else:
        print("Answer Hit (Top-5): 0/0 (no questions have answer_keyword yet)")

    # Print Unanswerable score if GEMINI_API_KEY was available
    if unanswerable_total > 0:
        unans_pct = (unanswerable_passed / unanswerable_total) * 100
        print(f"Unanswerable (Exact Refusal): {unanswerable_passed}/{unanswerable_total} ({unans_pct:.1f}%)")
    elif unanswerable_errors:
        print(f"Unanswerable (Exact Refusal): API error on {len(unanswerable_errors)} question(s)")
    elif unanswerable_skipped > 0:
        reason = "skipped by flag" if skip_refusal else "GEMINI_API_KEY not set in .env"
        print(f"Unanswerable (Exact Refusal): Skipped {unanswerable_skipped} questions ({reason})")

    # List questions where Answer Hit failed
    print("\nFailed Answer Hit Questions:")
    if not answer_hit_failed:
        print("None!")
    else:
        for i, item in enumerate(answer_hit_failed, start=1):
            print(f"  {i}. {item['question']}")
            print(
                f"     Expected '{item['keyword']}' in '{item['correct_file']}', "
                f"top 5 files were: {item['top_files']}"
            )

    if unanswerable_failed:
        print("\nFailed Unanswerable Questions:")
        for i, item in enumerate(unanswerable_failed, start=1):
            print(f"  {i}. {item['question']}")
            print(f"     Expected '{NOT_FOUND_TEXT}', got: '{item['reply']}'")

    if unanswerable_errors:
        print("\nGemini API Errors during Unanswerable Check:")
        for err in unanswerable_errors:
            print(f"  - {err}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    skip_flag = "--skip-refusal" in sys.argv[1:] or SKIP_REFUSAL
    chosen_mode = args[0] if args else SEARCH_MODE
    run_evaluation(chosen_mode, skip_refusal=skip_flag)
