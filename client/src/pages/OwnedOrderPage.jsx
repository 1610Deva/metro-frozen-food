import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import OrderSkeleton from "../components/OrderSkeleton";
import { getPayment } from "../services/payment.service";
import { useAuth } from "../context/useAuth";
import { getOrderById } from "../services/order.service";
import { isCurrentCheckoutRequest } from "../utils/checkout-quote-state";
import "./CheckoutPage.css";

function OrderContent({ title, render, orderId, accountId, sessionKey, isCurrentSession, verifySession, view }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const active = useRef(null);
  const location = useLocation();

  useEffect(() => {
    const request = { sessionKey, controller: new AbortController() };
    active.current = request;
    const isCurrent = () => isCurrentCheckoutRequest(active.current, request, isCurrentSession);

    function fail(error) {
      if (!isCurrent()) return;
      setResult({ failed: true, status: error.status });
      request.controller.abort();
      if (error.status === 401 || error.status === 403) {
        void verifySession(sessionKey).catch(() => {});
      }
    }

    getOrderById(orderId, accountId, request.controller.signal)
      .then(order => { if (isCurrent()) setResult(current => ({ ...current, order })); })
      .catch(fail);
    getPayment(orderId, accountId, request.controller.signal)
      .then(options => {
        if (typeof options?.eligible !== "boolean") throw new Error("Status pembayaran tidak valid.");
        if (isCurrent()) setResult(current => ({ ...current, options }));
      })
      .catch(fail);

    return () => {
      request.controller.abort();
      if (active.current === request) active.current = null;
    };
  }, [accountId, isCurrentSession, orderId, retry, sessionKey, verifySession]);

  if (result?.order && result.options) {
    return render({ ...result, orderId, accountId, sessionKey, isCurrentSession, verifySession });
  }

  const paymentView = view === "payment";
  let heading = title;
  let message = result?.order ? "Pesanan ditemukan. Sedang memeriksa status pembayaran." : "Sedang memuat detail pesanan.";
  if (result?.failed) {
    switch (result.status) {
      case 400: heading = "Tautan pesanan tidak valid"; message = "Buka kembali pesanan dari riwayat."; break;
      case 401: heading = "Sesi berakhir"; message = "Masuk kembali untuk membuka pesanan ini."; break;
      case 403: heading = "Akses pesanan ditolak"; message = "Gunakan akun pelanggan yang terkait dengan pesanan."; break;
      case 404: heading = "Pesanan tidak ditemukan"; message = "Periksa kembali pesanan yang tersedia di riwayat."; break;
      default:
        heading = paymentView ? "Pembayaran belum dapat dimuat" : "Pesanan belum dapat dimuat";
        message = "Koneksi atau layanan sedang bermasalah. Silakan coba lagi.";
    }
  }
  const canRetry = result?.failed && ![400, 401, 403, 404].includes(result.status);

  if (!result?.failed) return <>
    <h1 className="sr-only">{title}</h1>
    <OrderSkeleton variant="hero" />
    <OrderSkeleton variant="detail" message={message} />
  </>;

  return (
    <section className="order-success-panel owned-order-state" aria-labelledby="order-confirmation-title">
      <header className="order-success-heading">
        <span className="order-outcome-icon" data-attention={Boolean(result?.failed)}><Icon name={paymentView ? "wallet" : "box"} size={26} /></span>
        <h1 id="order-confirmation-title">{heading}</h1>
        <p role={result?.failed ? "alert" : "status"}>{message}</p>
      </header>
      <div className="order-outcome-actions">
        {canRetry && (
          <button type="button" className="button button-primary" onClick={() => {
            setResult(null);
            setRetry((value) => value + 1);
          }}>Coba Lagi</button>
        )}
        {result?.status === 401 && <Link to="/masuk" state={{ from: location }} className="button button-primary">Masuk Kembali</Link>}
        <Link to="/orders" className="button button-secondary">Kembali ke Pesanan Saya</Link>
      </div>
    </section>
  );
}

export default function OwnedOrderPage({ render, title, view }) {
  const { orderId } = useParams();
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();

  return (
    <>
      <Header />
      <main className="checkout-page">
        <div className="container checkout-inner">
          {user?.role === "CUSTOMER" && isCurrentSession(sessionKey) && (
            <OrderContent title={title} render={render} view={view}
              key={JSON.stringify([user.id, sessionKey, orderId, view])}
              orderId={orderId}
              accountId={user.id}
              sessionKey={sessionKey}
              isCurrentSession={isCurrentSession}
              verifySession={verifySession}
            />
          )}
        </div>
      </main>
      <Footer showBranchDirectory />
    </>
  );
}
