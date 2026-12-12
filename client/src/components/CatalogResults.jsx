import { useEffect, useState } from "react";
import { getProducts } from "../services/product.service";
import CatalogProductCard from "./CatalogProductCard";
import DataState from "./DataState";

const PAGE_SIZE = 8;

export default function CatalogResults({
  categoryId,
  search = "",
  sort = "newest",
  onClearFilters,
}) {
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  const hasFilters = Boolean(categoryId || search);

  const hasMore = Boolean(meta && meta.page < meta.totalPages);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const result = await getProducts({
          page,
          limit: PAGE_SIZE,
          sort,
          categoryId,
          search,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setProducts((previousProducts) => {
          const combinedProducts =
            page === 1 ? result.data : [...previousProducts, ...result.data];

          return Array.from(
            new Map(
              combinedProducts.map((product) => [product.id, product]),
            ).values(),
          );
        });

        setMeta(result.meta);
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setError(error.message || "Gagal memuat katalog produk.");

        setStatus("error");
      }
    }

    loadProducts();

    return () => controller.abort();
  }, [page, sort, categoryId, search, requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");

    setRequestVersion((version) => version + 1);
  }

  function loadMore() {
    if (status !== "success" || !hasMore) {
      return;
    }

    setStatus("loading");
    setError("");
    setPage(meta.page + 1);
  }

  // Initial loading state
  if (products.length === 0 && status === "loading") {
    return (
      <DataState
        status="loading"
        variant="products"
        count={PAGE_SIZE}
        title="Memuat katalog produk..."
      />
    );
  }

  // Initial error state
  if (products.length === 0 && status === "error") {
    return (
      <DataState
        status="error"
        title="Katalog gagal dimuat"
        message={error}
        actionLabel="Coba lagi"
        onAction={retry}
      />
    );
  }

  // Empty state
  if (products.length === 0) {
    return (
      <DataState
        status="empty"
        icon={hasFilters ? "search" : "box"}
        title={
          hasFilters
            ? "Belum ada produk yang cocok"
            : "Belum ada produk tersedia"
        }
        message={
          hasFilters
            ? "Coba kata kunci atau kategori lainnya."
            : "Silakan kembali lagi nanti."
        }
        actionLabel={hasFilters ? "Reset filter" : undefined}
        onAction={hasFilters ? onClearFilters : undefined}
      />
    );
  }

  return (
    <>
      <p className="catalog-results-count" role="status">
        {products.length} dari {meta.total} produk ditampilkan
        {status === "loading" && (
          <span className="catalog-loading-message">
            {" · Memuat produk berikutnya..."}
          </span>
        )}
      </p>

      <div className="product-grid">
        {products.map((product) => (
          <CatalogProductCard key={product.id} product={product} />
        ))}
      </div>

      <div className="catalog-load-more">
        {status === "error" ? (
          <div className="catalog-load-more-error" role="alert">
            <p>Gagal memuat produk berikutnya.</p>

            <span>{error}</span>

            <button
              type="button"
              className="button button-secondary"
              onClick={retry}
            >
              Coba lagi
            </button>
          </div>
        ) : status === "loading" ? (
          <button
            type="button"
            className="button button-primary catalog-load-more-button"
            disabled
            aria-busy="true"
          >
            <span className="catalog-load-more-spinner" aria-hidden="true" />
            Memuat produk...
          </button>
        ) : hasMore ? (
          <button
            type="button"
            className="button button-primary catalog-load-more-button"
            onClick={loadMore}
          >
            Muat Lebih Banyak
            <span aria-hidden="true">↓</span>
          </button>
        ) : (
          <p className="catalog-load-more-complete">
            {products.length === meta.total
              ? "Semua produk telah ditampilkan."
              : "Seluruh halaman produk telah dimuat."}
          </p>
        )}
      </div>
    </>
  );
}
