import Icon from "./Icon";

export default function DataState({
  status,
  title,
  message,
  variant = "products",
  count = 4,
  icon = "box",
  actionLabel,
  onAction,
}) {
  const compact = variant === "compact";

  if (status === "loading") {
    const gridClass =
      variant === "categories"
        ? "category-grid category-grid--dynamic"
        : variant === "compact"
          ? "feedback-skeleton-list"
          : "product-grid";

    return (
      <div
        className={`data-loading data-loading--${variant}`}
        role="status"
        aria-busy="true"
      >
        <p className="data-loading-label">{title || "Memuat data..."}</p>

        <div className={gridClass} aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div
              className={`feedback-skeleton feedback-skeleton--${variant}`}
              key={index}
            >
              {variant === "products" && (
                <div className="skeleton-block skeleton-picture" />
              )}

              <div className="skeleton-block skeleton-line skeleton-short" />
              <div className="skeleton-block skeleton-line" />

              {!compact && (
                <div className="skeleton-block skeleton-line skeleton-medium" />
              )}

              {variant === "products" && (
                <div className="skeleton-block skeleton-button" />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (status !== "error" && status !== "empty") {
    return null;
  }

  return (
    <div
      className={
        compact
          ? "data-feedback data-feedback--compact"
          : "empty-products data-feedback"
      }
      role={status === "error" ? "alert" : "status"}
    >
      {!compact && (
        <div className="data-feedback-icon">
          <Icon name={icon} size={28} />
        </div>
      )}

      {compact ? <strong>{title}</strong> : <h3>{title}</h3>}

      {message && <p>{message}</p>}

      {actionLabel && onAction && (
        <button
          type="button"
          className={
            compact ? "branch-directory-retry" : "button button-secondary"
          }
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
