import "./Loading.css";

// Use announce={false} when the surrounding live region already describes the operation.
export default function Loading({ variant = "page", message, announce = true }) {
  return (
    <span className={`metro-loading metro-loading--${variant}`}
      role={announce ? "status" : undefined}
      aria-hidden={!announce && !message ? true : undefined}>
      <span className="metro-loading__ring" aria-hidden="true" />
      {message || (announce && <span className="sr-only">Memuat…</span>)}
    </span>
  );
}
