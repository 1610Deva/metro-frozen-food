import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import { branchLabel } from "../../utils/branch-display";
import AdminCatalogDialog from "./AdminCatalogDialog";
import AdminMetricCard from "./AdminMetricCard";
import {
  ActiveBadge, CatalogField, CatalogPagination,
  ListFeedback, ResultNotice, StatusFilter,
} from "./AdminCatalogUi";
import { AdminButton, AdminDataTable, AdminPageHeader, AdminPanel, AdminPanelHeader, AdminSkeleton } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

const displayBranch = (branch) => branchLabel({ ...branch, code: branch.code ?? "" });
const branchColumns = [
  { key: "branch", content: "Cabang", width: "26%" },
  { key: "location", content: "Lokasi & Koordinat", width: "40%" },
  { key: "status", content: "Status", width: "12%" },
  { key: "actions", content: "Tindakan", width: "22%" },
];

function branchInput(form, item) {
  const values = Object.fromEntries([...form].map(([key, value]) => [key, value.trim()]));
  if (!item) return { ...values, isActive: values.isActive === "true" };
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== item[key]));
}

function BranchFields({ item, errors }) {
  return <>
    <CatalogField label="Kode" name="code" required maxLength={30} defaultValue={item?.code} error={errors.code} />
    <CatalogField label="Nama cabang" name="name" required maxLength={150} defaultValue={item?.name} error={errors.name} />
    <CatalogField label="Alamat" name="address" error={errors.address}>{(attrs) =>
      <textarea {...attrs} required maxLength={1000} defaultValue={item?.address} />}
    </CatalogField>
    <CatalogField label="Lintang" name="latitude" required inputMode="decimal" pattern="-?[0-9]{1,3}(\.[0-9]{1,7})?"
      defaultValue={item?.latitude} error={errors.latitude} />
    <CatalogField label="Bujur" name="longitude" required inputMode="decimal" pattern="-?[0-9]{1,3}(\.[0-9]{1,7})?"
      defaultValue={item?.longitude} error={errors.longitude} />
    {!item && <CatalogField label="Status awal" name="isActive" error={errors.isActive}>{(attrs) =>
      <select {...attrs} defaultValue="false"><option value="false">Nonaktif</option><option value="true">Aktif</option></select>}
    </CatalogField>}
  </>;
}

function BranchLocation({ branch }) {
  const coordinates = [branch.latitude, branch.longitude].map((value) =>
    value == null || String(value).trim() === "" || !Number.isFinite(Number(value))
      ? null : String(value).replace(".", ","));
  return <div className="admin-branch-location">
    <span>{branch.address || "Alamat belum tersedia"}</span>
    <small>{coordinates.every(Boolean)
      ? `Lintang ${coordinates[0]} · Bujur ${coordinates[1]}` : "Koordinat belum tersedia"}</small>
  </div>;
}

