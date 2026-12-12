import { useEffect, useState } from "react";
import { getProducts } from "../services/product.service";
import CatalogProductCard from "./CatalogProductCard";
import DataState from "./DataState";

export default function HomeProductGrid({
  search = "",
  categoryId,
  onClearFilters,
}) {
  const [page, setPage] = useState(1);
  const [requestVersion, setRequestVersion] = useState(0);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  const hasFilter = Boolean(search.trim() || categoryId);
  const limit = hasFilter ? 12 : 4;

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const result = await getProducts({
          search,
          categoryId,
          page,
          limit,
          sort: "name_asc",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setProducts(result.data);
        setMeta(result.meta);
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setError(error.message || "Gagal memuat produk.");

        setStatus("error");
      }
    }

    loadProducts();

    return () => controller.abort();
  }, [search, categoryId, page, limit, requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  function changePage(nextPage) {
    if (
      nextPage < 1 ||
      nextPage > (meta?.totalPages ?? 1) ||
      nextPage === page
    ) {
      return;
    }

    setStatus("loading");
    setError("");
    setPage(nextPage);

    document.getElementById("produk")?.scrollIntoView({ behavior: "smooth" });
  }

  if (status === "loading") {
    return (
      <DataState
        status="loading"
        variant="products"
        count={limit}
        title="Memuat produk..."
      />
    );
  }

  if (status === "error") {
    return (
      <DataState
        status="error"
        title="Produk gagal dimuat"
        message={error}
        actionLabel="Coba lagi"
        onAction={retry}
      />
    );
  }

  if (products.length === 0) {
    return (
      <DataState
        status="empty"
        icon={hasFilter ? "search" : "box"}
        title={
          hasFilter
            ? "Belum ada produk yang cocok"
            : "Belum ada produk tersedia"
        }
        message={
          hasFilter
            ? "Coba kata kunci atau kategori lainnya."
            : "Silakan kembali lagi nanti."
        }
        actionLabel={hasFilter ? "Lihat semua pilihan" : undefined}
        onAction={hasFilter ? onClearFilters : undefined}
      />
    );
  }

  return (
    <>
      {hasFilter && (
        <p className="catalog-result-count" role="status">
          Menampilkan {products.length} dari {meta.total} produk
        </p>
      )}

      <div className="product-grid">
        {products.map((product) => (
          <CatalogProductCard product={product} key={product.id} />
        ))}
      </div>

      {hasFilter && meta.totalPages > 1 && (
        <nav className="catalog-pagination" aria-label="Halaman produk">
          <button
            type="button"
            className="button button-secondary"
            disabled={page === 1}
            onClick={() => changePage(page - 1)}
          >
            Sebelumnya
          </button>

          <span>
            {page} / {meta.totalPages}
          </span>

          <button
            type="button"
            className="button button-secondary"
            disabled={page === meta.totalPages}
            onClick={() => changePage(page + 1)}
          >
            Selanjutnya
          </button>
        </nav>
      )}
    </>
  );
}
