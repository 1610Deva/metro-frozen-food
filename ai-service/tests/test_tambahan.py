"""Tes untuk data website, router model, dan bot Telegram."""
import json

import pytest

import telegram_bot
from app import branches, repository
from app.assistant import ml_intent, router, service
from app.config import BASE, settings
from tools import sync_web_data


@pytest.fixture(autouse=True)
def web_data(monkeypatch):
    for k, v in dict(routing_provider="haversine", gemini_api_key="", backend_snapshot_url="",
                     catalog_dir=BASE / "data" / "web", intent_mode="hybrid").items():
        monkeypatch.setattr(settings, k, v)
    telegram_bot.sessions.clear()


def test_web_catalog_matches_server_data(tmp_path):
    if not sync_web_data.SERVER.exists():
        pytest.skip("folder server tidak ada")
    sync_web_data.build(out=tmp_path)
    for f in tmp_path.glob("*.json"):
        assert f.read_text(encoding="utf-8") == (BASE / "data" / "web" / f.name).read_text(encoding="utf-8"), f.name
    source = json.loads((sync_web_data.SERVER / "metro-demo-products.json").read_text(encoding="utf-8"))
    assert {p["sku"]: p["price"] for p in repository.load_catalog().products} == {p["sku"]: p["price"] for p in source["products"]}


def test_sku_and_branch_code_are_accepted():
    catalog = repository.load_catalog()
    sku = catalog.products[0]["sku"]
    out = branches.recommend(catalog, -7.2545, 112.6515, [{"product_id": sku, "quantity": 1}])
    assert out["branches"][0]["name"].endswith("Cabang Utama")
    assert catalog.branch("MTR-001")["code"] == "MTR-001"


def test_budget_plan_works_on_web_catalog():
    reply = service.chat("budget 50 ribu buat 3 hari")
    assert reply["plan"]["options"] and reply["plan"]["options"][0]["total"] <= 50000
    assert len(reply["product_skus"]) == len(reply["products"])


def test_model_covers_every_intent():
    assert len(ml_intent.model().classes_) == 7


@pytest.mark.parametrize("guess,confidence,expected", [("resep", 0.9, "resep"), ("resep", 0.2, "lainnya")])
def test_router_uses_model_only_when_confident(guess, confidence, expected):
    assert router.classify("xyz qwerty", predict=lambda _: (guess, confidence))[0] == expected


def test_model_cannot_override_escalation_rule():
    assert router.classify("produk yang saya terima rusak", predict=lambda _: ("sapaan", 0.99))[0] == "eskalasi_owner"


def test_telegram_handles_text_location_and_junk():
    chat = {"chat": {"id": 1}}
    assert "Asisten Metro" in telegram_bot.handle({**chat, "text": "/start"})
    telegram_bot.handle({**chat, "location": {"latitude": -7.25, "longitude": 112.65}})
    assert telegram_bot.sessions[1]["location"] == (-7.25, 112.65)
    assert "Total" in telegram_bot.handle({**chat, "text": "budget 50 ribu buat 2 hari"})
    assert "hanya bisa membaca" in telegram_bot.handle({**chat, "sticker": {}})
    assert "terlalu panjang" in telegram_bot.handle({**chat, "text": "a" * 501})


def test_gemini_quota_error_still_answers(monkeypatch):
    import httpx
    monkeypatch.setattr(settings, "gemini_api_key", "kunci-palsu")
    monkeypatch.setattr(httpx, "post", lambda url, **kw: httpx.Response(429, request=httpx.Request("POST", url)))
    reply = service.chat("toko buka jam berapa")
    assert "07.00" in reply["answer"] and not reply["used_llm"]
