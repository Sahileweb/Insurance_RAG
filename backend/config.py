import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BASE_DIR / ".env"

load_dotenv(ENV_FILE)

# Display names and policy titles for the 8 original PDFs in data/pdfs/
ORIGINAL_POLICY_CATALOG: dict[str, tuple[str, str]] = {
    "hdfcergo_optimasecure_wording.pdf": ("HDFC ERGO", "Optima Secure (Policy Wording)"),
    "icicilombard_completehealth_wording.pdf": ("ICICI Lombard", "Complete Health (Policy Wording)"),
    "lic_techterm_brochure.pdf": ("LIC", "Tech-Term (Brochure)"),
    "maxlife_smartsecure_brochure.pdf": ("Max Life", "Smart Secure (Brochure)"),
    "sbilife_eshield_brochure.pdf": ("SBI Life", "eShield (Brochure)"),
    "sbilife_saral swadhan_supreme_brochure.pdf": ("SBI Life", "Saral Swadhan Supreme (Brochure)"),
    "starhealth_comprehensive_wording.pdf": ("Star Health", "Comprehensive (Policy Wording)"),
    "tataaig_medicare_wording.pdf": ("Tata AIG", "Medicare (Policy Wording)"),
}


def get_database_url() -> str | None:
    """Read and normalize DATABASE_URL from .env for SQLAlchemy + psycopg."""
    load_dotenv(ENV_FILE, override=True)
    raw = (os.getenv("DATABASE_URL") or "").strip()
    if not raw:
        return None
    if raw.startswith("postgres://"):
        return "postgresql+psycopg://" + raw[len("postgres://"):]
    if raw.startswith("postgresql://"):
        return "postgresql+psycopg://" + raw[len("postgresql://"):]
    return raw


def get_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]
