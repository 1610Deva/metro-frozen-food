import Loading from "../components/Loading";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import Icon from "../components/Icon";
import OwnedOrderPage from "./OwnedOrderPage";
import { getOrderHistory } from "../services/order.service";
import { getPaymentProof } from "../services/payment.service";
import { branchLabel } from "../utils/branch-display";
import { METHODS } from "../utils/checkout";
import { formatRupiah } from "../utils/currency";
import { orderConfirmationPresentation } from "../utils/order-confirmation";
import { batchWindow, orderDate, paymentLabel, receiptPaymentNotice } from "../utils/order-display";
import BatchSchedule from "../components/BatchSchedule";
import "./CustomerOrders.css";

const statusLabel = status => orderConfirmationPresentation({ status }).statusLabel;
const money = amount => formatRupiah(Number(amount));
const fulfillmentLabel = order => METHODS.find(method => method.id === order.fulfillmentMethod)?.label;

function SectionTitle({ icon, children, id }) {
  return <h2 id={id} className="customer-section-title">
    <span className="customer-order-icon"><Icon name={icon} size={19} /></span>{children}
  </h2>;
}

function ProofDialog({ orderId, accountId, sessionKey, isCurrentSession, verifySession, dismiss }) {
  const dialog = useRef(null);
  const [result, setResult] = useState(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    let url;
    getPaymentProof(orderId, accountId, controller.signal).then(blob => {
      if (!current()) return;
      url = URL.createObjectURL(blob);
      setResult({ url });
    }).catch(error => {
      if (!current()) return;
      setResult({ failed: true });
      if ([401, 403].includes(error.status)) void verifySession(sessionKey).catch(() => {});
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [orderId, accountId, isCurrentSession, sessionKey, verifySession]);
  return <dialog ref={dialog} className="customer-proof-dialog" aria-labelledby="customer-proof-title"
    onCancel={event => { event.preventDefault(); dismiss(); }}>
    <div className="customer-order-row">
      <h2 id="customer-proof-title">Bukti transfer</h2>
      <button className="button button-secondary" onClick={dismiss}>Tutup</button>
    </div>
    {!result && <Loading variant="section" message="Memuat bukti pembayaran…" />}
    {result?.failed && <p role="alert">Bukti tidak dapat dimuat. Tutup lalu buka kembali untuk mencoba lagi.</p>}
    {result?.url && isCurrentSession(sessionKey) && <img src={result.url} alt="Bukti transfer yang diunggah untuk pesanan ini" />}
  </dialog>;
}

function Timeline({ orderId, accountId, sessionKey, isCurrentSession, verifySession }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    getOrderHistory(orderId, accountId, controller.signal).then(history => {
      if (current()) setResult({ history });
    }).catch(error => {
      if (!current()) return;
      setResult({ failed: true });
      if ([401, 403].includes(error.status)) void verifySession(sessionKey).catch(() => {});
    });
    return () => controller.abort();
  }, [orderId, accountId, sessionKey, isCurrentSession, verifySession, retry]);

  return <section className="customer-order-card" aria-labelledby="customer-timeline-title">
    <SectionTitle id="customer-timeline-title" icon="truck">Perjalanan Pesanan</SectionTitle>
    {!result && <Loading variant="section" message="Memuat riwayat status…" />}
    {result?.failed && <>
      <p role="alert">Riwayat status belum dapat dimuat.</p>
      <button className="button button-secondary" onClick={() => { setResult(null); setRetry(value => value + 1); }}>Coba Lagi</button>
    </>}
    {result?.history?.length === 0 && <p>Belum ada perubahan status yang tercatat.</p>}
    {result?.history?.length > 0 && <ol className="customer-order-timeline">
      {result.history.map(({ changedAt, newStatus, previousStatus }, index) => (
        <li key={index} aria-current={index === result.history.length - 1 ? "time" : undefined}>
          <strong>{statusLabel(newStatus)}</strong>
          <time dateTime={changedAt}>{orderDate.format(new Date(changedAt))} WIB</time>
          {previousStatus && previousStatus !== newStatus && <small>Sebelumnya {statusLabel(previousStatus)}</small>}
        </li>
      ))}
    </ol>}
  </section>;
}

function Receipt({ order, payment }) {
  return <article className="customer-receipt" aria-labelledby="receipt-title">
    <header className="customer-receipt-header">
      <p className="eyebrow">Metro Frozen Food</p>
      <h2 id="receipt-title">Bukti Pemesanan</h2>
      <strong>{order.orderCode}</strong>
      <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))} WIB</time>
    </header>
    <dl className="customer-order-facts">
      <div><dt>Cabang</dt><dd>{branchLabel(order.branch)}</dd></div>
      <div><dt>Metode pengiriman</dt><dd>{fulfillmentLabel(order)}</dd></div>
      <div><dt>Status pesanan</dt><dd>{statusLabel(order.status)}</dd></div>
      {order.batchSchedule?.slotStart && <div><dt>Jadwal pengiriman</dt><dd>{batchWindow(order.batchSchedule)}</dd></div>}
      <div><dt>Pembayaran</dt><dd>{paymentLabel(payment)}</dd></div>
      {order.recipientName && <div><dt>Penerima</dt><dd>{order.recipientName}</dd></div>}
    </dl>
    <table className="customer-receipt-items">
      <thead><tr><th scope="col">Produk</th><th scope="col">Qty</th><th scope="col">Harga satuan</th><th scope="col">Subtotal</th></tr></thead>
      <tbody>{order.items.map(item => <tr key={item.productId}>
        <th scope="row">{item.productName}</th><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.lineSubtotal)}</td>
      </tr>)}</tbody>
    </table>
    <dl className="customer-receipt-totals">
      <div><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
      <div><dt>Ongkos kirim</dt><dd>{money(order.shippingFee)}</dd></div>
      <div><dt>Total pesanan</dt><dd>{money(order.totalAmount)}</dd></div>
    </dl>
    <p><strong>{receiptPaymentNotice(payment)}</strong></p>
    <p>Stok di seluruh cabang merupakan simulasi.</p>
    {order.fulfillmentMethod !== "SELF_PICKUP" && <p>Tarif pengiriman pada alur demo digunakan untuk simulasi.</p>}
  </article>;
}

