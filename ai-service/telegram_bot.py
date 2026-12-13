"""Bot Telegram untuk Asisten Metro (long polling, tanpa server publik).

1. Buat bot di @BotFather, isi TELEGRAM_BOT_TOKEN di .env
2. Jalankan:  python telegram_bot.py
Kirim lokasi (ikon klip > Location) supaya stok disesuaikan dengan cabang terdekat.
"""
import logging
import time

import httpx

from app import repository
from app.assistant import service
from app.config import settings

log = logging.getLogger("telegram")
sessions = {}  # chat_id -> {"context": {}, "location": (lat, lon)}; hilang saat bot dimatikan
WELCOME = ("Halo Kak! Saya Asisten Metro. Tanya harga, stok, resep, atau sebutkan budget belanja. "
           "Kirim lokasi supaya stok dicek di cabang terdekat.")


def handle(message):
    """Satu pesan Telegram -> teks balasan."""
    chat_id = message["chat"]["id"]
    session = sessions.setdefault(chat_id, {"context": {}, "location": (None, None)})
    if "location" in message:
        session["location"] = (message["location"]["latitude"], message["location"]["longitude"])
        return "Lokasi diterima. Silakan tanya produk atau sebutkan budgetnya, Kak."
    text = (message.get("text") or "").strip()
    if not text:
        return "Saat ini saya hanya bisa membaca teks dan lokasi, Kak."
    if text.startswith("/start"):
        return WELCOME
    if len(text) > 500:
        return "Pesannya terlalu panjang, Kak. Maksimal 500 karakter."
    try:
        reply = service.chat(text, session["context"], None, *session["location"])
    except repository.DataUnavailable:
        return "Data toko sedang tidak tersedia. Coba lagi sebentar ya, Kak."
    except Exception:
        log.exception("gagal memproses pesan")
        return "Maaf, sedang ada gangguan. Coba lagi ya, Kak."
    session["context"] = reply["context"]
    url = (reply.get("handoff") or {}).get("url")
    return reply["answer"] + (f"\n{url}" if url else "")


def main():
    if not settings.telegram_token:
        raise SystemExit("TELEGRAM_BOT_TOKEN belum diisi di .env")
    api = f"https://api.telegram.org/bot{settings.telegram_token}"
    offset = 0
    with httpx.Client(timeout=40) as client:
        print("Bot berjalan. Ctrl+C untuk berhenti.")
        while True:
            try:
                r = client.get(f"{api}/getUpdates", params={"offset": offset, "timeout": 30})
                r.raise_for_status()
                for update in r.json()["result"]:
                    offset = update["update_id"] + 1
                    message = update.get("message")
                    if message:
                        client.post(f"{api}/sendMessage", json={"chat_id": message["chat"]["id"], "text": handle(message)[:4000]})
            except (httpx.HTTPError, ValueError, KeyError) as e:
                log.warning("Telegram gagal: %s", type(e).__name__)  # URL memuat token, jangan dicetak
                time.sleep(3)


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING)  # level INFO akan mencetak URL berisi token
    main()
