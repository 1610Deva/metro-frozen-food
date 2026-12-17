import Loading from "../../components/Loading";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import Icon from "../../components/Icon";
import { useAuth } from "../../context/useAuth";
import { api } from "../../lib/api";
import { branchName, isDemoBranch } from "../../utils/branch-display";
import { formatRupiah } from "../../utils/currency";
import { batchWindow, orderDate } from "../../utils/order-display";
import { fulfillmentLabels, methodLabels } from "./admin-order-labels";
import OrderBadge from "./AdminOrderBadge";
import AdminFeedbackModal from "./AdminFeedbackModal";
import { CatalogField, ListFeedback } from "./AdminCatalogUi";
import { AdminButton, AdminModal, AdminPageHeader, AdminPanel } from "./AdminUi";
import { normalizeAdminError } from "./admin-feedback";
import { useCatalogRead, useCatalogWrite } from "./useAdminCatalog";
import "./AdminOrders.css";

const definitions = {
  RESCHEDULE: ["Jadwalkan Ulang", "Pindahkan pesanan ke slot demo berikutnya. Status, pembayaran, dan stok tetap sama."],
  APPROVE_TRANSFER: ["Setujui Transfer", "Pastikan dana benar-benar diterima dan nominalnya sesuai. Pembayaran akan tercatat sebagai terverifikasi."],
  REJECT_TRANSFER: ["Tolak Transfer", "Pelanggan dapat memperbaiki bukti transfer. Pesanan dan alokasi stok tetap tercatat."],
  CONFIRM_CASH: ["Catat Penerimaan Tunai", "Lanjutkan setelah uang tunai diterima sesuai total pesanan saat penyerahan barang."],
  CONFIRM: ["Konfirmasi Pesanan", "Pesanan akan tercatat sebagai dikonfirmasi."],
  PROCESS: ["Proses Pesanan", "Pesanan masuk tahap penyiapan barang."],
  READY_FOR_PICKUP: ["Tandai Siap Diambil", "Pesanan akan terlihat siap untuk diambil di cabang."],
  DISPATCH: ["Tandai Sedang Dikirim", "Gunakan setelah pesanan benar-benar diberangkatkan dari cabang."],
  COMPLETE: ["Selesaikan Pesanan", "Pastikan barang sudah diserahkan kepada pelanggan dan pembayaran telah terverifikasi."],
  CANCEL: ["Batalkan Pesanan", "Pesanan ditutup dan stok yang dialokasikan dikembalikan ke cabang asal."],
  REJECT_ORDER: ["Tolak Pesanan", "Pesanan ditolak dan stok yang dialokasikan dikembalikan ke cabang asal."],
};
const releases = new Set(["CANCEL", "REJECT_ORDER"]);
const needsReason = (action) => releases.has(action) || action === "REJECT_TRANSFER";
const date = (value) => orderDate.format(new Date(value)) + " WIB";
const paymentActions = new Set(["APPROVE_TRANSFER", "REJECT_TRANSFER", "CONFIRM_CASH"]);
const results = {
  RESCHEDULE: ["Jadwal Diperbarui", "Pesanan sudah dipindahkan ke jadwal baru."],
  APPROVE_TRANSFER: ["Pembayaran Terverifikasi", "Transfer telah diverifikasi."],
  REJECT_TRANSFER: ["Pembayaran Ditolak", "Alasan penolakan tersimpan. Pelanggan dapat mengajukan bukti baru."],
  CONFIRM_CASH: ["Penerimaan Tunai Tercatat", "Pembayaran tunai telah diverifikasi."],
  CONFIRM: ["Pesanan Berhasil Dikonfirmasi", "Pesanan siap masuk tahap penyiapan."],
  PROCESS: ["Pesanan Berhasil Diproses", "Pesanan tercatat dalam tahap penyiapan."],
  READY_FOR_PICKUP: ["Pesanan Siap Diambil", "Status siap diambil telah disimpan."],
  DISPATCH: ["Pesanan Sedang Dikirim", "Status pengiriman telah disimpan."],
  COMPLETE: ["Pesanan Berhasil Diselesaikan", "Status selesai telah disimpan."],
  CANCEL: ["Pesanan Berhasil Dibatalkan", "Pembatalan telah disimpan."],
  REJECT_ORDER: ["Pesanan Berhasil Ditolak", "Penolakan pesanan telah disimpan."],
};

