"""Pytest fixtures for VibeSync."""

from pathlib import Path

import pytest

from backend.db import Database


@pytest.fixture()
def temp_db(tmp_path: Path) -> Database:
    """Return an initialized temporary SQLite Database."""
    db = Database(tmp_path / "test_vibesync.db")
    db.init_db()
    return db
