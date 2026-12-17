import Loading from "../components/Loading";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import BranchRecommendation from "../components/BranchRecommendation";
import BranchSelectionDialog from "../components/BranchSelectionDialog";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import CheckoutProgress from "../components/CheckoutProgress";
import { useAuth } from "../context/useAuth";
import { api } from "../lib/api";
import { readOrderAttempt } from "../utils/order-attempt";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { branchLabel } from "../utils/branch-display";
import { formatRupiah } from "../utils/currency";
import { checkoutBlockReason } from "../utils/checkout";
import "./CartPage.css";

const BRANCH_MESSAGES = {
  mismatch: "Cabang keranjang berbeda dari cabang pilihan. Sesuaikan cabang sebelum menambah jumlah.",
  unavailable: "Cabang keranjang sudah tidak tersedia. Pilih cabang aktif untuk memeriksa kecocokan.",
  unverified: "Cabang keranjang belum dapat diverifikasi.",
};

function CartImage({ imageUrl }) {
  const [failedImage, setFailedImage] = useState(null);
  return (
    <div className="cart-page-image">
      {imageUrl && failedImage !== imageUrl
        ? <img src={imageUrl} alt="" onError={() => setFailedImage(imageUrl)} />
        : <Icon name="box" size={25} />}
    </div>
  );
}

function CartProductRow({ item, position, isRefreshing, increaseDisabled, isEditing, onChange, onRemove }) {
  const { product, quantity, unitPrice, lineCents, inventory, issue, productId } = item;
  const name = product?.name ?? `Produk ${position} · Informasi belum tersedia`;

  return (
    <li className="cart-page-row">
      <div className="cart-page-product">
        <CartImage imageUrl={product?.imageUrl} />
        <div>
          <h3>{name}</h3>
          <p>{unitPrice === null ? "Harga satuan belum tersedia" : `${formatRupiah(unitPrice)} per unit`}</p>
          {isRefreshing
            ? <p><span className="skeleton-block inline-block h-3 w-28 max-w-full" aria-hidden="true" /></p>
            : issue
              ? <p className="cart-page-issue">{issue}. Kurangi jumlah atau hapus produk bila perlu.</p>
              : <p>Stok simulasi: {inventory.quantity} unit</p>}
        </div>
      </div>
      <div className="cart-page-quantity">
        <span className="cart-page-mobile-label">Jumlah</span>
        <div className="cart-page-quantity-control">
          <button type="button" aria-label={`Kurangi jumlah ${name}`} disabled={quantity <= 1 || isEditing}
            onClick={() => onChange(productId, quantity - 1)}>
            <Icon name="minus" size={16} />
          </button>
          <span>{quantity}</span>
          <button type="button" aria-label={`Tambah jumlah ${name}`} disabled={increaseDisabled}
            onClick={() => onChange(productId, quantity + 1)}>
            <Icon name="plus" size={16} />
          </button>
        </div>
      </div>
      <div className="cart-page-line-subtotal">
        <span className="cart-page-mobile-label">Subtotal</span>
        <strong>{lineCents === null ? "Belum tersedia" : formatRupiah(lineCents / 100)}</strong>
        <button type="button" className="cart-page-remove" aria-label={`Hapus ${name}`} disabled={isEditing}
          onClick={() => onRemove(productId)}>
          <Icon name="trash" size={15} /> Hapus
        </button>
      </div>
    </li>
  );
}

function CartSummary({ count, estimatedSubtotal, isRefreshing, checkoutBlocked }) {
  const subtotal = estimatedSubtotal === null
    ? isRefreshing ? <><span className="skeleton-block inline-block h-3 w-20 max-w-full opacity-50" aria-hidden="true" />
      <span className="sr-only">Memuat harga…</span></> : "Belum tersedia"
    : formatRupiah(estimatedSubtotal);

  return (
    <aside className="cart-page-summary" aria-labelledby="cart-summary-title">
      <h2 id="cart-summary-title">Ringkasan Belanja</h2>
      <dl>
        <div><dt>Subtotal ({count} item)</dt><dd>{subtotal}</dd></div>
        <div><dt>Ongkos kirim</dt><dd>Belum dihitung</dd></div>
        <div className="cart-page-total"><dt>Total sementara</dt><dd>{subtotal}</dd></div>
      </dl>
      <p>Ongkos kirim akan ditentukan setelah metode pengiriman dipilih.</p>
      {checkoutBlocked ? (
        <>
          <button type="button" className="button button-primary button-wide" disabled aria-describedby="cart-checkout-note">
            Lanjut ke Checkout <Icon name="arrow" size={17} />
          </button>
          <p id="cart-checkout-note">{checkoutBlocked}</p>
        </>
      ) : (
        <Link className="button button-primary button-wide" to="/checkout">
          Lanjut ke Checkout <Icon name="arrow" size={17} />
        </Link>
      )}
      <Link to="/products" className="button button-wide cart-page-continue">Lanjut Belanja</Link>
    </aside>
  );
}

