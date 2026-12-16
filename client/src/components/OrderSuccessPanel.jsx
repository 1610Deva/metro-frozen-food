import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { branchLabel } from "../utils/branch-display";
import { METHODS } from "../utils/checkout";
import { formatRupiah } from "../utils/currency";
import { orderConfirmationPresentation } from "../utils/order-confirmation";
import Icon from "./Icon";
import "./OrderOutcome.css";

const orderDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta",
});

export default function OrderSuccessPanel({ order, paymentOptions, hasCartItems, recoveryNotice, canRecover, busy, onRecover }) {
  const id = useId();
  const headingRef = useRef(null);
  const [copyFeedback, setCopyFeedback] = useState("");
  const method = METHODS.find(({ id }) => id === order.fulfillmentMethod);
  const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const { heading, statusLabel, attention, guidance } = orderConfirmationPresentation(order);
  const payment = paymentOptions?.payment;
  let paymentText = "Pengaturan pembayaran belum selesai.";
  if (payment?.status === "PAID") paymentText = "Pembayaran telah diverifikasi.";
  else if (payment?.status === "REJECTED") paymentText = paymentOptions.eligible
    ? "Bukti transfer ditolak. Lanjutkan pembayaran untuk melihat alasan dan unggah bukti yang diperbaiki."
    : "Pembayaran ditolak. Hubungi pengelola dengan kode pesanan Anda.";
  else if (payment?.status === "AWAITING_VERIFICATION") paymentText = "Transfer Bank · Menunggu Verifikasi Pembayaran";
  else if (payment?.method === "COD") paymentText = "Bayar Saat Pesanan Diterima";
  else if (payment?.method === "PAY_AT_STORE") paymentText = "Bayar Saat Pengambilan";
  if (["CANCELLED", "REJECTED"].includes(order.status) && payment?.status === "PENDING_PAYMENT") {
    paymentText = "Metode tunai tercatat pada pesanan ini.";
  }
  const createdAt = new Date(order.createdAt);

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
        <span className="order-outcome-icon" data-attention={attention}>
          <Icon name={attention ? "close" : "check"} size={34} strokeWidth={2.5} />
        </span>
        <h1 ref={headingRef} tabIndex={-1} id={id + "-title"}>{heading}</h1>
        <span className="order-status-chip" data-pending={order.status === "PENDING"}>
          {statusLabel}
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
        {Number.isFinite(createdAt.getTime()) && (
          <div>
            <dt>Dibuat</dt>
            <dd><time dateTime={createdAt.toISOString()}>{orderDate.format(createdAt)} WIB</time></dd>
          </div>
        )}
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

      <section className="order-product-summary" aria-labelledby={id + "-items"}>
        <h2 id={id + "-items"}>Produk dalam pesanan</h2>
        <ul>
          {order.items.map((item) => (
            <li key={item.productId}>
              <div>
                <strong>{item.productName}</strong>
                <span>{item.quantity.toLocaleString("id-ID")} × {formatRupiah(Number(item.unitPrice))}</span>
              </div>
              <strong>{formatRupiah(Number(item.lineSubtotal))}</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className="order-total-card" aria-label="Ringkasan nominal pesanan">
        <dl className="order-total-breakdown">
          <div><dt>Subtotal</dt><dd>{formatRupiah(Number(order.subtotal))}</dd></div>
          <div><dt>Ongkos kirim</dt><dd>{formatRupiah(Number(order.shippingFee))}</dd></div>
        </dl>
        <div className="order-total-main">
          <span>Total pesanan</span>
          <strong>{formatRupiah(Number(order.totalAmount))}</strong>
        </div>
        <p>{paymentOptions ? paymentText : "Tunggu sampai pemulihan pesanan selesai untuk melanjutkan."}</p>
        {paymentOptions?.eligible && <Link className="button button-primary" to={`/orders/${order.id}/payment`}>
          Lanjutkan pembayaran
        </Link>}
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
        <Link className="button button-secondary" to="/orders">Lihat Pesanan Saya</Link>
      </div>
      {!paymentOptions && hasCartItems && <Link to="/cart" className="order-cart-link">Kembali ke Keranjang</Link>}
    </section>
  );
}
