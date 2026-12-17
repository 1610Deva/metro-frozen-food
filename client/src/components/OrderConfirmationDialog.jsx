import Loading from "./Loading";
import { useId, useLayoutEffect, useRef } from "react";
import { branchLabel } from "../utils/branch-display";
import { batchWindow } from "../utils/order-display";
import { formatRupiah } from "../utils/currency";
import Icon from "./Icon";
import "./OrderOutcome.css";

export default function OrderConfirmationDialog({
  snapshot,
  method,
  retry,
  busy,
  onClose,
  onConfirm,
}) {
  const id = useId();
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const pendingRef = useRef(null);
  const quantity = snapshot.items.reduce((sum, item) => sum + item.quantity, 0);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog.showModal();
    headingRef.current.focus();

    return () => {
      dialog.close();
      if (opener?.isConnected && !opener.matches(":disabled")) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (busy) pendingRef.current?.focus({ preventScroll: true });
  }, [busy]);

  function dismiss() {
    if (!busy) onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className="order-confirmation"
      aria-labelledby={id + "-title"}
      aria-describedby={id + "-intro"}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <button
        type="button"
        className="icon-button order-confirmation-close"
        aria-label="Tutup konfirmasi pesanan"
        disabled={busy}
        onClick={dismiss}
      >
        <Icon name="close" />
      </button>

      <header className="order-confirmation-heading">
        <span className="order-outcome-icon"><Icon name="shield" size={28} /></span>
        <div>
          <h2 id={id + "-title"} ref={headingRef} tabIndex={-1}>Konfirmasi Pesanan</h2>
          <p id={id + "-intro"}>
            {retry ? "Periksa kembali detail pesanan asli sebelum dikirim ulang." : "Tinjau detail dan total pesanan sebelum mengirim."}
          </p>
        </div>
      </header>

      <dl className="order-detail-list">
        <div>
          <dt><Icon name={method.icon} size={18} /> Metode</dt>
          <dd>{method.label}</dd>
        </div>
        <div>
          <dt><Icon name="pin" size={18} /> Cabang</dt>
          <dd>{branchLabel(snapshot.branch)}</dd>
        </div>
        <div>
          <dt><Icon name="box" size={18} /> Jumlah produk</dt>
          <dd>{quantity.toLocaleString("id-ID")} unit</dd>
        </div>
      </dl>

      <section className="order-total-card" aria-label="Total pesanan">
        <div className="order-total-main">
          <span>Total pesanan</span>
          <strong>{formatRupiah(Number(snapshot.total))}</strong>
        </div>
        <p>Ongkos kirim {formatRupiah(Number(snapshot.shippingFee))}</p>
        {snapshot.quote.policySource === "DEMO" && <p>Ongkos kirim menggunakan tarif demo.</p>}
        {snapshot.quote.batchSlot && <p>Usulan jadwal {snapshot.quote.batchSlot.zoneCode} · {batchWindow(snapshot.quote.batchSlot)}. Menunggu pengelompokan admin.</p>}
      </section>

      <ul className="order-outcome-notes">
        <li><Icon name="box" size={17} /> Stok dialokasikan saat pesanan dibuat. Stok seluruh cabang adalah simulasi.</li>
        <li><Icon name="shield" size={17} /> Pesanan menunggu verifikasi. Pilih cara bayar setelah pesanan dibuat.</li>
      </ul>

      {busy && (
        <p ref={pendingRef} tabIndex={-1} role="status" className="order-submission-status">
          Tunggu sebentar. Pesanan yang sudah dikirim sedang diproses.
        </p>
      )}
      <div className="order-outcome-actions">
        <button className="button button-secondary" type="button" disabled={busy} onClick={dismiss}>Batal</button>
        <button className="button button-primary" type="button" disabled={busy} onClick={onConfirm}>
          {busy ? <Loading variant="inline" message="Mengirim pesanan…" announce={false} /> : "Konfirmasi Pesanan"}
        </button>
      </div>
    </dialog>
  );
}
