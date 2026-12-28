import os

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@localhost:5432/test")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-at-least-32-characters-long")
os.environ.setdefault("HASH_PEPPER", "test-hash-pepper-key-at-least-32-characters-long")
os.environ.setdefault("RATE_LIMIT_ENABLED", "false")