function OrderSectionTitle({ icon, children }) {
  return <h2 className="admin-order-section-title">
    <span><Icon name={icon} size={18} /></span>{children}
  </h2>;
}

function ProofView({ path, version, onClose, onReviewed, onStale }) {
  const { user, sessionKey, isCurrentSession } = useAuth();
  const accountId = user?.id;
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    api("/admin/" + path + "/proof", { params: { version }, responseType: "blob",
      signal: controller.signal, headers: { "X-Checkout-Account": accountId } })
      .then((blob) => {
        if (!current()) return;
        objectUrl = URL.createObjectURL(blob);
        setResult({ attempt, url: objectUrl });
      })
      .catch((error) => { if (current()) setResult({ attempt, error }); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, version, accountId, attempt, sessionKey, isCurrentSession]);
  const visible = result?.attempt === attempt && isCurrentSession(sessionKey) ? result : null;
  return <AdminModal title="Bukti Transfer" className="admin-order-modal" onClose={onClose}
    footer={<AdminButton variant="order-outline" onClick={onClose}>Tutup</AdminButton>}>
    {!visible && <Loading variant="section" message="Memuat bukti transfer…" />}
    {visible?.error && <div role="alert"><p>{visible.error.status === 409
      ? "Pengajuan pembayaran berubah. Tutup pratinjau dan muat ulang detail pesanan."
      : visible.error.status === 404 ? "Bukti transfer tidak ditemukan."
        : "Bukti transfer gagal dimuat. Periksa koneksi atau akses akun."}</p>
      {visible.error.status === 409
        ? <AdminButton onClick={onStale}>Muat ulang detail</AdminButton>
        : <AdminButton onClick={() => setAttempt(attempt + 1)}>Muat ulang bukti</AdminButton>}</div>}
    {visible?.url && <img className="admin-order-proof" src={visible.url} alt="Bukti transfer yang dikirim pelanggan"
      onLoad={onReviewed} />}
  </AdminModal>;
}

