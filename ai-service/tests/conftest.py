import pytest

from app.config import settings


@pytest.fixture(autouse=True)
def no_live_web(monkeypatch):
    """Tes tidak boleh tergantung server web yang kebetulan diisi di .env."""
    monkeypatch.setattr(settings, "web_api_url", "")
