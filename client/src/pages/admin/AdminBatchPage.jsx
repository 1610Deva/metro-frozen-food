import Loading from "../../components/Loading";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import { useAuth } from "../../context/useAuth";
import { requestAdminCatalog } from "../../services/admin.service";
import { formatRupiah } from "../../utils/currency";
import { batchWindow } from "../../utils/order-display";
import {
  AdminButton, AdminDataTable, AdminEmptyState, AdminModal, AdminPageHeader, AdminPanel,
  AdminPanelHeader, AdminSkeleton, AdminStatus,
} from "./AdminUi";

const dateLabel = date => new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric",
}).format(new Date(date));

const labels = {
  CREATED: "Batch terjadwal", PROCESSING: "Diproses",
  OUT_FOR_DELIVERY: "Sedang dikirim", COMPLETED: "Selesai", CANCELLED: "Dibatalkan",
};

const candidateBadges = {
  READY: { label: "Bisa Digabung", variant: "success" },
  WAITING: { label: "Menunggu Pasangan", variant: "warning" },
  OVERDUE: { label: "Melewati Batas Evaluasi", variant: "danger" },
  REVIEW: { label: "Perlu Ditinjau", variant: "warning" },
};

function BatchDetail({ batch, enabled, busy, onClose, onSubmit }) {
  const { costBreakdown: cost, status } = batch;
  const preview = !batch.id;
  const reschedule = batch.action === "RESCHEDULE";
  const canAct = enabled && !batch.saved && cost?.isSimulation && cost.version &&
    (preview || batch.action);
  return <AdminModal eyebrow={preview ? "PRATINJAU BATCH" : batch.batchCode}
    title={preview ? "Gabungkan pesanan?" : batch.saved ? "Batch berhasil disimpan" : "Detail pengiriman"} onClose={onClose}
    footer={<>
      <AdminButton disabled={busy} onClick={onClose}>{preview ? "Kembali" : "Tutup"}</AdminButton>
      {canAct && <AdminButton disabled={busy} variant="primary" onClick={onSubmit}>
        {busy ? <Loading variant="inline" message="Menyimpan…" /> : preview ? "Gabungkan & Buat Pengiriman" : reschedule ? "Jadwalkan Ulang"
          : batch.action === "DISPATCH" ? "Tandai Berangkat" : "Selesaikan Pengiriman"}
      </AdminButton>}
    </>}>
    <div className="admin-batch-preview__summary">
      <span className="admin-batch-preview__icon"><Icon name="truck" size={20} /></span>
      <div>
        <strong>{batch.branch.name} · {batch.zoneCode}</strong>
        <p>{batchWindow(batch)}</p>
        {status && <p>{labels[status]}</p>}
      </div>
    </div>
    <ul className="admin-batch-members">
      {batch.orders.map(order => <li key={order.id}>
        <Link className="admin-text-link" to={"/admin/orders/" + order.id}>{order.orderCode}</Link>
      </li>)}
    </ul>
    {cost?.isSimulation && cost.perOrder != null && <>
      <dl className="admin-batch-cost">
        <div><dt>Kirim terpisah</dt><dd>{formatRupiah(batch.separateEstimatedCost)}</dd></div>
        <div><dt>Kirim gabungan</dt><dd>{formatRupiah(batch.estimatedCost)}</dd></div>
        <div><dt>Per pesanan ({batch.orders.length})</dt><dd>{formatRupiah(cost.perOrder)}</dd></div>
        <div><dt>Penghematan</dt><dd>{formatRupiah(cost.savings)}</dd></div>
      </dl>
      <p className="admin-modal__note">Simulasi biaya operasional. Tagihan pelanggan dan stok tetap.</p>
    </>}
    {status === "CREATED" && !batch.action && !batch.saved && <p className="admin-modal__note">
      Muat ulang saat jadwal dimulai untuk menandai keberangkatan.</p>}
    {canAct && <p className="admin-modal__note">{preview ? "Batch yang dibuat masih menunggu keberangkatan."
      : reschedule ? "Jadwal terlewat. Pindahkan seluruh pesanan ke " + batchWindow(batch.nextSlot) + "?"
      : batch.action === "DISPATCH" ? "Tandai berangkat hanya setelah seluruh pesanan dikirim."
        : "Selesaikan setelah seluruh pesanan diterima."}</p>}
  </AdminModal>;
}

