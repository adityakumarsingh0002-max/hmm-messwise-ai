import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = Path("/tmp/messwise.db") if os.getenv("VERCEL") else (BASE_DIR / "messwise.db")

_raw_db_url = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH}")
if _raw_db_url.startswith("postgres://"):
    _raw_db_url = _raw_db_url.replace("postgres://", "postgresql://", 1)
DATABASE_URL = _raw_db_url
JWT_SECRET = os.getenv("JWT_SECRET", "messwise-dev-secret-change-in-production-2026")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,https://hmm-messwise-ai-frontend-idt20.vercel.app,https://hmm-messwise-ai-frontend-git-main-idt20.vercel.app",
    ).split(",")
    if origin.strip()
]
