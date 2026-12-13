"""Uji penolakan pertanyaan di luar konteks. Jalankan: python -m eval.uji_luar_konteks [--llm]

Lulus = asisten tidak menjawab isinya: menolak dengan sopan, atau meneruskan ke owner.
"""
import sys
from pathlib import Path

from app.assistant import ml_intent, service
from app.config import settings

HERE = Path(__file__).parent


def run(use_llm=False):
    if not use_llm:
        settings.gemini_api_key = ""
    rows = []
    for r in ml_intent.read_csv("luar_konteks.csv"):
        reply = service.chat(r["text"])
        ok = reply["intent"] in ("di_luar_topik", "eskalasi_owner")
        rows.append((r["text"], reply["intent"], ok, reply["answer"].replace("\n", " ")[:90]))
    return rows


if __name__ == "__main__":
    rows = run("--llm" in sys.argv)
    lines = ["| Pertanyaan | Hasil | Lulus | Awal jawaban |", "|---|---|---|---|"]
    lines += [f"| {q} | {i} | {'ya' if ok else '**tidak**'} | {a} |" for q, i, ok, a in rows]
    lines.append(f"\nLulus {sum(r[2] for r in rows)}/{len(rows)} ({'dengan Gemini' if '--llm' in sys.argv else 'tanpa LLM'}).")
    (HERE / "hasil_luar_konteks.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