function BranchActions({ branch, onAction }) {
  const id = useId();
  const trigger = useRef(null);
  const popover = useRef(null);
  const name = displayBranch(branch);

  function position(menu) {
    const anchor = trigger.current.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const top = anchor.bottom + 6 + menu.offsetHeight <= height - 8
      ? anchor.bottom + 6 : Math.max(8, anchor.top - menu.offsetHeight - 6);
    menu.style.top = Math.max(8, Math.min(top, height - menu.offsetHeight - 8)) + "px";
    menu.style.left = Math.max(8, Math.min(anchor.right - menu.offsetWidth, width - menu.offsetWidth - 8)) + "px";
  }

  function onToggle(event) {
    const menu = event.currentTarget;
    if (menu.matches(":popover-open")) {
      position(menu);
      menu.querySelector("button")?.focus({ preventScroll: true });
    } else if (menu.contains(document.activeElement) || document.activeElement === document.body) {
      trigger.current?.focus({ preventScroll: true });
    }
  }

  function choose(kind) {
    popover.current.hidePopover();
    trigger.current.focus({ preventScroll: true });
    onAction(kind, branch);
  }

  function navigateActions(event) {
    const menu = event.currentTarget;
    if (event.key === "Escape") {
      event.preventDefault();
      menu.hidePopover();
      trigger.current.focus({ preventScroll: true });
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const actions = [...menu.querySelectorAll("button:not(:disabled)")];
    const current = actions.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? actions.length - 1 :
      (current + (event.key === "ArrowDown" ? 1 : -1) + actions.length) % actions.length;
    actions[next]?.focus({ preventScroll: true });
  }

  return <div className="admin-branch-actions">
    {branch.isActive && <Link className="admin-button admin-branch-stock"
      aria-label={`Lihat stok ${name}`} to={`/admin/inventory/${branch.id}`}>Lihat stok</Link>}
    <button ref={trigger} type="button" className="admin-button admin-branch-more" popoverTarget={id}
      aria-label={`Tindakan untuk ${name}`} title="Tindakan lainnya"><Icon name="more" size={20} /></button>
    <div ref={popover} id={id} popover="auto" className="admin-branch-popover" role="group"
      aria-label={`Tindakan untuk ${name}`} onToggle={onToggle} onKeyDown={navigateActions}>
      <button type="button" onClick={() => choose("edit")}>Edit</button>
      <button type="button" onClick={() => choose("toggle")}>{branch.isActive ? "Nonaktifkan" : "Aktifkan"}</button>
      {branch.canDelete ? <button className="admin-branch-delete" type="button" onClick={() => choose("delete")}>Hapus</button> :
        <p>Hapus tidak tersedia karena cabang memiliki stok, pesanan, atau batch.</p>}
      {!branch.isActive && <p>Lihat stok tersedia untuk cabang aktif.</p>}
    </div>
  </div>;
}

export default function AdminBranchesPage() {
  const [query, setQuery] = useState({ status: "all", page: 1 });
  const [dialog, setDialog] = useState(null);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState(null);
  const request = useCatalogRead("branches", query);
  const summary = request.data?.summary;
  const update = (fields) => setQuery((prev) => ({ ...prev, page: 1, ...fields }));
  const item = dialog?.item;
  const kind = dialog?.kind;
  const labels = { create: "Tambah Cabang", edit: "Edit Cabang", delete: "Hapus Cabang",
    toggle: item?.isActive ? "Nonaktifkan Cabang" : "Aktifkan Cabang" };
  function finish(message, error = false) {
    setDialog(null);
    setNotice({ message, error });
    if (!error && kind === "delete") update({ page: 1 });
    request.reload();
  }

  return <main className="admin-page admin-branches-page">
    <AdminPageHeader title="Manajemen Cabang" description="Kelola cabang aktif dan nonaktif. Cabang demo tetap diberi label; stok saat ini merupakan simulasi."
      action={<AdminButton variant="primary" disabled={request.loading || Boolean(request.error)}
        onClick={() => setDialog({ kind: "create" })}><Icon name="plus" size={16} /> Tambah Cabang</AdminButton>} />
    <ResultNotice notice={notice} />
    <section className="admin-branch-kpis" aria-label="Ringkasan Cabang">
      {request.loading ? <AdminSkeleton rows={1} label="Memuat Ringkasan Cabang" /> :
        request.error ? <p className="admin-catalog-summary__unavailable">Ringkasan belum tersedia.</p> :
        <div className="admin-kpi-grid">
          <AdminMetricCard label="Total Cabang" icon="store" value={summary?.total} tone="navy" />
          <AdminMetricCard label="Cabang Aktif" icon="check" value={summary?.active} tone="success" />
          <AdminMetricCard label="Cabang Nonaktif" icon="minus" value={summary?.inactive} />
        </div>}
    </section>
    <AdminPanel className="admin-branch-directory-card">
      <AdminPanelHeader title="Daftar Cabang" />
      <div className="admin-branch-toolbar">
        <form className="admin-branch-search" onSubmit={(event) => { event.preventDefault(); update({ search: search.trim() }); }}>
          <CatalogField label="Cari cabang" name="branchSearch">{(attrs) => <div className="admin-category-search">
            <Icon name="search" size={17} />
            <input {...attrs} type="search" placeholder="Kode, nama, atau alamat" maxLength={100}
              value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>}</CatalogField>
          <AdminButton type="submit">Cari</AdminButton>
        </form>
        <StatusFilter value={query.status} onChange={(status) => update({ status })} />
      </div>
      <ListFeedback request={request} empty={!request.data?.items.length}>
        <AdminDataTable className="admin-branch-directory" columns={branchColumns} label="Daftar cabang">
          {request.data?.items.map((row) => <tr key={row.id}>
            <td><div className="admin-category-name">
              <span><Icon name="store" size={19} /></span>
              <div><strong>{displayBranch(row)}</strong>{row.code && <small className="admin-cell-detail">{row.code}</small>}</div>
            </div></td>
            <td><BranchLocation branch={row} /></td>
            <td><ActiveBadge active={row.isActive} /></td>
            <td><BranchActions branch={row} onAction={(kind, item) => setDialog({ kind, item })} /></td>
          </tr>)}
        </AdminDataTable>
      </ListFeedback>
      <CatalogPagination meta={request.data?.meta} onPage={(page) => update({ page })} />
    </AdminPanel>
    {dialog && <AdminCatalogDialog title={labels[kind]} resource="branches" item={item}
      method={kind === "create" ? "POST" : kind === "delete" ? "DELETE" : "PATCH"}
      buildInput={kind === "delete" ? undefined : (form) => kind === "toggle" ? { isActive: !item.isActive } : branchInput(form, item)}
      fields={["create", "edit"].includes(kind) ? (errors) => <BranchFields item={item} errors={errors} /> : undefined}
      actionLabel={["create", "edit"].includes(kind) ? "Simpan" : labels[kind]}
      onClose={() => setDialog(null)} onSaved={() => finish("Perubahan cabang berhasil disimpan.")}
      onRefresh={() => { setDialog(null); request.reload(); }}>
      {kind === "delete" && <p>Hapus permanen {displayBranch(item)}? Aksi ini hanya tersedia untuk cabang tanpa stok, pesanan, atau batch.</p>}
      {kind === "toggle" && <p>{displayBranch(item)}. Cabang nonaktif tidak bisa dipilih untuk pesanan baru. Pesanan atau batch yang masih terbuka akan menghalangi penonaktifan.</p>}
    </AdminCatalogDialog>}
  </main>;
}
