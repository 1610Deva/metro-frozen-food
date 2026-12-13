"""Susun snapshot AI dari API publik website (server/), tanpa mengubah web."""
import httpx
from tools.sync_web_data import derive


def _pages(client, path):
    page = 1
    while True:
        r = client.get(path, params={"page": page, "limit": 60})  # 60 = batas maksimum server
        r.raise_for_status()
        body = r.json()
        yield from body["data"]
        if page >= body["meta"]["totalPages"]:
            return
        page += 1


def _data(client, path):
    r = client.get(path)
    r.raise_for_status()
    return r.json()["data"]


def fetch_snapshot(base_url, transport=None):
    with httpx.Client(base_url=base_url.rstrip("/"), timeout=5, transport=transport) as client:
        categories = _data(client, "/categories")
        products = []
        for p in _pages(client, "/products"):
            category = p["category"]
            extra = derive(p["name"], category["name"], p.get("weightGram"))
            extra["brand"] = p.get("brand") or extra["brand"]
            products.append({
                "id": p["id"], "sku": p["sku"], "category_id": category["id"], "name": p["name"],
                "description": p.get("description") or f"Kategori {category['name']}.",
                "price": int(float(p["price"])), "is_active": True, **extra,
            })
        branches, stock = [], []
        for b in _data(client, "/branches"):
            branches.append({**b, "latitude": float(b["latitude"]), "longitude": float(b["longitude"]),
                             "is_active": True, "is_dummy": b["code"].startswith("DEMO-")})
            stock += [{"branch_id": b["id"], "product_id": p["id"], "stock_quantity": p["stockQuantity"]}
                      for p in _pages(client, f"/branches/{b['id']}/products")]
    return {"categories": categories, "products": products, "branches": branches, "branch_stock": stock}
