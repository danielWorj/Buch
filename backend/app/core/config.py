from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration lue dans les variables d'environnement (voir .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "dev"
    database_url: str = "postgresql+asyncpg://annalia:annalia@db:5432/annalia"
    redis_url: str = "redis://redis:6379/0"

    secret_key: str = "change-me-in-production"
    jwt_expire_hours: int = 12
    cookie_secure: bool = False

    upload_dir: str = "/data/uploads"
    max_file_mb: int = 10
    max_total_mb: int = 25

    propositions_par_jour: int = 10
    login_essais_max: int = 10
    matricule_regex: str = r"^\d{2}[A-Za-z]\d{3,6}$"

    cache_ttl_seconds: int = 300

    superadmin_matricule: str | None = None
    superadmin_code: str | None = None
    superadmin_nom: str = "Super administrateur"

    seed_demo: bool = False


settings = Settings()
