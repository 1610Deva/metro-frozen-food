import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Icon from "../components/Icon";
import OrderSkeleton from "../components/OrderSkeleton";
import { useAuth } from "../context/useAuth";
import { getOrders } from "../services/order.service";
import { METHODS } from "../utils/checkout";
import { isCurrentCheckoutRequest } from "../utils/checkout-quote-state";
import { formatRupiah } from "../utils/currency";
import { orderConfirmationPresentation } from "../utils/order-confirmation";
import { orderDate, paymentLabel } from "../utils/order-display";
import "./CustomerOrders.css";

const tabs = [
  ["", "Semua"], ["awaiting-payment", "Menunggu Pembayaran"], ["processing", "Diproses"],
  ["completed", "Selesai"], ["cancelled", "Dibatalkan"],
];

function OrderCard({ order }) {
  const href = "/orders/" + order.id;
  const { statusLabel, attention } = orderConfirmationPresentation(order);
  return <article className="customer-order-card">
    <header className="customer-order-row">
      <div><h2>{order.orderCode}</h2><time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))} WIB</time></div>
      <span className="customer-order-chip" data-terminal={attention}>{statusLabel}</span>
    </header>
    <ul className="customer-order-preview">
      {order.items.map(item => <li key={item.productId}>
        <span className="customer-order-icon"><Icon name="box" /></span>
        <div><strong>{item.productName}</strong><p>{item.quantity} × {formatRupiah(Number(item.unitPrice))}</p></div>
      </li>)}
    </ul>
    {order.distinctItems > order.items.length && <p>+{order.distinctItems - order.items.length} produk lainnya</p>}
    <div className="customer-order-row customer-order-card-footer">
      <div>
        <p>{order.quantity} unit · {METHODS.find(method => method.id === order.fulfillmentMethod)?.label}</p>
        <p>{paymentLabel(order.payment)}</p>
        <p className="customer-order-total">Total pesanan <strong>{formatRupiah(Number(order.totalAmount))}</strong></p>
      </div>
      <div className="customer-order-actions">
        <Link className="button button-secondary" to={href}>Lihat Detail</Link>
        {order.canResumePayment && <Link className="button button-primary" to={href + "/payment"}>Lanjutkan Pembayaran</Link>}
      </div>
    </div>
  </article>;
}

function OrderResults({ query, setPage, auth, onSettled }) {
  const { account, sessionKey, isCurrentSession, verifySession } = auth;
  const { page, category, search } = query;
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    const request = { controller, sessionKey };
    const current = () => isCurrentCheckoutRequest(request, request, isCurrentSession);
    getOrders({ page, category: category || undefined, search: search || undefined }, account, controller.signal)
      .then(data => {
        if (!current()) return;
        setResult({ data });
        onSettled(sessionKey);
      })
      .catch(error => {
        if (!current()) return;
        setResult({ failed: true });
        onSettled(sessionKey);
        if ([401, 403].includes(error.status)) void verifySession(sessionKey).catch(() => {});
      });
    return () => controller.abort();
  }, [page, category, search, account, sessionKey, isCurrentSession, verifySession, retry, onSettled]);

  if (!result) return <OrderSkeleton message="Memuat pesanan…" />;
  if (result.failed) return <section className="customer-order-card customer-order-feedback" aria-label="Kesalahan riwayat pesanan">
    <span className="customer-order-icon"><Icon name="box" /></span>
    <h2>Riwayat pesanan belum tersedia</h2>
    <p role="alert">Pesanan belum dapat dimuat.</p>
    <button className="button button-secondary" onClick={() => { setResult(null); setRetry(value => value + 1); }}>Coba lagi</button>
  </section>;
  const { orders, meta } = result.data;
  return <>
    {!orders.length && <section className="customer-order-card customer-order-feedback">
      <span className="customer-order-icon"><Icon name={search || category ? "search" : "box"} /></span>
      <h2>{search || category ? "Tidak ada pesanan yang cocok" : "Belum ada pesanan di halaman ini"}</h2>
      {meta.total === 0 && !search && !category && <Link className="button button-secondary" to="/catalog">Jelajahi katalog</Link>}
    </section>}
    <div className="customer-order-list">{orders.map(order => <OrderCard key={order.id} order={order} />)}</div>
    {(meta.totalPages > 1 || page > 1) && <nav className="customer-order-pagination" aria-label="Halaman pesanan">
      <button className="button button-secondary" disabled={page <= 1} onClick={() => setPage(Math.max(1, Math.min(page - 1, meta.totalPages)))}>Sebelumnya</button>
      <span>Halaman {page} dari {Math.max(1, meta.totalPages)}</span>
      <button className="button button-secondary" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Berikutnya</button>
    </nav>}
  </>;
}

export default function OrderHistoryPage() {
  const [params, setParams] = useSearchParams();
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const [readySession, setReadySession] = useState(null);
  const search = (params.get("search") ?? "").trim().slice(0, 100);
  const category = tabs.find(([value]) => value === params.get("category"))?.[0] ?? "";
  const rawPage = params.get("page") ?? "";
  const page = /^[1-9][0-9]{0,6}$/.test(rawPage) && Number(rawPage) <= 1_000_000 ? Number(rawPage) : 1;
  function change(next) {
    const query = { search, category, page: 1, ...next };
    setParams(Object.entries(query).filter(([key, value]) => value && (key !== "page" || value > 1)));
  }
  return <>
    <Header />
    <main className="customer-orders"><div className="container customer-orders-inner">
      <nav aria-label="Breadcrumb" className="checkout-breadcrumb"><Link to="/">Beranda</Link><span>/</span><span aria-current="page">Pesanan Saya</span></nav>
      {readySession === sessionKey ? <>
      <header className="customer-order-hero"><h1>Pesanan Saya</h1><p>Lacak pesanan, lanjutkan pembayaran, dan cetak bukti pemesanan.</p></header>
      <form key={search} className="customer-order-search" onSubmit={event => {
        event.preventDefault();
        change({ search: new FormData(event.currentTarget).get("search").trim() });
      }}>
        <label htmlFor="customer-order-search">Kode pesanan</label>
        <div className="customer-order-search-row">
          <input id="customer-order-search" name="search" type="search" maxLength={100} defaultValue={search} placeholder="Cari kode pesanan" />
          <button className="button button-primary" type="submit"><Icon name="search" size={17} /> Cari</button>
        </div>
      </form>
      <nav className="customer-order-actions customer-order-filters" aria-label="Filter pesanan">
        {tabs.map(([value, label]) => <button key={value} type="button" className="button button-secondary"
          aria-pressed={category === value} onClick={() => change({ category: value })}>{label}</button>)}
      </nav>
      </> : <><h1 className="sr-only">Pesanan Saya</h1><OrderSkeleton variant="controls" /></>}
      {user?.role === "CUSTOMER" && isCurrentSession(sessionKey) && <OrderResults
        key={JSON.stringify([user.id, sessionKey, page, category, search])}
        query={{ page, category, search }} setPage={value => change({ page: value })}
        auth={{ account: user.id, sessionKey, isCurrentSession, verifySession }} onSettled={setReadySession} />}
    </div></main>
    <Footer showBranchDirectory />
  </>;
}
