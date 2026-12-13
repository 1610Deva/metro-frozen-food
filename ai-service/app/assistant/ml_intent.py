"""Model intent terlatih: TF-IDF karakter + Logistic Regression.

Data latih = eval/intent_train.csv (sintetis) + augmentasi templat memakai nama jenis produk
dari katalog website (data hasil pembersihan tim, metrofrozen_clean.csv).
"""
import csv
import random
from functools import lru_cache
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

from .text import normalize

EVAL = Path(__file__).resolve().parents[2] / "eval"
# dipilih lewat cross-validation pada data latih (lihat eval/evaluate.py)
BEST = {"ngram_range": (3, 5), "C": 30}

PRODUK = ["nugget", "sosis", "bakso", "siomay", "dimsum", "dumpling", "otak otak", "fish roll", "cireng", "cilok",
          "pempek", "kornet", "karaage", "katsu", "edamame", "jagung pipil", "tempura", "odeng", "chikuwa", "scallop"]
AKHIRAN = ["", " kak", " min", " dong", " ya"]
ANGKA = ["20rb", "35 ribu", "50k", "75000", "100 ribu", "150rb"]
TEMPLAT = {
    "info_produk": ["harga {p} berapa", "{p} ready gak", "ada {p} kak", "stok {p} masih ada", "jual {p} tidak",
                    "{p} termurah yang mana", "berat {p} berapa gram"],
    "resep": ["resep {p} dong", "{p} enaknya dimasak apa", "cara masak {p}", "ide olahan dari {p}",
              "gimana cara goreng {p}"],
    "rekomendasi_budget": ["budget {a} dapat apa", "punya uang {a} beli apa ya", "saran belanja {a} buat 3 hari",
                           "{a} cukup buat makan berdua gak", "rekomendasi lauk modal {a}"],
    "info_layanan": ["cara pesan gimana", "ongkirnya berapa", "bisa kirim ke rumah", "bisa ambil di toko",
                     "bayarnya pakai apa", "toko buka jam berapa", "pengiriman gabungan itu apa",
                     "cara nyimpan di freezer"],
    "eskalasi_owner": ["mau beli {p} grosir", "{p} yang saya terima rusak", "{p} ini halal gak",
                       "bisa minta diskon {p}", "mau jadi reseller {p}", "pesanan {p} saya belum datang"],
    "sapaan": ["halo kak", "selamat pagi min", "hai admin", "makasih ya", "oke terima kasih", "assalamualaikum kak"],
    "lainnya": ["siapa presiden sekarang", "bantu kerjakan pr matematika", "buatkan puisi", "cuaca besok gimana",
                "rekomendasi film bagus", "cara daftar kuliah", "skor bola semalam", "terjemahkan ke bahasa inggris"],
}


def read_csv(name):
    with open(EVAL / name, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def read(name):
    return [(r["text"], r["intent"]) for r in read_csv(name) if r["text"].strip()]


def augment(per_class=40, seed=42, forbidden=()):
    """Contoh baru per intent. forbidden = kalimat uji yang tidak boleh ikut dilatih."""
    rnd, banned, out = random.Random(seed), {normalize(t) for t in forbidden}, []
    for intent, templates in TEMPLAT.items():
        pool = sorted({t.format(p=p, a=a) + akhir for t in templates for p in PRODUK for a in ANGKA for akhir in AKHIRAN})
        pool = [s for s in pool if normalize(s) not in banned]
        out += [(s, intent) for s in rnd.sample(pool, min(per_class, len(pool)))]
    return out


def build(rows, ngram_range=(3, 5), C=10, estimator=None):
    vec = TfidfVectorizer(preprocessor=normalize, analyzer="char_wb", ngram_range=ngram_range)
    model = make_pipeline(vec, estimator or LogisticRegression(C=C, max_iter=2000, class_weight="balanced"))
    model.fit([t for t, _ in rows], [i for _, i in rows])
    return model


@lru_cache(maxsize=1)
def model():
    held_out = [t for name in ("intent_test.csv", "intent_test_tim.csv") if (EVAL / name).exists() for t, _ in read(name)]
    return build(read("intent_train.csv") + augment(forbidden=held_out), **BEST)


def predict(message):
    """-> (intent, probabilitas)."""
    m = model()
    probs = m.predict_proba([message])[0]
    best = probs.argmax()
    return str(m.classes_[best]), float(probs[best])
