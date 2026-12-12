import { useEffect, useState } from "react";
import { getCategories } from "../services/category.service";
import { adaptCategory } from "../utils/catalog.adapter";
import Icon from "./Icon";
import DataState from "./DataState";

export default function CategoryGrid({ onSelect, selectedCategoryId }) {
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      try {
        const data = await getCategories({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setCategories(data.map(adaptCategory));
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setError(error.message || "Gagal memuat kategori.");

        setStatus("error");
      }
    }

    loadCategories();

    return () => controller.abort();
  }, [requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  if (status === "loading") {
    return (
      <DataState
        status="loading"
        variant="categories"
        count={7}
        title="Memuat kategori..."
      />
    );
  }

  if (status === "error") {
    return (
      <DataState
        status="error"
        title="Kategori gagal dimuat"
        message={error}
        actionLabel="Coba lagi"
        onAction={retry}
      />
    );
  }

  if (categories.length === 0) {
    return (
      <DataState
        status="empty"
        title="Belum ada kategori"
        message="Kategori produk belum tersedia."
      />
    );
  }

  return (
    <div className="category-grid category-grid--dynamic">
      {categories.map((category) => (
        <button
          type="button"
          key={category.id}
          className={`category-card ${category.className}`}
          aria-label={`Lihat produk ${category.name}`}
          aria-pressed={selectedCategoryId === category.id}
          onClick={() => onSelect(category)}
        >
          <span className="category-content">
            <strong>{category.name}</strong>

            <span className="category-description">{category.description}</span>
          </span>

          {category.image ? (
            <img src={category.image} alt="" loading="lazy" />
          ) : (
            <span className="other-art" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          )}

          <span className="category-arrow">
            <Icon name="diagonal" size={17} />
          </span>
        </button>
      ))}
    </div>
  );
}
