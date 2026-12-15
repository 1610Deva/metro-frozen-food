import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { getPayment } from "../services/payment.service";
import { useAuth } from "../context/useAuth";
import { getOrderById } from "../services/order.service";
import { isCurrentCheckoutRequest } from "../utils/checkout-quote-state";
import "./CheckoutPage.css";

function OrderContent({ title, render, orderId, accountId, sessionKey, isCurrentSession, verifySession }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const active = useRef(null);

  useEffect(() => {
    const request = { sessionKey, controller: new AbortController() };
    active.current = request;
    const isCurrent = () => isCurrentCheckoutRequest(active.current, request, isCurrentSession);

    Promise.all([getOrderById(orderId, accountId, request.controller.signal),
      getPayment(orderId, accountId, request.controller.signal)])
      .then(([order, options]) => {
        if (isCurrent()) setResult({ order, options });
      })
      .catch((error) => {
        if (!isCurrent()) return;
        setResult({ failed: true, status: error.status });
        if (error.status === 401 || error.status === 403) {
          void verifySession(sessionKey).catch(() => {});
        }
      });

    return () => {
      request.controller.abort();
      if (active.current === request) active.current = null;
    };
  }, [accountId, isCurrentSession, orderId, retry, sessionKey, verifySession]);

  if (result?.order) return render({ ...result, orderId, accountId, sessionKey, isCurrentSession, verifySession });

  let message = "Sedang memuat detail pesanan.";
  if (result?.failed) {
    switch (result.status) {
      case 400: message = "ID pesanan tidak valid."; break;
      case 401: message = "Silakan masuk kembali untuk melihat pesanan."; break;
      case 403: message = "Akun ini tidak memiliki akses ke konfirmasi pesanan."; break;
      case 404: message = "Pesanan tidak ditemukan."; break;
      default: message = "Detail pesanan belum dapat dimuat. Silakan coba lagi.";
    }
  }
  const canRetry = result?.failed && ![400, 401, 403, 404].includes(result.status);

  return (
    <section className="order-success-panel" aria-labelledby="order-confirmation-title">
      <header className="order-success-heading">
        <h1 id="order-confirmation-title">{title}</h1>
        <p role={result?.failed ? "alert" : "status"}>{message}</p>
      </header>
      <div className="order-outcome-actions">
        {canRetry && (
          <button type="button" className="button button-primary" onClick={() => {
            setResult(null);
            setRetry((value) => value + 1);
          }}>Coba Lagi</button>
        )}
        <Link to="/" className="button button-secondary">Kembali ke Beranda</Link>
      </div>
    </section>
  );
}

export default function OwnedOrderPage({ render, title }) {
  const { orderId } = useParams();
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();

  return (
    <>
      <Header />
      <main className="checkout-page">
        <div className="container checkout-inner">
          {user?.role === "CUSTOMER" && isCurrentSession(sessionKey) && (
            <OrderContent title={title} render={render}
              key={JSON.stringify([user.id, sessionKey, orderId])}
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
