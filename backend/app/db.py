"""PostgreSQL access for SL Monitor. DATABASE_URL must be configured in deployment."""
import os
from contextlib import contextmanager
import psycopg
from psycopg.rows import dict_row

def database_configured() -> bool:
    return bool(os.getenv("DATABASE_URL"))

@contextmanager
def connection():
    url=os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL não configurada.")
    with psycopg.connect(url, row_factory=dict_row, connect_timeout=8) as conn:
        yield conn
