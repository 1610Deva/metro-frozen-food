import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { branchLabel } from "../utils/branch-display";
import { METHODS } from "../utils/checkout";
import { formatRupiah } from "../utils/currency";
import Icon from "./Icon";
import "./OrderOutcome.css";

const STATUS_LABELS = {
  PENDING: "Menunggu Verifikasi",
  CONFIRMED: "Dikonfirmasi",
  PROCESSING: "Sedang Diproses",
  READY_FOR_PICKUP: "Siap Diambil",
  WAITING_FOR_BATCH: "Menunggu Pengiriman Gabungan",
  BATCH_ASSIGNED: "Grup Pengiriman Ditentukan",
  OUT_FOR_DELIVERY: "Sedang Dikirim",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  REJECTED: "Ditolak",
};

function nextSteps({ status, fulfillmentMethod }) {
  if (["COMPLETED", "CANCELLED", "REJECTED"].includes(status)) return null;
  if (fulfillmentMethod === "SELF_PICKUP") {
    if (status === "READY_FOR_PICKUP") return "Ambil pesanan di cabang yang tertera.";
    if (status === "PENDING") return "Tunggu konfirmasi sebelum mengambil pesanan di cabang.";
    return "Ambil pesanan di cabang setelah statusnya menunjukkan siap diambil.";
  }
  if (fulfillmentMethod === "DIRECT_DELIVERY") {
    if (status === "PENDING") return "Tunggu konfirmasi pesanan dan proses pengiriman ke alamat tujuan.";
    if (status === "OUT_FOR_DELIVERY") return "Siapkan penerima di alamat tujuan saat pesanan tiba.";
    return "Tunggu kabar tentang proses pengiriman ke alamat tujuan.";
  }
  if (fulfillmentMethod === "BATCH_DELIVERY") {
    return "Tunggu informasi dari pengelola mengenai pengiriman gabungan.";
  }
  return null;
}

export default function OrderSuccessPanel({ order, hasCartItems, recoveryNotice, canRecover, busy, onRecover }) {
  const id = useId();
  const headingRef = useRef(null);
  const [copyFeedback, setCopyFeedback] = useState("");
  const method = METHODS.find(({ id }) => id === order.fulfillmentMethod);
  const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const guidance = nextSteps(order);

  useLayoutEffect(() => {
    headingRef.current.focus();
  }, []);

  async function copyCode() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(order.orderCode);
      setCopyFeedback("Kode pesanan disalin.");
    } catch {
      setCopyFeedback("Kode gagal disalin otomatis. Pilih kode di atas, lalu salin secara manual.");
    }
  }

  return (
    <section className="order-success-panel" aria-labelledby={id + "-title"}>
      <header className="order-success-heading">
        <span className="order-outcome-icon"><Icon name="check" size={34} strokeWidth={2.5} /></span>
        <h1 ref={headingRef} tabIndex={-1} id={id + "-title"}>Pesanan Berhasil Dibuat!</h1>
        <p>Terima kasih sudah berbelanja di Metro Frozen Food. Simpan kode pesanan untuk referensi.</p>
        <span className="order-status-chip" data-pending={order.status === "PENDING"}>
          {STATUS_LABELS[order.status] ?? "Status belum tersedia"}
        </span>
      </header>

      <div className="order-code-card">
        <div className="order-code-row">
          <div>
            <p>Kode pesanan</p>
            <strong className="order-code">{order.orderCode}</strong>
          </div>
          <button type="button" className="button button-secondary" onClick={() => void copyCode()}>
            Salin kode pesanan
          </button>
        </div>
        <p className="order-copy-feedback" role="status">{copyFeedback}</p>
      </div>

      <dl className="order-detail-list">
        <div>
          <dt><Icon name={method?.icon ?? "box"} size={18} /> Metode</dt>
          <dd>{method?.label ?? "Metode belum tersedia"}</dd>
        </div>
        <div>
          <dt><Icon name="pin" size={18} /> Cabang</dt>
          <dd>{branchLabel(order.branch)}</dd>
        </div>
        <div>
          <dt><Icon name="box" size={18} /> Jumlah produk</dt>
          <dd>{quantity.toLocaleString("id-ID")} unit</dd>
        </div>
      </dl>

      <section className="order-total-card" aria-label="Ringkasan nominal pesanan">
        <dl className="order-total-breakdown">
          <div><dt>Subtotal</dt><dd>{formatRupiah(Number(order.subtotal))}</dd></div>
          <div><dt>Ongkos kirim</dt><dd>{formatRupiah(Number(order.shippingFee))}</dd></div>
        </dl>
        <div className="order-total-main">
          <span>Total pesanan</span>
          <strong>{formatRupiah(Number(order.totalAmount))}</strong>
        </div>
        <p>Pembayaran belum tersedia.</p>
      </section>

      <div className="order-success-guidance">
        {guidance && <><h2>Langkah berikutnya</h2><p>{guidance}</p></>}
        <p>Stok di seluruh cabang merupakan simulasi, termasuk cabang yang mewakili toko aktual.</p>
        {["DIRECT_DELIVERY", "BATCH_DELIVERY"].includes(order.fulfillmentMethod) && (
          <p>Tarif pengiriman pada alur demo digunakan untuk simulasi.</p>
        )}
      </div>

      {(recoveryNotice || canRecover) && (
        <div className="order-success-guidance">
          {recoveryNotice && <p role="status">{recoveryNotice}</p>}
          {canRecover && (
            <button type="button" className="button button-secondary" disabled={busy} onClick={onRecover}>
              Periksa status pesanan
            </button>
          )}
        </div>
      )}

      <div className="order-outcome-actions">
        <Link className="button button-primary" to="/catalog">Lanjut Belanja <Icon name="arrow" size={17} /></Link>
        <Link className="button button-secondary" to="/">Kembali ke Beranda</Link>
      </div>
      {hasCartItems && <Link to="/cart" className="order-cart-link">Kembali ke Keranjang</Link>}
    </section>
  );
}
