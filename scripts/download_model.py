import os
from pathlib import Path
from fastembed import TextEmbedding

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_NAME = "BAAI/bge-small-en-v1.5"
FASTEMBED_CACHE_DIR = os.getenv("FASTEMBED_CACHE_DIR", str(BASE_DIR / ".fastembed_cache"))


def main() -> None:
    Path(FASTEMBED_CACHE_DIR).mkdir(parents=True, exist_ok=True)
    TextEmbedding(model_name=MODEL_NAME, cache_dir=FASTEMBED_CACHE_DIR)
    print(f"Downloaded {MODEL_NAME} to {FASTEMBED_CACHE_DIR}")


if __name__ == "__main__":
    main()
