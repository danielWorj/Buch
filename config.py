"""Configuration centrale de l'application.

Charge les variables d'environnement (.env) et expose toutes les constantes
globales : clé API, chemins de stockage, paramètres de chunking et de retrieval.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent

# --- Clés / API ---------------------------------------------------------------
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

# --- Modèle LLM (Groq) --------------------------------------------------------
LLM_MODEL = os.getenv("LLM_MODEL", "llama-3.3-70b-versatile")
LLM_TEMPERATURE = float(os.getenv("LLM_TEMPERATURE", "0.2"))
LLM_MAX_TOKENS = int(os.getenv("LLM_MAX_TOKENS", "2048"))

# --- Embeddings ---------------------------------------------------------------
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")

# --- Stockage -----------------------------------------------------------------
STORAGE_DIR = BASE_DIR / "storage"
UPLOAD_DIR = STORAGE_DIR / "uploads"
CHROMA_DIR = STORAGE_DIR / "chroma"
SQLITE_PATH = STORAGE_DIR / "app.db"
CHROMA_COLLECTION = "documents_chunks"

# --- Chunking -----------------------------------------------------------------
# Cible 500-800 tokens / overlap 50-100 tokens (cf. cahier des charges).
CHUNK_SIZE_TOKENS = int(os.getenv("CHUNK_SIZE_TOKENS", "650"))
CHUNK_OVERLAP_TOKENS = int(os.getenv("CHUNK_OVERLAP_TOKENS", "80"))
# Approximation pour estimer les tokens sans dépendre de tiktoken (~4 char/token).
CHARS_PER_TOKEN = 4

# --- Retrieval ----------------------------------------------------------------
TOP_K = int(os.getenv("TOP_K", "5"))

# --- Upload -------------------------------------------------------------------
ALLOWED_EXTENSIONS = {"pdf", "docx", "txt", "pptx"}
MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", str(50 * 1024 * 1024)))  # 50 Mo

# Création automatique des dossiers de stockage au démarrage.
for _directory in (UPLOAD_DIR, CHROMA_DIR, STORAGE_DIR):
    _directory.mkdir(parents=True, exist_ok=True)
