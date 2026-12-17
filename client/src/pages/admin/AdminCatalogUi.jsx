import { useId, useState } from "react";
import { AdminButton, AdminEmptyState, AdminPanel, AdminPanelHeader, AdminSkeleton, AdminStatus } from "./AdminUi";
import Icon from "../../components/Icon";

const summaryNumber = new Intl.NumberFormat("id-ID");

export function CatalogSummary({ title, request, metrics }) {
  return <AdminPanel className="admin-catalog-summary" aria-label={title}>
    <AdminPanelHeader title={title} />
    {request.loading ? <AdminSkeleton rows={1} label={`Memuat ${title}`} /> :
      request.error ? <p className="admin-catalog-summary__unavailable">Ringkasan belum tersedia.</p> :
      <dl className="admin-catalog-metrics">
        {metrics.map(({ label, icon, value, attention }) => <div key={label} data-attention={attention || undefined}>
          <dt><span className="admin-catalog-metric-icon"><Icon name={icon} size={18} /></span>{label}</dt>
          <dd>{value == null ? "—" : summaryNumber.format(value)}</dd>
        </div>)}
      </dl>}
  </AdminPanel>;
}

export function CatalogField({ label, name, error, children, ...props }) {
  const id = useId();
  const attrs = { id, name, "aria-invalid": Boolean(error), "aria-describedby": error ? id + "-error" : undefined };
  return <div className="admin-catalog-field" data-admin-field={name}>
    <label htmlFor={id}>{label}</label>
    {children ? children(attrs) : <input {...attrs} {...props} />}
    {error && <small id={id + "-error"}>{error}</small>}
  </div>;
}

export function ListFeedback({ request, empty, children }) {
  if (request.loading) return <AdminSkeleton rows={5} label="Memuat data katalog admin" />;
  if (request.error) return <AdminEmptyState title="Data gagal dimuat" message={request.error.message}
    action={<AdminButton onClick={request.reload}>Coba lagi</AdminButton>} />;
  if (empty) return <AdminEmptyState title="Tidak ada hasil" message="Ubah pencarian atau filter." />;
  return children;
}

export function CatalogCounts({ summary, label }) {
  if (!summary) return null;
  return <section className="admin-branch-metrics" aria-label={`Ringkasan ${label}`}>
    {[[`Total ${label}`, summary.total, "box"], ["Aktif", summary.active, "check"], ["Nonaktif", summary.inactive, "close"]].map(([title, value, icon]) => (
      <article key={title} className="admin-branch-metric admin-catalog-count">
        <span className="admin-catalog-count-icon"><Icon name={icon} size={20} /></span>
        <div><span>{title}</span><strong>{value}</strong></div>
      </article>
    ))}
  </section>;
}

export function CatalogPagination({ meta, onPage }) {
  if (!meta || (meta.totalPages <= 1 && meta.page === 1)) return null;
  return <nav className="admin-catalog-inline admin-catalog-pages" aria-label="Halaman hasil">
    <AdminButton disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Sebelumnya</AdminButton>
    <span>Halaman {meta.page} · {meta.total} hasil</span>
    <AdminButton disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Berikutnya</AdminButton>
  </nav>;
}

export function CatalogSearch({ onSearch, placeholder, children }) {
  const [draft, setDraft] = useState("");
  return <div className="admin-catalog-filters">
    <form className="admin-catalog-inline" onSubmit={(event) => { event.preventDefault(); onSearch(draft.trim()); }}>
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={draft} maxLength={100}
        onChange={(event) => setDraft(event.target.value)} />
      <AdminButton type="submit">Cari</AdminButton>
    </form>
    {children}
  </div>;
}

export function StatusFilter({ value, onChange }) {
  return <CatalogField label="Status" name="status">{(attrs) =>
    <select {...attrs} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="all">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option>
    </select>}
  </CatalogField>;
}

export function ActiveBadge({ active }) {
  return <AdminStatus variant={active ? "success" : "neutral"}>{active ? "Aktif" : "Nonaktif"}</AdminStatus>;
}

export function ResultNotice({ notice }) {
  return notice && <p className="admin-catalog-notice" data-error={notice.error || undefined}
    role={notice.error ? "alert" : "status"}>{notice.message}</p>;
}
