import json
from pathlib import Path

# Project folders and output file path
BASE_DIR = Path(__file__).resolve().parent.parent
PDF_DIR = BASE_DIR / "data" / "pdfs"
OUTPUT_FILE = BASE_DIR / "data" / "pages.json"


def clean_text(text: str) -> str:
    """Remove extra spaces and blank lines from page text."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return "\n".join(lines)


def extract_pdf_pages(pdf_path: Path, company: str | None = None) -> list[dict]:
    """Extract cleaned non-empty page records from a single PDF file."""
    import fitz  # Lazy-import PyMuPDF only when parsing/uploading PDFs

    resolved_company = company or pdf_path.stem.split("_")[0]
    pages_data = []
    doc = fitz.open(pdf_path)
    try:
        for page_num, page in enumerate(doc, start=1):
            text = clean_text(page.get_text("text"))
            if not text:
                continue  # Skip empty pages

            pages_data.append({
                "file_name": pdf_path.name,
                "company": resolved_company,
                "page_number": page_num,
                "text": text,
            })
    finally:
        doc.close()

    return pages_data


def parse_pdfs() -> None:
    pdf_files = sorted(PDF_DIR.glob("*.pdf"))
    pages_data = []
    empty_pdfs = []

    for pdf_path in pdf_files:
        # Get company name from the first part of "company_product_type.pdf"
        company = pdf_path.stem.split("_")[0]
        file_pages = extract_pdf_pages(pdf_path, company=company)
        pages_data.extend(file_pages)

        if not file_pages:
            empty_pdfs.append(pdf_path.name)

    # Save all extracted pages into data/pages.json
    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(pages_data, f, indent=2, ensure_ascii=False)

    print(f"Documents read: {len(pdf_files)}")
    print(f"Pages saved: {len(pages_data)}")
    if empty_pdfs:
        print("PDFs with no text (maybe scanned):", ", ".join(empty_pdfs))
    else:
        print("PDFs with no text (maybe scanned): None")


if __name__ == "__main__":
    parse_pdfs()