function OrderDetailContent({ order, options, ...request }) {
  const [showProof, setShowProof] = useState(false);
  const { statusLabel: currentStatus, attention } = orderConfirmationPresentation(order);
  const payment = options.payment;
  return <div className="customer-order-detail">
    <nav aria-label="Breadcrumb" className="checkout-breadcrumb"><Link to="/orders">Pesanan Saya</Link><span aria-hidden="true">/</span><span aria-current="page">Detail Pesanan</span></nav>
    <header className="customer-order-hero customer-order-row">
      <div><h1>Detail Pesanan</h1><p><strong>{order.orderCode}</strong></p>
        <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))} WIB</time>
      </div>
      <span className="customer-order-chip" data-terminal={attention}>{currentStatus}</span>
    </header>
    <div className="customer-order-detail-grid">
      <div className="customer-order-list">
        <section className="customer-order-card">
          <SectionTitle icon="box">Informasi Pesanan</SectionTitle>
          <dl className="customer-order-facts">
            <div><dt>Cabang pemenuhan</dt><dd>{branchLabel(order.branch)}</dd></div>
            <div><dt>Jumlah produk</dt><dd>{order.items.reduce((sum, item) => sum + item.quantity, 0)} unit</dd></div>
          </dl>
        </section>
        <section className="customer-order-card">
          <SectionTitle icon="cart">Produk yang Dipesan</SectionTitle>
          <ul className="customer-detail-products">
            {order.items.map(item => <li key={item.productId}>
              <span className="customer-order-icon"><Icon name="box" /></span>
              <div><strong>{item.productName}</strong><p>{item.quantity} × {money(item.unitPrice)}</p></div>
              <strong className="customer-line-total">{money(item.lineSubtotal)}</strong>
            </li>)}
          </ul>
        </section>
        <section className="customer-order-card">
          <SectionTitle icon="pin">Informasi Pengiriman</SectionTitle>
          <BatchSchedule order={order} payment={payment} />
          <dl className="customer-order-facts">
            <div><dt>Metode</dt><dd>{fulfillmentLabel(order)}</dd></div>
            {order.recipientName && <div><dt>Penerima</dt><dd>{order.recipientName}</dd></div>}
            {order.deliveryAddress && <div className="customer-order-address"><dt>Alamat pengiriman</dt><dd>{order.deliveryAddress}</dd></div>}
          </dl>
        </section>
        <section className="customer-order-card">
          <SectionTitle icon="wallet">Informasi Pembayaran</SectionTitle>
          <p className="customer-payment-label">{paymentLabel(payment)}</p>
          {options.hasProof && <button className="button button-secondary" aria-haspopup="dialog"
            onClick={() => setShowProof(true)}>Lihat Bukti Transfer</button>}
        </section>
      </div>
      <div className="customer-order-list">
        <Timeline {...request} />
        <section className="checkout-summary customer-detail-summary">
          <SectionTitle icon="wallet">Ringkasan Pesanan</SectionTitle>
          <dl>
            <div><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
            <div><dt>Ongkos kirim</dt><dd>{money(order.shippingFee)}</dd></div>
            <div className="checkout-total"><dt>Total pesanan</dt><dd>{money(order.totalAmount)}</dd></div>
          </dl>
          <p>{paymentLabel(payment)}</p>
          {options.batchExpired && <p>Jadwal pengiriman terlewat. Hubungi admin untuk menjadwalkan ulang sebelum membayar.</p>}
          <p>Stok di seluruh cabang merupakan simulasi.</p>
          {order.fulfillmentMethod !== "SELF_PICKUP" && <p>Tarif pengiriman pada alur demo digunakan untuk simulasi.</p>}
          <div className="customer-detail-actions">
            {options.eligible && <Link className="button button-primary" to={"/orders/" + order.id + "/payment"}>
              Lanjutkan Pembayaran <Icon name="arrow" size={17} />
            </Link>}
            <button className={`button ${options.eligible ? "button-secondary customer-summary-print" : "button-primary"}`} onClick={() => {
              if (request.isCurrentSession(request.sessionKey)) window.print();
            }}>Cetak Bukti Pemesanan</button>
          </div>
          <nav className="customer-detail-actions customer-summary-navigation" aria-label="Navigasi pesanan">
            <Link className="button customer-summary-outline" to="/catalog">Lanjut Belanja <Icon name="arrow" size={17} /></Link>
            <Link className="button customer-summary-outline" to="/orders">Lihat Pesanan Saya</Link>
          </nav>
        </section>
      </div>
    </div>
    <Receipt order={order} payment={payment} />
    {showProof && <ProofDialog {...request} dismiss={() => setShowProof(false)} />}
  </div>;
}

export default function OrderDetailPage() {
  return <OwnedOrderPage title="Detail Pesanan" render={props => <OrderDetailContent {...props} />} />;
}
