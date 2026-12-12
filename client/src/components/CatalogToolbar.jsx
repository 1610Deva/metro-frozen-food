import Icon from "./Icon";
import { CATALOG_SORT_OPTIONS } from "../utils/catalog-query";

export default function CatalogToolbar({
  categories,
  categoryStatus,
  selectedCategoryId,
  search,
  onSearch,
  onCategoryChange,
  sort,
  onSortChange,
}) {
  const hasUnknownCategory =
    Boolean(selectedCategoryId) &&
    !categories.some((category) => category.id === selectedCategoryId);

  function submitSearch(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    onSearch(String(formData.get("search") ?? ""));
  }

  return (
    <div className="catalog-toolbar">
      <form
        key={JSON.stringify([search, selectedCategoryId])}
        className="catalog-search"
        role="search"
        onSubmit={submitSearch}
      >
        <button type="submit" aria-label="Cari produk">
          <Icon name="search" size={18} />
        </button>

        <input
          type="search"
          name="search"
          aria-label="Cari nama produk"
          placeholder="Cari nama produk..."
          maxLength={100}
          defaultValue={search}
        />
      </form>

      <select
        className="catalog-select"
        aria-label="Filter kategori"
        value={selectedCategoryId}
        onChange={(event) => onCategoryChange(event.target.value)}
      >
        <option value="">Semua Kategori</option>

        {hasUnknownCategory && (
          <option value={selectedCategoryId} disabled>
            {categoryStatus === "success"
              ? "Kategori tidak tersedia"
              : "Kategori terpilih"}
          </option>
        )}

        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </select>

      <div className="catalog-sort">
        <label htmlFor="catalog-sort">Urutkan:</label>

        <select
          id="catalog-sort"
          className="catalog-select"
          value={sort}
          onChange={(event) => onSortChange(event.target.value)}
        >
          {CATALOG_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