function OrderWorkspace({ id }) {
  const location = useLocation();
  const list = "/admin/orders" + (location.state?.ordersSearch ? "?" + location.state.ordersSearch : "");
  const path = "orders/" + id;
  const request = useCatalogRead(path);
  const { pending, save } = useCatalogWrite();
  const [dialog, setDialog] = useState(null);
  const [reasons, setReasons] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [reviewed, setReviewed] = useState(null);
  const consequenceId = useId();
  const actionTrigger = useRef(null);
  const heading = useRef(null);
  const order = request.data;

  function openAction(action, event) {
    actionTrigger.current = event.currentTarget;
    setDialog(action);
  }

  async function submit(event) {
    event.preventDefault();
    if (pending || feedback || !order || !definitions[dialog]) return;
    const action = dialog;
    const result = await save(path + "/actions", "POST", { action, version: order.version,
      ...(action === "RESCHEDULE" && { slotStart: order.nextSlot.slotStart }),
      ...(needsReason(action) && { reason: reasons[action]?.trim() }) });
    if (!result) return;
    setDialog(null);
    if (result.error) {
      const message = normalizeAdminError(result.error);
      if (result.error.status === 409) message.description = result.error.message;
      if (result.uncertain) {
        message.review = true;
        message.action = "Muat ulang detail";
      }
      if (!message.review) message.action = "Tutup";
      setFeedback(message);
      return;
    }
    setReasons((current) => ({ ...current, [action]: "" }));
    const [title, description] = action === "CONFIRM" && order.fulfillmentMethod === "BATCH_DELIVERY"
      ? ["Pesanan Berhasil Dikonfirmasi", "Pesanan sekarang menunggu pengelompokan."] : results[action];
    setFeedback({ title, description: `${order.orderCode} · ${description}`, action: "Tutup", success: true });
  }

  function dismissFeedback() {
    const refresh = feedback?.review || feedback?.success;
    if (refresh) request.reload();
    setFeedback(null);
    requestAnimationFrame(() => {
      const trigger = actionTrigger.current;
      if (!refresh && trigger?.isConnected && !trigger.disabled) trigger.focus();
      else heading.current?.focus();
    });
  }

  return <main className="admin-page admin-order-workspace">
    <div ref={heading} tabIndex={-1}>
      <AdminPageHeader title="Detail Pesanan"
        description="Rincian, pembayaran, dan tindakan pesanan."
        action={<Link className="admin-button admin-button--order-outline" to={list}>
          <Icon name="arrow" size={16} className="admin-order-back-arrow" /> Kembali ke daftar
        </Link>} />
    </div>
    <ListFeedback request={request} empty={!order}>
      {order && <div className="admin-order-columns">
        <section className="admin-order-identity" aria-label="Identitas pesanan">
          <span className="admin-order-metric-icon"><Icon name="document" size={22} /></span>
          <div className="admin-order-cell">
            <strong>{order.orderCode}</strong>
            <time dateTime={order.createdAt}>{date(order.createdAt)}</time>
          </div>
          <div className="admin-order-identity-status"><small>Status pesanan</small><OrderBadge status={order.status} /></div>
        </section>
        <div className="admin-order-stack">
          <AdminPanel className="admin-order-section">
            <OrderSectionTitle icon="box">Produk pesanan</OrderSectionTitle>
            <div className="admin-order-items-scroll" role="region" aria-label="Rincian produk pesanan" tabIndex={0}>
              <table className="admin-order-items">
                <thead><tr>
                  <th scope="col">Produk</th>
                  <th scope="col" className="admin-order-items-money">Harga satuan</th>
                  <th scope="col" className="admin-order-items-quantity">Jumlah</th>
                  <th scope="col" className="admin-order-items-money">Subtotal</th>
                </tr></thead>
                <tbody>{order.items.map((item) => <tr key={item.id}>
                  <th scope="row">{item.productNameSnapshot}</th>
                  <td className="admin-order-items-money">{formatRupiah(item.unitPrice)}</td>
                  <td className="admin-order-items-quantity"><span>{item.quantity}</span></td>
                  <td className="admin-order-items-money"><strong>{formatRupiah(item.subtotal)}</strong></td>
                </tr>)}</tbody>
                <tfoot><tr>
                  <th scope="row" colSpan={3}>Subtotal produk</th>
                  <td className="admin-order-items-money">{formatRupiah(order.subtotal)}</td>
                </tr></tfoot>
              </table>
            </div>
          </AdminPanel>
          <AdminPanel className="admin-order-section">
            <OrderSectionTitle icon="truck">Penerima dan pengiriman</OrderSectionTitle>
            <div className="admin-order-contact">
              <section className="admin-order-contact-group">
                <h3><span><Icon name="document" size={16} /></span>Informasi Penerima</h3>
                <dl className="admin-order-facts">
                  <div><dt>Pelanggan</dt><dd>{order.customer.name}</dd></div>
                  <div><dt>Penerima</dt><dd>{order.recipientName}</dd></div>
                  <div><dt>Telepon</dt><dd>{order.recipientPhone}</dd></div>
                </dl>
              </section>
              <section className="admin-order-contact-group">
                <h3><span><Icon name="pin" size={16} /></span>Informasi Pengiriman</h3>
                <dl className="admin-order-facts">
                  <div>
                    <dt>Cabang</dt>
                    <dd>{branchName(order.branch)}</dd>
                    {isDemoBranch(order.branch) && <dd><span className="admin-order-branch-demo">Demo</span></dd>}
                  </div>
                  <div><dt>Kode cabang</dt><dd>{order.branch.code}</dd></div>
                  <div><dt>Metode pengiriman</dt>
                    <dd><span className="admin-order-fulfillment-badge">
                      {fulfillmentLabels[order.fulfillmentMethod] ?? order.fulfillmentMethod}
                    </span></dd>
                  </div>
                  {order.deliveryAddress && <div><dt>Alamat</dt><dd>{order.deliveryAddress}</dd></div>}
                  {order.deliveryZone && <div><dt>Zona</dt><dd>{order.deliveryZone}</dd></div>}
                  {order.requestedSlotStart && order.requestedSlotEnd && <div><dt>{order.batchId ? "Jadwal pengiriman" : "Usulan sementara"}</dt>
                    <dd>{batchWindow({ slotStart: order.requestedSlotStart, slotEnd: order.requestedSlotEnd })}</dd></div>}
                </dl>
              </section>
            </div>
          </AdminPanel>
          <AdminPanel className="admin-order-section">
            <OrderSectionTitle icon="clock">Riwayat status pesanan</OrderSectionTitle>
            {order.history.length > 0 && <ol className="admin-order-status-timeline">
              {order.history.map((entry, index) => <li key={entry.id}
                aria-current={index === order.history.length - 1 ? "step" : undefined}>
                <span className="admin-order-status-rail" aria-hidden="true"><span /></span>
                <div className="admin-order-status-event">
                  <OrderBadge status={entry.newStatus} />
                  <small><time dateTime={entry.changedAt}>{date(entry.changedAt)}</time>
                    {entry.changedBy?.name && ` · ${entry.changedBy.name}`}</small>
                  {entry.reason && <p>{entry.reason}</p>}
                </div>
              </li>)}
            </ol>}
            {!order.history.length && <p>Belum ada catatan status.</p>}
          </AdminPanel>
        </div>
        <aside className="admin-order-stack">
          <AdminPanel className="admin-order-section admin-order-totals">
            <OrderSectionTitle icon="document">Ringkasan pesanan</OrderSectionTitle>
            <dl>{[["Subtotal", order.subtotal], ["Ongkir", order.shippingFee], ["Total", order.totalAmount]]
              .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatRupiah(value)}</dd></div>)}</dl>
          </AdminPanel>
          <AdminPanel className="admin-order-section">
            <OrderSectionTitle icon="wallet">Pembayaran</OrderSectionTitle>
            <div className="admin-order-payment-state">
              <div className="admin-order-cell">
                <strong>{order.payment ? methodLabels[order.payment.method] : "Metode pembayaran"}</strong>
                {order.payment && <span>{formatRupiah(order.payment.amount)}</span>}
              </div>
              <OrderBadge payment status={order.payment?.status} />
            </div>
            {order.payment?.hasProof && <AdminButton variant="order-outline" disabled={pending || Boolean(feedback)}
              onClick={() => setDialog("proof")}><Icon name="lock" size={16} /> Lihat bukti transfer</AdminButton>}
            {order.actions.filter((action) => paymentActions.has(action)).map((action) =>
              <AdminButton key={action} variant={action === "REJECT_TRANSFER" ? "order-danger-outline" : "order-primary"}
                disabled={pending || Boolean(feedback) || (action !== "CONFIRM_CASH" && reviewed !== order.version)}
                onClick={(event) => openAction(action, event)}>{definitions[action][0]}</AdminButton>)}
            {order.actions.includes("APPROVE_TRANSFER") && reviewed !== order.version && <p>Lihat bukti transfer sebelum mengambil keputusan.</p>}
            {order.payment?.decisions.length > 0 && <details><summary>Keputusan terbaru</summary>
              <ul className="admin-order-timeline">{order.payment.decisions.map((entry) => <li key={entry.id}>
                <strong>{entry.status === "PAID" ? "Terverifikasi" : "Ditolak"}</strong>
                <small>{date(entry.decidedAt)} · {entry.actor.name}</small>
                {entry.reason && <p>{entry.reason}</p>}
              </li>)}</ul>
            </details>}
          </AdminPanel>
          <AdminPanel className="admin-order-section">
            <OrderSectionTitle icon="check">Tindakan pesanan</OrderSectionTitle>
            {order.actions.filter((action) => !paymentActions.has(action) && !releases.has(action))
              .map((action) => <AdminButton key={action} variant="order-primary" disabled={pending || Boolean(feedback)}
                onClick={(event) => openAction(action, event)}>{definitions[action][0]} <Icon name="arrow" size={16} /></AdminButton>)}
            {order.actions.some((action) => releases.has(action)) && <div className="admin-order-destructive">
              {order.actions.filter((action) => releases.has(action)).map((action) =>
                <AdminButton key={action} variant="order-danger-outline" disabled={pending || Boolean(feedback)}
                  onClick={(event) => openAction(action, event)}>{definitions[action][0]}</AdminButton>)}
            </div>}
            {order.restorationIssue && <p role="status">{order.restorationIssue}</p>}
            {order.payment?.status === "AWAITING_VERIFICATION" && order.status === "PENDING" &&
              <p>Tinjau transfer yang masih menunggu keputusan sebelum membatalkan pesanan.</p>}
            {order.payment?.status === "PAID" && !["COMPLETED", "CANCELLED", "REJECTED"].includes(order.status) &&
              <p>Pembatalan pembayaran terverifikasi memerlukan proses pengembalian dana.</p>}
            {order.fulfillmentMethod === "BATCH_DELIVERY" && <p>
              {order.status === "PENDING" ? "Cocokkan kecamatan dengan alamat. Persetujuan hanya tersedia selama zona dan jadwal demo aktif." :
                <Link to="/admin/batches">Lihat pengiriman gabungan</Link>}
            </p>}
            {!order.actions.length && <p>Tidak ada tindakan yang tersedia untuk status saat ini.</p>}
          </AdminPanel>
        </aside>
      </div>}
    </ListFeedback>
    {dialog === "proof" && order && <ProofView key={order.version} path={path} version={order.version}
      onClose={() => setDialog(null)}
      onStale={() => { setDialog(null); request.reload(); }}
      onReviewed={() => setReviewed(order.version)} />}
    {definitions[dialog] && order && <AdminModal title={definitions[dialog][0]} className="admin-order-modal" describedBy={consequenceId}
      onClose={() => { if (!pending) setDialog(null); }}
      footer={<><AdminButton variant="order-outline" disabled={pending} onClick={() => setDialog(null)}>Kembali</AdminButton>
        <AdminButton variant={needsReason(dialog) ? "danger" : "order-primary"} type="submit" form="admin-order-action" disabled={pending ||
          (needsReason(dialog) && (reasons[dialog]?.trim().length ?? 0) < 5)}>{pending ? <Loading variant="inline" message="Menyimpan…" /> : definitions[dialog][0]}</AdminButton></>}>
      <form id="admin-order-action" className="admin-order-section" onSubmit={submit} aria-busy={pending}>
        <div className="admin-order-dialog-context" data-danger={needsReason(dialog) || undefined}>
          <span className="admin-order-metric-icon"><Icon name={needsReason(dialog) ? "warning"
            : ["CONFIRM_CASH", "APPROVE_TRANSFER"].includes(dialog) ? "wallet" : "document"} size={21} /></span>
          <div className="admin-order-cell"><strong>{order.orderCode}</strong>
            <span>{formatRupiah(order.totalAmount)}</span></div>
        </div>
        <p id={consequenceId}>{dialog === "CONFIRM" && order.fulfillmentMethod === "BATCH_DELIVERY"
          ? "Pastikan kecamatan sesuai alamat. Pesanan akan menunggu pengelompokan dan belum dikirim."
          : definitions[dialog][1]}</p>
        {dialog === "RESCHEDULE" && order.nextSlot && <p>Jadwal baru · {batchWindow(order.nextSlot)}</p>}
        {releases.has(dialog) && <ul>{order.restoration.map(({ productId, productName, quantity }) =>
          <li key={productId}>{productName} × {quantity}</li>)}</ul>}
        {needsReason(dialog) && <CatalogField label="Alasan" name="reason">{(attrs) =>
          <textarea {...attrs} required minLength={5} maxLength={500} rows={3} disabled={pending}
            value={reasons[dialog] ?? ""} onChange={(event) => setReasons({ ...reasons, [dialog]: event.target.value })} />}
        </CatalogField>}
      </form>
    </AdminModal>}
    <AdminFeedbackModal feedback={feedback} success={feedback?.success}
      onDismiss={dismissFeedback} onReview={dismissFeedback} />
  </main>;
}

export default function AdminOrderDetailPage() {
  const { orderId } = useParams();
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(orderId ?? "")) {
    return <main className="admin-page"><AdminPageHeader title="Pesanan tidak ditemukan"
      action={<Link className="admin-button admin-button--secondary" to="/admin/orders">Kembali ke daftar</Link>} /></main>;
  }
  return <OrderWorkspace key={orderId} id={orderId} />;
}
