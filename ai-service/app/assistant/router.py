"""Gabungan aturan + model terlatih.

1. Aturan eskalasi dan sapaan tetap deterministik (keputusan penting tidak diserahkan ke model).
2. Selebihnya dipakai model intent terlatih bila yakin (>= THRESHOLD), kalau ragu pakai aturan.
"""
from ..config import settings
from . import intent as I, ml_intent

THRESHOLD = 0.5  # dipilih lewat cross-validation, lihat eval/evaluate.py


def classify(message, products=(), bulk_pack_threshold=20, bulk_budget_threshold=1_000_000, threshold=THRESHOLD, predict=None):
    kind, reason = I.classify(message, products, bulk_pack_threshold, bulk_budget_threshold)
    if settings.intent_mode == "rules" or kind in ("eskalasi_owner", "sapaan"):
        return kind, reason
    guess, confidence = (predict or ml_intent.predict)(message)
    if confidence < threshold:
        return kind, reason
    if guess == "eskalasi_owner":
        return guess, "tidak_terjawab"  # model boleh meneruskan ke owner, tidak boleh membatalkannya
    return guess, None
