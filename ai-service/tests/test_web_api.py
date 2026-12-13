"""Kontrak dengan API website: bentuk balasan mengikuti server/src/modules."""
import httpx
import pytest

from app import repository
from app.assistant import service
from app.config import settings
from app.web_api import fetch_snapshot

PRODUCT = {"id": "p-1", "sku": "NUG-1", "name": "Fiesta Nugget 500gr", "description": None, "price": 30000,
           "imageUrl": None, "weightGram": 500, "brand": None, "category": {"id": "c-1", "name": "Olahan siap masak"}}
BRANCH = {"id": "b-1", "code": "MTR-001", "name": "Metro Utama", "address": "x", "latitude": -7.25, "longitude": 112.65}


def handler(request):
    path = request.url.path
    page = int(request.url.params.get("page", 1))
    if path == "/api/categories":
        return httpx.Response(200, json={"success": True, "data": [PRODUCT["category"]]})
    if path == "/api/branches":
        return httpx.Response(200, json={"success": True, "data": [BRANCH]})
    rows = [PRODUCT, {**PRODUCT, "id": "p-2", "sku": "NUG-2", "name": "Champ Nugget 250gr"}]
    if path == "/api/branches/b-1/products":
        rows = [{**r, "stockQuantity": 7} for r in rows]
    return httpx.Response(200, json={"success": True, "data": [rows[page - 1]], "meta": {"totalPages": 2}})


def test_snapshot_reads_all_pages_and_keeps_db_ids():
    data = fetch_snapshot("http://web/api", httpx.MockTransport(handler))
    assert [p["id"] for p in data["products"]] == ["p-1", "p-2"]
    assert data["products"][0]["is_lauk"] and data["products"][0]["brand"] == "fiesta"
    assert repository.Catalog(data).stock("b-1", "p-2") == 7


def test_chat_uses_web_products(monkeypatch):
    data = fetch_snapshot("http://web/api", httpx.MockTransport(handler))
    monkeypatch.setattr(settings, "backend_snapshot_url", "")
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(repository, "load_catalog", lambda: repository.Catalog(data))
    reply = service.chat("harga nugget berapa", branch_id="b-1")
    assert set(reply["products"]) == {"p-1", "p-2"}


def test_web_down_raises_instead_of_dummy(monkeypatch):
    monkeypatch.setattr(settings, "backend_snapshot_url", "")
    monkeypatch.setattr(settings, "web_api_url", "http://127.0.0.1:9/api")
    monkeypatch.setitem(repository._cache, "data", None)
    with pytest.raises(repository.DataUnavailable):
        repository.load_catalog()
