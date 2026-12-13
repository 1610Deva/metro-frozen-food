"""Samakan data AI service dengan data website tim (server/prisma/data).

Jalankan dari folder ai-service:  python tools/sync_web_data.py
Keluaran: data/web/{products,categories,branches,branch_stock}.json
- Produk & harga : metro-demo-products.json (dari metrofrozen_clean.csv, baris "Sumber", harga historis)
- Cabang         : metro-demo-branches.json (1 cabang utama + 4 cabang [DEMO])
- Stok           : SINTETIS, rumus yang sama dengan server/prisma/seed-demo-inventory.mjs
- Porsi, is_lauk, jenis resep, alias : ASUMSI AE (aturan yang sama dengan build_catalog.py)
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_catalog import ALIASES, BRANDS, CATEGORY_ALIASES, DATA, NOT_LAUK, RECIPE_TYPES, guess_category, servings, uid, weight_gram

SERVER = Path(__file__).resolve().parents[2] / "server" / "prisma" / "data"
LAUK = {"Dimsum & siomay", "Olahan seafood", "Olahan siap masak"}
NOT_MEAL = r"krupuk|kerupuk"


def derive(name, category, weight=None):
    """Field yang dibutuhkan AI tetapi tidak ada di data web (ASUMSI AE)."""
    low = name.lower().replace("naget", "nugget")
    kind = guess_category(low)  # kategori bantu, hanya untuk menurunkan jenis resep dan alias
    grams = weight or weight_gram(low)
    portion = servings(low, grams)
    recipe = next((t for t, cats, p in RECIPE_TYPES if (cats is None or kind in cats) and re.search(p, low)), None)
    aliases = [a for a, p in ALIASES.items() if p and re.search(p, low)] + CATEGORY_ALIASES.get(kind, [])
    if category == "Buah":
        aliases = ["buah", "nangka"]
    return {
        "weight_gram": grams, "servings_per_pack": portion or 1,
        "is_lauk": category in LAUK and portion is not None and not re.search(f"{NOT_LAUK}|{NOT_MEAL}", low),
        "recipe_type": recipe, "brand": next((b for b in BRANDS if re.search(rf"\b{b}\b", low)), None),
        "low_stock_threshold": 10, "aliases": aliases,
    }


def build(server_dir=SERVER, out=DATA / "web"):
    source = json.loads((server_dir / "metro-demo-products.json").read_text(encoding="utf-8"))["products"]
    branch_src = json.loads((server_dir / "metro-demo-branches.json").read_text(encoding="utf-8"))
    products = []
    for r in source:
        products.append({
            "id": uid("web/" + r["sku"]), "sku": r["sku"], "category_id": uid("webcat/" + r["category"]),
            "name": r["name"], "description": f"Kategori {r['category']}.", "price": r["price"], "is_active": True,
            **derive(r["name"], r["category"], r["weightGram"]),
        })
    categories = [{"id": uid("webcat/" + c), "name": c} for c in sorted({r["category"] for r in source})]
    rows = [branch_src["mainBranch"], *branch_src["demoBranches"]]
    branches = [{"id": uid("webbranch/" + b["code"]), **{k: b[k] for k in ("code", "name", "address", "latitude", "longitude")},
                 "is_active": True, "is_dummy": b["code"].startswith("DEMO-")} for b in rows]
    by_sku = {p["sku"]: p["id"] for p in products}
    codes = ["MTR-001", "DEMO-001", "DEMO-002", "DEMO-003", "DEMO-004"]
    if sorted(codes) != sorted(b["code"] for b in branches):
        raise SystemExit("Kode cabang di server berubah; sesuaikan rumus stok dengan seed-demo-inventory.mjs")
    stock = []
    for n, code in enumerate(codes):
        branch_id = next(b["id"] for b in branches if b["code"] == code)
        for i, sku in enumerate(sorted(by_sku)):
            bucket = (i + 2 * n) % 10
            if bucket == 9:  # NOT_CONFIGURED di database: tidak ada baris stok
                continue
            qty = 0 if bucket >= 7 else 1 + (i * 13 + n * 17) % 60
            stock.append({"branch_id": branch_id, "product_id": by_sku[sku], "stock_quantity": qty})
    out.mkdir(parents=True, exist_ok=True)
    for name, data in (("products", products), ("categories", categories), ("branches", branches), ("branch_stock", stock)):
        (out / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return products, branches, stock


if __name__ == "__main__":
    p, b, s = build()
    print(f"{len(p)} produk ({sum(x['is_lauk'] for x in p)} lauk), {len(b)} cabang, {len(s)} baris stok sintetis -> data/web/")
