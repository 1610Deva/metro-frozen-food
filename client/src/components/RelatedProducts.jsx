import { useEffect, useState } from "react";
import { Link } from "react-router";

import CatalogProductCard from "./CatalogProductCard";
import DataState from "./DataState";
import Icon from "./Icon";

import { getProducts } from "../services/product.service";
import { buildCatalogPath } from "../utils/catalog-query";

const RELATED_PRODUCT_LIMIT = 4;

export default function RelatedProducts({
  productId,
  categoryId,
  categoryName,
}) {
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (!categoryId) return;

    const controller = new AbortController();

    async function loadRelatedProducts() {
      try {
        const result = await getProducts({
          categoryId,
          page: 1,
          limit: RELATED_PRODUCT_LIMIT + 1,
          sort: "name_asc",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const relatedProducts = result.data
          .filter((product) => product.id !== productId)
          .slice(0, RELATED_PRODUCT_LIMIT);

        setProducts(relatedProducts);
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setError(error.message || "Gagal memuat produk terkait.");

        setStatus("error");
      }
    }

    loadRelatedProducts();

    return () => controller.abort();
  }, [productId, categoryId, requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  if (!categoryId) {
    return null;
  }

  return (
    <section className="detail-related" aria-labelledby="related-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">02 / Lengkapi belanja</p>

          <h2 id="related-title">Produk Terkait</h2>

          <p>
            Pilihan produk lainnya dari kategori {categoryName || "yang sama"}.
          </p>
        </div>

        <Link className="section-link" to={buildCatalogPath({ categoryId })}>
          Lihat semua produk
          <Icon name="diagonal" size={15} />
        </Link>
      </div>

      {status === "loading" ? (
        <DataState
          status="loading"
          variant="products"
          count={RELATED_PRODUCT_LIMIT}
          title="Memuat produk terkait..."
        />
      ) : status === "error" ? (
        <DataState
          status="error"
          title="Produk terkait gagal dimuat"
          message={error}
          actionLabel="Coba lagi"
          onAction={retry}
        />
      ) : products.length === 0 ? (
        <div className="detail-related-empty">
          <DataState
            status="empty"
            title="Belum ada produk terkait"
            message="Belum ada produk lainnya dalam kategori ini."
          />

          <Link to="/catalog" className="button button-secondary">
            Jelajahi Produk Lain
            <Icon name="arrow" size={16} />
          </Link>
        </div>
      ) : (
        <div className="product-grid detail-related-grid">
          {products.map((product) => (
            <CatalogProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
