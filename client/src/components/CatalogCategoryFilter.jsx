import Icon from "./Icon";

export default function CatalogCategoryFilter({
  categories,
  selectedCategoryId,
  onSelect,
}) {
  const options = [{ id: "", name: "Semua Produk" }, ...categories];

  return (
    <section
      className="catalog-category-section"
      aria-labelledby="catalog-category-title"
    >
      <h2 id="catalog-category-title">Jelajahi kategori</h2>

      <div className="catalog-category-grid">
        {options.map((category) => {
          const isSelected = selectedCategoryId === category.id;

          return (
            <button
              type="button"
              key={category.id}
              className={[
                "catalog-category-card",
                `catalog-${category.className || "category-other"}`,
                isSelected ? "is-selected" : "",
              ].join(" ")}
              aria-pressed={isSelected}
              onClick={() => onSelect(category.id)}
            >
              <div className="catalog-category-content">
                {!category.id && <small>Katalog lengkap</small>}

                <strong>{category.name}</strong>
              </div>

              {category.image ? (
                <img
                  className="catalog-category-image"
                  src={category.image}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span className="catalog-category-art" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              )}

              <span className="catalog-category-icon">
                <Icon name={isSelected ? "check" : "diagonal"} size={16} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