function UnfinishedPayment({ accountId, sessionKey, isCurrentSession }) {
  const navigate = useNavigate();
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    api("/orders/unfinished-payment", {
      headers: { "X-Checkout-Account": accountId }, signal: controller.signal,
    }).then(({ data }) => {
      if (isCurrent()) setResult({ orderId: data.order?.id });
    }).catch(() => {
      if (isCurrent()) setResult({ failed: true });
    });
    return () => controller.abort();
  }, [accountId, isCurrentSession, retry, sessionKey]);

  function refresh() {
    setResult(null);
    setRetry(value => value + 1);
  }

  useEffect(() => {
    function onPageShow(event) {
      if (event.persisted) refresh();
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function resumePayment() {
    if (!result?.orderId || !isCurrentSession(sessionKey)) return;
    try {
      navigate(readOrderAttempt(accountId) ? "/checkout" : "/orders/" + encodeURIComponent(result.orderId) + "/payment");
    } catch {
      setResult({ failed: true });
    }
  }

  if (!isCurrentSession(sessionKey)) return null;
  return <>
    <div className="cart-page-live" role="status">{!result && <Loading variant="inline" message="Memeriksa pembayaran tertunda…" announce={false} />}</div>
    {result?.failed && <div className="cart-page-live" role="alert">
      <p>Pembayaran tertunda belum dapat diperiksa. Jika masalah berlanjut, periksa status checkout.</p>
      <button type="button" className="button button-secondary" onClick={refresh}>Coba lagi</button>
    </div>}
    {result?.orderId && <section className="cart-payment-notice" aria-labelledby="cart-payment-title">
      <span className="cart-payment-icon"><Icon name="wallet" size={22} /></span>
      <div>
        <h2 id="cart-payment-title">Selesaikan Pembayaran Pesananmu</h2>
        <p>Ada pesanan yang masih memerlukan pilihan pembayaran. Stok untuk pesanan tersebut sudah dialokasikan.</p>
      </div>
      <button type="button" className="button button-primary" onClick={resumePayment}>
        Lanjutkan Pembayaran <Icon name="arrow" size={17} />
      </button>
    </section>}
  </>;
}

export default function CartPage() {
  const { user, sessionKey, isCurrentSession } = useAuth();
  const [hasOrderAttempt] = useState(() => {
    try {
      return Boolean(user?.id && readOrderAttempt(user.id));
    } catch {
      return false;
    }
  });
  const { selectedBranch } = useBranch();
  const cart = useCart();
  const {
    cartItems, cartCount, cartBranch, branchCompatibility, estimatedSubtotal,
    isRefreshing, pending, updateQuantity, removeItem, clearCart, retryCart,
  } = cart;
  const [feedback, setFeedback] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [branchTrigger, setBranchTrigger] = useState(null);
  const headingRef = useRef(null);
  const clearButtonRef = useRef(null);
  const restoreHeading = useRef(false);
  const restoreClearButton = useRef(false);
  const feedbackVersion = useRef(0);
  const empty = cartItems.length === 0;
  const branch = cartBranch ?? (empty ? selectedBranch : null);

  useEffect(() => {
    if (!restoreHeading.current) return;
    headingRef.current?.focus();
    restoreHeading.current = false;
  }, [cartCount, feedback]);

  useEffect(() => {
    if (!confirmClear && restoreClearButton.current) {
      clearButtonRef.current?.focus();
      restoreClearButton.current = false;
    }
  }, [confirmClear]);

  async function changeQuantity(productId, quantity) {
    const version = ++feedbackVersion.current;
    setFeedback(null);
    const result = await updateQuantity(productId, quantity);
    if (version !== feedbackVersion.current) return;
    setFeedback(result.ok
      ? { ok: true, message: "Jumlah produk diperbarui." }
      : result);
  }

  async function removeProduct(productId) {
    const version = ++feedbackVersion.current;
    setConfirmClear(false);
    setFeedback(null);
    const result = await removeItem(productId);
    if (version !== feedbackVersion.current) return;
    restoreHeading.current = result.ok;
    setFeedback(result.ok ? { ok: true, message: "Produk dihapus dari keranjang." } : result);
  }

  async function confirmClearCart() {
    const version = ++feedbackVersion.current;
    setFeedback(null);
    const result = await clearCart();
    if (version !== feedbackVersion.current) return;
    if (result.ok) setConfirmClear(false);
    restoreHeading.current = result.ok;
    setFeedback(result.ok ? { ok: true, message: "Keranjang dikosongkan." } : result);
  }

  return (
    <>
      <Header />
      <main className="cart-page">
        <div className="container cart-page-inner">
          <nav className="cart-page-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Beranda</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Keranjang</span>
          </nav>

          <div className="cart-page-hero">
            <div>
              <p className="eyebrow">01 / Checkout</p>
              <h1>Keranjang Belanja</h1>
              <p>Periksa kembali produk pilihanmu sebelum checkout.</p>
            </div>
            <CheckoutProgress stage="cart" />
          </div>

          {user?.role === "CUSTOMER" && <UnfinishedPayment key={JSON.stringify([user.id, sessionKey])}
            accountId={user.id} sessionKey={sessionKey} isCurrentSession={isCurrentSession} />}

          <section className="cart-page-branch" aria-labelledby="cart-branch-title">
            <span className="cart-page-branch-icon"><Icon name="pin" size={21} /></span>
            <div className="cart-page-branch-copy">
              <h2 id="cart-branch-title">Cabang pemenuhan</h2>
              <p>{branch ? branchLabel(branch) : empty ? "Belum dipilih" : "Cabang belum terverifikasi"}</p>
              {!empty && BRANCH_MESSAGES[branchCompatibility] && (
                <p role="status">{BRANCH_MESSAGES[branchCompatibility]}</p>
              )}
            </div>
            <button type="button" className="button button-secondary" aria-haspopup="dialog"
              onClick={(event) => setBranchTrigger(event.currentTarget)}>
              Ubah cabang
            </button>
            {!empty && !hasOrderAttempt && cart.canManageCart && <BranchRecommendation />}
          </section>

          <div className="cart-page-live" role={feedback?.ok === false ? "alert" : "status"}>
            {feedback?.message}
          </div>

          {hasOrderAttempt && (
            <p><Link to="/checkout">Periksa status pesanan tertunda</Link></p>
          )}
          {empty ? (
            <section className="cart-page-empty" aria-labelledby="cart-empty-title">
              <span className="cart-page-empty-icon"><Icon name="cart" size={33} /></span>
              <h2 id="cart-empty-title" ref={headingRef} tabIndex={-1}>Keranjang Kosong</h2>
              <p>Belum ada produk di keranjang. Temukan favoritmu di katalog.</p>
              <Link to="/products" className="button button-primary">Jelajahi Produk <Icon name="arrow" size={17} /></Link>
            </section>
          ) : (
            <div className="cart-page-columns">
              <section className="cart-page-items" aria-labelledby="cart-items-title">
                <div className="cart-page-items-head">
                  <div>
                    <h2 id="cart-items-title" ref={headingRef} tabIndex={-1}>Produk di keranjang</h2>
                    <p>{cartCount} item</p>
                  </div>
                  <button type="button" className="button button-secondary" disabled={isRefreshing || Boolean(pending)}
                    onClick={retryCart}>
                    Periksa ulang
                  </button>
                </div>
                <div className="cart-page-live" role="status">
                  {isRefreshing && <Loading variant="inline" message="Memeriksa produk dan stok keranjang…" announce={false} />}
                  {!isRefreshing && pending === "quantity" && <Loading variant="inline" message="Memeriksa jumlah terhadap stok…" announce={false} />}
                  {!isRefreshing && pending === "edit" && <Loading variant="inline" message="Memverifikasi sesi pelanggan…" announce={false} />}
                </div>
                <div className="cart-page-columns-label" aria-hidden="true">
                  <span>Produk</span><span>Jumlah</span><span>Subtotal</span>
                </div>
                <ul className="cart-page-products">
                  {cartItems.map((item, index) => (
                    <CartProductRow key={item.productId} item={item} position={index + 1}
                      isRefreshing={isRefreshing} increaseDisabled={Boolean(pending) || branchCompatibility !== "matched"}
                      isEditing={pending === "edit"}
                      onChange={changeQuantity} onRemove={removeProduct} />
                  ))}
                </ul>
                <div className="cart-page-items-foot">
                  <p>Seluruh stok merupakan simulasi, termasuk pada cabang yang mewakili toko aktual.</p>
                  {confirmClear ? (
                    <div className="cart-page-clear-panel">
                      <p>Hapus semua produk dari keranjang?</p>
                      <button type="button" className="button button-secondary" autoFocus disabled={pending === "edit"}
                        onClick={() => {
                          restoreClearButton.current = true;
                          setConfirmClear(false);
                        }}>Batal</button>
                      <button type="button" className="button button-primary" disabled={pending === "edit"}
                        onClick={confirmClearCart}>Ya, kosongkan</button>
                    </div>
                  ) : (
                    <button type="button" className="cart-page-remove" ref={clearButtonRef} disabled={pending === "edit"}
                      onClick={() => setConfirmClear(true)}>
                      Kosongkan keranjang
                    </button>
                  )}
                </div>
              </section>
              <CartSummary count={cartCount} estimatedSubtotal={estimatedSubtotal} isRefreshing={isRefreshing}
                checkoutBlocked={checkoutBlockReason(cart)} />
            </div>
          )}
        </div>
      </main>
      <Footer showBranchDirectory />
      {branchTrigger && (
        <BranchSelectionDialog
          initialBranchId={cartBranch?.id ?? selectedBranch?.id}
          trigger={branchTrigger}
          onDismiss={() => setBranchTrigger(null)}
        />
      )}
    </>
  );
}