function Batches({ accountId, sessionKey, isCurrentSession, verifySession }) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [selection, setSelection] = useState([]);
  const [schedule, setSchedule] = useState({});
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const options = { accountId, signal: controller.signal };
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    Promise.all([
      requestAdminCatalog("batches/candidates", options),
      requestAdminCatalog("batches", { ...options, params: { page } }),
    ]).then(([pool, history]) => {
      if (current()) setData({ ...pool, ...history });
    }).catch(err => {
      if (!current()) return;
      setError(err.message);
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
    });
    return () => controller.abort();
  }, [accountId, sessionKey, isCurrentSession, verifySession, page, revision]);

  function refresh(nextPage = page, message = "") {
    setSelection([]);
    setSchedule({});
    setDetail(null);
    setError("");
    setNotice(message);
    setData(null);
    setPage(nextPage);
    setRevision(value => value + 1);
  }

  const candidates = data ? [
    ...data.groups.flatMap(group => group.orders.map(order => ({ ...order, group, candidateStatus: "READY" }))),
    ...(data.unmatched ?? []),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : [];
  const selectedGroup = candidates.find(order => order.id === selection[0])?.group;
  const selected = candidates.filter(order => selection.includes(order.id));
  const options = selected.at(-1)?.schedule;
  const ready = selected.length >= 2 && selected.length <= 3 && schedule.valid && schedule.slot === options?.slot;
  async function submit() {
    if ((!detail && !ready) || busy || !isCurrentSession(sessionKey)) return;
    setBusy(true);
    setNotice("");
    const advance = detail?.id;
    const path = !detail ? "batches/quote" : advance ? "batches/" + advance + "/actions" : "batches";
    const body = advance ? { action: detail.action, ...(detail.nextSlot && { slotStart: detail.nextSlot.slotStart }) }
      : { orderIds: selection, deliveryDate: schedule.deliveryDate, slot: schedule.slot, ...(detail && { version: detail.costBreakdown.version }) };
    try {
      const result = await requestAdminCatalog(path, { accountId, method: "POST", body });
      if (!isCurrentSession(sessionKey)) return;
      if (!detail) {
        setDetail({ ...result, branch: { name: selectedGroup.branch },
          orders: selectedGroup.orders.filter(o => selection.includes(o.id)) });
      } else if (advance) {
        refresh(page, detail.batchCode + " · " + (detail.nextSlot ? "Jadwal diperbarui" : labels[result.status]));
      } else {
        refresh(1, "Batch " + result.batchCode + " berhasil disimpan.");
        setDetail({ ...result, saved: true });
      }
    } catch (err) {
      if (!isCurrentSession(sessionKey)) return;
      setDetail(null);
      setData(null);
      setSelection([]);
      setError(detail && (!err.status || err.status >= 500)
        ? "Hasil tindakan belum pasti. Muat ulang dan periksa daftar batch sebelum mencoba lagi." : err.message);
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return <main className="admin-page admin-batch-page">
    <AdminPageHeader eyebrow="03 / DASHBOARD ADMIN" title="Batch Delivery"
      description="Gabungkan pesanan yang searah dalam satu jadwal pengantaran."
      action={<AdminButton disabled={busy} onClick={() => refresh()}>Muat ulang</AdminButton>} />
    {notice && <div className="admin-page-notice" role="status"><strong>{notice}</strong></div>}
    {error && <div className="admin-page-notice" role="alert">{error}</div>}
    {!data && !error && <AdminSkeleton label="Memuat pengiriman gabungan" />}
    {data && <>
      <AdminPanel className="admin-batch-orders">
        <AdminPanelHeader title="Daftar Kandidat Batch"
          description="Pilih 2–3 pesanan dari cabang dan kecamatan yang sama. Pesanan terlama tampil lebih dulu."
          action={<AdminStatus>{data.enabled ? "Simulasi · " + candidates.length + " pesanan" : "Demo nonaktif"}</AdminStatus>} />
        {!candidates.length ? <AdminEmptyState title={data.enabled ? "Belum ada kandidat batch" : "Pengelompokan belum aktif"}
          message={data.enabled ? "Pesanan pengiriman gabungan akan muncul di sini setelah dikonfirmasi admin."
            : "Zona pengiriman demo perlu diaktifkan pada server."} /> :
          <AdminDataTable stacked label="Kandidat pengiriman gabungan" columns={["PILIH", "PESANAN", "CABANG", "KECAMATAN", "PALING AWAL", "MENUNGGU", "KELAYAKAN"]}>
            {candidates.map(order => {
              const info = order.group ?? order;
              const badge = candidateBadges[order.candidateStatus];
              const review = order.review && candidateBadges[order.review === "DUE" ? "REVIEW" : "OVERDUE"];
              const selectable = order.group && (!selectedGroup || order.group === selectedGroup);
              const checked = selection.includes(order.id);
              return <tr key={order.id}>
                <td data-label="Pilih"><input type="checkbox" aria-label={"Pilih " + order.orderCode} checked={checked}
                  disabled={!selectable || busy || (!checked && selection.length >= 3)}
                  onChange={() => {
                    setSchedule({});
                    setSelection(checked ? selection.filter(id => id !== order.id) : [...selection, order.id]);
                  }} /></td>
                <td data-label="Pesanan"><Link className="admin-text-link" to={"/admin/orders/" + order.id}>{order.orderCode}</Link></td>
                <td data-label="Cabang">{info.branch}</td><td data-label="Kecamatan">{info.zoneCode || "—"}</td>
                <td data-label="Paling awal">{dateLabel(order.earliestDate)}</td>
                <td data-label="Menunggu">{order.waitingDays == null ? "—" : order.waitingDays + " hari"}
                  {review && <div><AdminStatus variant={review.variant}>{review.label}</AdminStatus></div>}
                </td>
                <td data-label="Kelayakan"><AdminStatus variant={badge.variant}>{badge.label}</AdminStatus></td>
              </tr>;
            })}
          </AdminDataTable>}
        {data.enabled && <p className="admin-batch-help">
          {candidates.length > 0 && "Mulai H+3, buka kode pesanan untuk tindak lanjut admin. Pesanan tanpa pasangan tetap menunggu. "}
          <Link className="admin-text-link" to="/admin/orders?fulfillmentMethod=BATCH_DELIVERY">Lihat semua pesanan gabungan</Link>
        </p>}
        {data.groups.length > 0 && <div className="admin-selection-summary">
          <span aria-live="polite">{selection.length} dari 3 pesanan dipilih{selection.length < 2 && " · Pilih minimal dua pesanan yang cocok."}</span>
          {selected.length >= 2 && <fieldset className="admin-batch-schedule" disabled={busy}>
            <legend>Jadwalkan Pengiriman</legend>
            <p>H+2 seluruh pesanan mulai {dateLabel(selected.at(-1).earliestDate)}. Jadwal tersedia setiap {options.stepDays} hari mulai {dateLabel(options.firstDate)}.</p>
            <div>
              <label>Tanggal pengiriman
                <input type="date" required min={options.firstDate} step={options.stepDays}
                  value={schedule.deliveryDate || ""} aria-invalid={Boolean(schedule.deliveryDate && !schedule.valid)}
                  onChange={({ target }) => setSchedule({ deliveryDate: target.value, valid: target.validity.valid })} />
              </label>
              <label>Waktu pengiriman
                <select required disabled={!schedule.valid} value={schedule.slot || ""}
                  onChange={({ target }) => setSchedule({ ...schedule, slot: target.value })}>
                  <option value="">Pilih waktu</option>
                  <option value={options.slot}>{options.slot}–{options.end} WIB</option>
                </select>
              </label>
            </div>
            {schedule.deliveryDate && !schedule.valid && <p role="alert">Pilih tanggal yang tersedia sesuai jadwal operasional.</p>}
          </fieldset>}
          <AdminButton variant="primary" disabled={busy || !ready} onClick={submit}>
            {busy && !detail ? <Loading variant="inline" message="Menghitung…" />
              : <>Pratinjau Batch <Icon name="arrow" size={14} /></>}
          </AdminButton>
        </div>}
      </AdminPanel>
      <AdminPanel>
        <AdminPanelHeader title="Daftar Pengiriman" description="Periksa detail batch sebelum menandai keberangkatan atau penyelesaian." />
        {!data.batches.length ? <AdminEmptyState title="Belum ada pengiriman" message="Batch yang disimpan akan muncul di sini." /> :
          <AdminDataTable stacked label="Daftar batch" columns={["KODE BATCH", "CABANG / KECAMATAN", "JADWAL", "PESANAN", "STATUS", "AKSI"]}>
            {data.batches.map(batch => <tr key={batch.id}>
              <td data-label="Kode batch">{batch.batchCode}</td><td data-label="Cabang / Kecamatan">{batch.branch.name} · {batch.zoneCode}</td>
              <td data-label="Jadwal">{batchWindow(batch)}</td><td data-label="Pesanan">{batch.orders.length}</td>
              <td data-label="Status">{batch.nextSlot ? <AdminStatus variant="warning">Jadwal terlewat</AdminStatus>
                : <AdminStatus variant={batch.status === "COMPLETED" ? "success" : "neutral"}>{labels[batch.status]}</AdminStatus>}</td>
              <td data-label="Aksi"><AdminButton disabled={busy} onClick={() => setDetail(batch)}>Detail</AdminButton></td>
            </tr>)}
          </AdminDataTable>}
        {(page > 1 || data.hasMore) && <div className="admin-pagination">Halaman {page}<div>
          <button disabled={busy || page === 1} aria-label="Halaman sebelumnya" onClick={() => refresh(page - 1)}>‹</button>
          <button disabled={busy || !data.hasMore} aria-label="Halaman berikutnya" onClick={() => refresh(page + 1)}>›</button>
        </div></div>}
      </AdminPanel>
    </>}
    {detail && <BatchDetail batch={detail} enabled={data?.enabled} busy={busy}
      onClose={() => !busy && setDetail(null)} onSubmit={submit} />}
  </main>;
}

export default function AdminBatchPage() {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  if (user?.role !== "ADMIN" || !isCurrentSession(sessionKey)) return null;
  return <Batches key={sessionKey} accountId={user.id} sessionKey={sessionKey}
    isCurrentSession={isCurrentSession} verifySession={verifySession} />;
}
