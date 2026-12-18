import Loading from "../components/Loading";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useOutletContext } from "react-router";
import CheckoutDeliveryLocation from "../components/CheckoutDeliveryLocation";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import CheckoutProgress from "../components/CheckoutProgress";
import OrderConfirmationDialog from "../components/OrderConfirmationDialog";
import OrderSuccessPanel from "../components/OrderSuccessPanel";
import { useAuth } from "../context/useAuth";
import { useCart } from "../context/useCart";
import { useCheckoutValidation } from "../context/useCheckoutValidation";
import { useOrderSubmission } from "../context/useOrderSubmission";
import { getCheckoutDistricts } from "../services/checkout.service";
import { sameOrderCart } from "../utils/order-attempt";
import { batchWindow } from "../utils/order-display";
import { branchLabel } from "../utils/branch-display";
import { checkoutBlockReason, checkoutRequest, METHODS } from "../utils/checkout";
import { checkoutQuoteKey, reviewedQuoteChanged } from "../utils/checkout-quote-state";
import { formatRupiah, priceMinorUnits } from "../utils/currency";
import "./CheckoutPage.css";

const money = (value) => value == null ? "Belum tersedia" : formatRupiah(Number(value));

function TariffComparison({ comparison }) {
  const difference = Number(comparison.directMinusBatch);
  let differenceLabel = "Kedua tarif sama.";
  if (difference !== 0) {
    const direction = difference > 0 ? "lebih rendah" : "lebih tinggi";
    differenceLabel = `Tarif gabungan ${direction} ${money(Math.abs(difference))}.`;
  }
  return (
    <div className="checkout-tariff-comparison">
      <strong>Perbandingan tarif pelanggan</strong>
      <p>Langsung {money(comparison.directShippingFee)} · Gabungan {money(comparison.batchShippingFee)}</p>
      <p>{differenceLabel}</p>
    </div>
  );
}

function CheckoutField({ name, label, error, multiline, options, helper, ...props }) {
  const id = `checkout-${name}`;
  const control = {
    ...props, id, name,
    "aria-invalid": Boolean(error),
    "aria-describedby": [helper && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className="checkout-field">
      <label htmlFor={id}>{label}</label>
      {options ? <select {...control}>
        <option value="">Pilih kecamatan tujuan</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select> : multiline ? <textarea {...control} rows={3} /> : <input {...control} />}
      {helper && <p id={`${id}-help`} className="checkout-help">{helper}</p>}
      {error && <p id={`${id}-error`} className="checkout-field-error">{error}</p>}
    </div>
  );
}

function CheckoutSummary({ cart, snapshot, method, orderEnabled, retry, onCreateOrder }) {
  const slot = snapshot?.quote.batchSlot;
  const items = snapshot?.items ?? cart.cartItems.map((item, index) => ({
    ...item,
    productName: item.product?.name ?? `Produk ${index + 1}`,
    lineSubtotal: item.lineCents === null ? null : item.lineCents / 100,
  }));
  const subtotal = snapshot?.subtotal ?? cart.estimatedSubtotal;
  const pickup = method?.id === "SELF_PICKUP";
  const shippingFee = snapshot?.shippingFee ?? (pickup ? 0 : null);
  const total = snapshot?.total ?? (pickup ? subtotal : null);
  const branch = snapshot?.branch ?? cart.cartBranch;

  return (
    <aside className="checkout-summary" aria-labelledby="checkout-summary-title">
      <div className="checkout-summary-heading">
        <h2 id="checkout-summary-title">Ringkasan Pesanan</h2>
        <span>{cart.cartCount} item</span>
      </div>
      <ul className="checkout-summary-items">
        {items.map(({ productId, productName, quantity, lineSubtotal }) => (
          <li key={productId}><span>{productName} × {quantity}</span><strong>{money(lineSubtotal)}</strong></li>
        ))}
      </ul>
      <dl>
        <div>
          <dt>Cabang</dt>
          <dd>{branchLabel(branch)}
            {!retry && <Link className="checkout-change-branch" to="/cart#cart-branch-title">Ubah cabang</Link>}
          </dd>
        </div>
        <div><dt>Metode</dt><dd>{method?.label ?? "Belum dipilih"}</dd></div>
        <div><dt>{snapshot ? "Subtotal terverifikasi" : "Estimasi subtotal"}</dt><dd>{money(subtotal)}</dd></div>
        <div><dt>Ongkos kirim</dt><dd>{shippingFee !== null ? money(shippingFee) : "Belum dihitung"}</dd></div>
        <div className="checkout-total"><dt>Total sementara</dt>
          <dd>{money(total)}</dd>
        </div>
      </dl>
      {snapshot && (
        <>
          <ul className="checkout-quote-conditions">
            {snapshot.quote.conditions.map((condition) => <li key={condition}>{condition}</li>)}
          </ul>
          {snapshot.quote.comparison && <TariffComparison comparison={snapshot.quote.comparison} />}
        </>
      )}
      <p>Stok di semua cabang merupakan data simulasi, termasuk cabang yang mewakili toko aktual.</p>
      {method?.id === "BATCH_DELIVERY" && <div className="checkout-batch-notice" id="checkout-batch-notice" role="status">
        <strong>{slot ? "Rencana pengiriman demo · " + slot.zoneCode : "Pengiriman gabungan"}</strong>
        {slot ? <>
          <p>{batchWindow(slot)}</p>
          <p>Transfer demo saja. Jadwal dua hari sekali, bergantung pada pesanan searah dan konfirmasi admin. Waktu pengiriman belum dijamin.</p>
        </> : <p>{snapshot ? "Slot demo belum tersedia untuk cabang dan kecamatan ini. Periksa kecamatan, ubah cabang di Keranjang, atau pilih metode lain."
          : "Hitung ongkir untuk memeriksa ketersediaan slot demo."}</p>}
      </div>}
      <button type="button" className="button button-primary button-wide" disabled={!orderEnabled}
        aria-describedby={method?.id === "BATCH_DELIVERY" ? "checkout-batch-notice" : undefined} onClick={onCreateOrder}>
        {retry ? "Kirim ulang data asli" : "Lanjut ke Pembayaran"} <Icon name="arrow" size={17} />
      </button>
      <p>Melanjutkan akan membuat pesanan berstatus menunggu verifikasi dan mengalokasikan stok. Anda memilih cara bayar pada halaman berikutnya.</p>
      <Link className="button button-wide checkout-back" to="/cart">Kembali ke Keranjang</Link>
    </aside>
  );
}

function CheckoutFeedback({ validation, cartItems, priceChanges, acknowledge, busy }) {
  const noticeRef = useRef(null);
  useEffect(() => {
    if (validation.status === "error") noticeRef.current?.focus();
  }, [validation]);

  if (validation.status === "error") {
    return (
      <div className="checkout-feedback checkout-feedback-error" tabIndex={-1} ref={noticeRef} role="alert">
        <p>{validation.message}</p>
        {validation.fields?.body && <p>{validation.fields.body}</p>}
        {validation.fields?.branchId && <p>{validation.fields.branchId}</p>}
        {validation.fields?.items && <p>{validation.fields.items}</p>}
        {validation.issues?.length > 0 && (
          <ul>
            {validation.issues.map((issue, index) => (
              <li key={`${issue.code}-${issue.productId ?? index}`}>
                {issue.productId && (
                  <strong>
                    {issue.productName ?? cartItems.find((item) => item.productId === issue.productId)?.product?.name ?? "Produk tidak tersedia"}
                    {issue.requestedQuantity != null && ` · diminta ${issue.requestedQuantity} unit`}
                    {issue.availableQuantity != null && ` · tersedia ${issue.availableQuantity} unit`}
                    {" "}
                  </strong>
                )}
                {issue.message}
              </li>
            ))}
          </ul>
        )}
        {(validation.fields?.branchId || validation.issues?.length > 0) && (
          <Link to="/cart#cart-branch-title">Periksa produk atau ubah cabang di Keranjang</Link>
        )}
      </div>
    );
  }
  if (validation.status !== "success") return null;

  const { snapshot } = validation;
  const revised = reviewedQuoteChanged(validation.previousReviewed, snapshot);
  return (
    <div className="checkout-feedback">
      <p role="status">
        Kuotasi pesanan sudah dihitung.
        {snapshot.quote.policySource === "DEMO" && " Ongkir memakai tarif demo."}
        {snapshot.quote.provisional && " Tarif gabungan bersifat sementara."}
      </p>
      {revised && (
        <div>
          <p>
            Kuotasi berubah sejak terakhir ditinjau. Total sebelumnya {money(validation.previousReviewed.total)}
            {" "}dan total terbaru {money(snapshot.total)}.
          </p>
          {validation.previousReviewed.shippingFee !== snapshot.shippingFee && (
            <p>Ongkir sebelumnya {money(validation.previousReviewed.shippingFee)} dan ongkir terbaru {money(snapshot.shippingFee)}.</p>
          )}
        </div>
      )}
      {priceChanges.length > 0 && (
        <div className="checkout-price-change">
          <strong role="status">Periksa harga terbaru sebelum melanjutkan.</strong>
          <ul>{priceChanges.map(({ productId, name, previous, latest }) => (
            <li key={productId}>{name}: {money(previous)} → {money(latest)} per unit</li>
          ))}</ul>
        </div>
      )}
      <label className="checkout-quote-review">
        <input type="checkbox" checked={validation.acknowledged} disabled={busy}
          onChange={(event) => acknowledge(event.target.checked)} />
        Saya telah meninjau harga, ongkir, dan total sementara pada kuotasi ini.
      </label>
    </div>
  );
}

function OrderStatus({ submission }) {
  const { attempt, feedback, busy, recover, storageError } = submission;
  const headingRef = useRef(null);
  const message = feedback?.message;

  useEffect(() => {
    if (message) headingRef.current?.focus();
  }, [message]);

  if (!attempt && !feedback && !busy && !storageError) return null;
  return (
    <section className="checkout-card checkout-order-status" aria-labelledby="order-status-title" aria-busy={busy}>
      <h2 ref={headingRef} tabIndex={-1} id="order-status-title">Status pembuatan pesanan</h2>
      {busy && <Loading variant="inline" message="Sedang memproses permintaan pesanan…" />}
      {attempt && <p>Periksa status sebelum mengirim ulang. Setelah memuat ulang, masukkan kembali detail asli jika diperlukan.</p>}
      {storageError && <p role="alert">{storageError}</p>}
      {message && <p role="alert">{message}</p>}
      {feedback?.issues?.length > 0 && (
        <ul>
          {feedback.issues.map((issue, index) => (
            <li key={issue.productId ?? index}>
              {issue.productName && <strong>{issue.productName} · </strong>}
              {issue.message}
              {Number.isInteger(issue.availableQuantity) && " Tersedia " + issue.availableQuantity + " unit."}
            </li>
          ))}
        </ul>
      )}
      <div className="checkout-actions">
        {(attempt || storageError) && (
          <button className="button button-secondary" type="button" disabled={busy} onClick={() => void recover()}>
            Periksa status pesanan
          </button>
        )}
        {feedback?.issues?.length > 0 && <Link to="/cart">Kembali ke Keranjang</Link>}
      </div>
    </section>
  );
}

function emptyDraft(user) {
  return {
    fulfillmentMethod: "",
    recipientName: (user?.name ?? "").slice(0, 150),
    recipientPhone: user?.phone ?? "",
    deliveryAddress: "",
    deliveryArea: "",
    coordinates: null,
  };
}

function CheckoutDraftSession() {
  const [draft, setDraft] = useState(null);
  return <Outlet context={{ draft, setDraft }} />;
}

export function CheckoutDraftScope() {
  const { sessionKey } = useAuth();
  return <CheckoutDraftSession key={sessionKey} />;
}

export default function CheckoutPage() {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const cart = useCart();
  const { draft: savedDraft, setDraft } = useOutletContext();
  const draft = savedDraft ?? emptyDraft(user);
  const [revision, setRevision] = useState(0);
  const [confirmation, setConfirmation] = useState(null);
  const [districtRevision, setDistrictRevision] = useState(0);
  const [districtResult, setDistrictResult] = useState(null);
  const reviewed = useRef(null);

  const blocked = checkoutBlockReason(cart);
  const switchingBranch = cart.pending === "branch";
  const draftKey = checkoutQuoteKey(sessionKey, revision, cart, blocked);
  const { validation, checkOrder, cancelValidation, acknowledge } = useCheckoutValidation(draftKey);
  const snapshot = validation.status === "success" ? validation.snapshot : null;
  const fields = validation.fields ?? {};
  const method = METHODS.find(({ id }) => id === draft.fulfillmentMethod);
  const delivery = Boolean(method && method.id !== "SELF_PICKUP");
  const districtState = districtResult?.sessionKey === sessionKey && districtResult.revision === districtRevision
    ? districtResult
    : { status: "loading", districts: [] };
  useEffect(() => {
    const controller = new AbortController();
    getCheckoutDistricts(controller.signal).then((districts) => {
      if (isCurrentSession(sessionKey) && !controller.signal.aborted) {
        setDistrictResult({
          sessionKey, revision: districtRevision, status: "ready",
          districts: [...districts].sort((a, b) => a.localeCompare(b, "id-ID")),
        });
      }
    }).catch((error) => {
      if (!isCurrentSession(sessionKey) || controller.signal.aborted) return;
      if (error.status === 401 || error.status === 403) void verifySession(sessionKey).catch(() => {});
      setDistrictResult({ sessionKey, revision: districtRevision, status: "error", districts: [] });
    });
    return () => controller.abort();
  }, [sessionKey, districtRevision, isCurrentSession, verifySession]);
  function resetQuote() {
    reviewed.current = null;
    cancelValidation();
    setRevision((version) => version + 1);
  }
  const submission = useOrderSubmission(cart, () => {
    resetQuote();
    setDraft(emptyDraft());
  }, resetQuote);
  const currentInput = checkoutRequest(draft, cart);
  if (delivery && draft.deliveryArea && districtState.status === "ready" &&
    !districtState.districts.includes(draft.deliveryArea)) {
    currentInput.fields.deliveryArea = "Pilih kecamatan tujuan dari daftar yang tersedia.";
  }
  const retry = Boolean(submission.attempt);
  const eligibleRetry = retry && submission.checked && sameOrderCart(submission.attempt, currentInput.body);
  const orderEnabled = !blocked && !submission.busy && !submission.storageError &&
    (!delivery || districtState.status === "ready") &&
    (!retry || eligibleRetry) && Boolean(snapshot && validation.acknowledged) &&
    !Object.keys(currentInput.fields).length && (method?.id !== "BATCH_DELIVERY" || Boolean(snapshot?.quote.batchSlot));
  useLayoutEffect(() => {
    reviewed.current = validation.acknowledged ? snapshot : null;
  }, [validation.acknowledged, snapshot]);

  async function submitConfirmed() {
    const accepted = confirmation;
    if (submission.busy || !accepted || reviewed.current !== accepted.snapshot) return;
    try {
      await submission.submit(accepted.body, accepted.snapshot, () => reviewed.current === accepted.snapshot);
    } finally {
      setConfirmation((current) => current === accepted ? null : current);
    }
  }
  const estimates = new Map(cart.cartItems.map(({ productId, unitPrice }) => [productId, unitPrice]));
  const priceChanges = (snapshot?.items ?? []).flatMap((item) => {
    const previous = estimates.get(item.productId);
    return priceMinorUnits(previous) !== priceMinorUnits(Number(item.unitPrice))
      ? [{ productId: item.productId, name: item.productName, previous, latest: item.unitPrice }]
      : [];
  });

  function change(name, value) {
    resetQuote();
    setDraft((current) => ({ ...(current ?? emptyDraft(user)), [name]: value }));
  }

  function submit(event) {
    event.preventDefault();
    if (blocked || submission.busy || (delivery && districtState.status !== "ready")) return;
    void checkOrder(currentInput.body, currentInput.fields);
  }

  const confirmedOrder = submission.feedback?.order;
  if (confirmedOrder && submission.feedback.confirmationReady && !submission.busy) {
    return <Navigate to={`/orders/${encodeURIComponent(confirmedOrder.id)}/payment`} replace />;
  }
  if (confirmedOrder) {
    return (
      <>
        <Header />
        <main className="checkout-page">
          <div className="container checkout-inner">
            <OrderSuccessPanel
              key={confirmedOrder.id}
              order={confirmedOrder}
              hasCartItems={cart.cartItems.length > 0}
              recoveryNotice={submission.feedback.message}
              canRecover={Boolean(submission.attempt || submission.storageError)}
              busy={submission.busy}
              onRecover={() => void submission.recover()}
            />
          </div>
        </main>
        <Footer showBranchDirectory />
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="checkout-page">
        <div className="container checkout-inner">
          <nav className="checkout-breadcrumb" aria-label="Breadcrumb">
            <Link to="/cart">Keranjang</Link><span aria-hidden="true"> / </span><span aria-current="page">Pengiriman</span>
          </nav>
          <div className="checkout-hero">
            <div>
              <p className="eyebrow">02 / Checkout</p>
              <h1>Pilih Pengiriman</h1>
              <p>Pilih cara menerima pesanan dan periksa kembali informasinya.</p>
            </div>
            <CheckoutProgress stage="shipping" />
          </div>
          <OrderStatus submission={submission} />
          {blocked && !switchingBranch ? (
            <section className="checkout-card checkout-blocked" aria-labelledby="checkout-blocked-title">
              {cart.isRefreshing && cart.cartItems.length > 0 ? <>
                <h2 id="checkout-blocked-title" className="sr-only">Pemeriksaan keranjang</h2>
                <Loading variant="section" message="Memeriksa produk dan stok keranjang…" />
              </> : <>
                <h2 id="checkout-blocked-title">Checkout belum bisa dilanjutkan</h2>
                <p role="status">{blocked}</p>
              </>}
              <Link className="button button-primary" to="/cart">Kembali ke Keranjang</Link>
            </section>
          ) : (
            <div className="checkout-columns">
              <form className="checkout-card checkout-form" autoComplete="off" noValidate onSubmit={submit}>
                <fieldset disabled={submission.busy || switchingBranch} className="checkout-methods" aria-describedby={fields.fulfillmentMethod ? "checkout-method-error" : undefined}>
                  <legend>Metode Pengiriman</legend>
                  {METHODS.map((option) => (
                    <label className="checkout-method" key={option.id}>
                      <input type="radio" name="fulfillmentMethod" value={option.id}
                        checked={draft.fulfillmentMethod === option.id} required
                        aria-invalid={Boolean(fields.fulfillmentMethod)}
                        onChange={(event) => change("fulfillmentMethod", event.target.value)} />
                      <span className="checkout-method-icon"><Icon name={option.icon} size={23} /></span>
                      <span className="checkout-method-copy"><strong>{option.label}</strong><span>{option.description}</span></span>
                      <span className="checkout-method-fee">
                        {option.id === "SELF_PICKUP" ? "Rp0"
                          : option.id === snapshot?.fulfillmentMethod ? money(snapshot.shippingFee) : "Belum dihitung"}
                      </span>
                    </label>
                  ))}
                  {fields.fulfillmentMethod && <p id="checkout-method-error" className="checkout-field-error">{fields.fulfillmentMethod}</p>}
                </fieldset>

                {method?.id === "SELF_PICKUP" && (
                  <div className="checkout-notice">
                    <strong>{branchLabel(cart.cartBranch)}</strong>
                    {cart.cartBranch.address && <p>{cart.cartBranch.address}</p>}
                    <p>Tunggu konfirmasi sebelum mengambil pesanan.</p>
                  </div>
                )}

                <fieldset disabled={submission.busy} className="checkout-fields">
                  <legend>Informasi Penerima</legend>
                  <CheckoutField name="recipientName" label="Nama penerima" required maxLength={150}
                    value={draft.recipientName} error={fields.recipientName}
                    onChange={(event) => change("recipientName", event.target.value)} />
                  <CheckoutField name="recipientPhone" label="Nomor telepon" required maxLength={30}
                    type="tel" value={draft.recipientPhone} error={fields.recipientPhone}
                    onChange={(event) => change("recipientPhone", event.target.value)} />
                </fieldset>

                {delivery && (
                  <fieldset disabled={submission.busy} className="checkout-fields">
                    <legend>Tujuan Pengiriman</legend>
                    <CheckoutField name="deliveryAddress" label="Alamat pengiriman lengkap" required multiline maxLength={1000}
                      value={draft.deliveryAddress} error={fields.deliveryAddress}
                      onChange={(event) => change("deliveryAddress", event.target.value)} />
                    <CheckoutField name="deliveryArea"
                      label={method.id === "BATCH_DELIVERY" ? "Kecamatan tujuan" : "Kecamatan tujuan (opsional)"}
                      required={method.id === "BATCH_DELIVERY"} options={districtState.districts}
                      disabled={districtState.status !== "ready"}
                      value={draft.deliveryArea} error={fields.deliveryArea}
                      helper="Pilih kecamatan sesuai alamat pengiriman di Kota Surabaya."
                      onChange={(event) => change("deliveryArea", event.target.value)} />
                    {districtState.status === "loading" && <p className="checkout-help"><Loading variant="inline" message="Memuat daftar kecamatan…" /></p>}
                    {districtState.status === "error" && <div className="checkout-district-error" role="alert">
                      <p>Daftar kecamatan belum tersedia.</p>
                      <button type="button" className="button button-secondary"
                        onClick={() => setDistrictRevision((value) => value + 1)}>Coba lagi</button>
                    </div>}
                    <CheckoutDeliveryLocation
                      key={JSON.stringify([sessionKey, cart.branchId, draft.fulfillmentMethod,
                        draft.deliveryAddress, draft.deliveryArea, submission.busy, switchingBranch])}
                      coordinates={draft.coordinates} branch={cart.cartBranch}
                      disabled={submission.busy || switchingBranch}
                      error={fields.coordinates} onChange={(point) => change("coordinates", point)}
                    />
                  </fieldset>
                )}

                <p className="checkout-help">Isian tetap tersedia saat kembali dari Keranjang. Isian akan hilang jika halaman dimuat ulang.</p>
                <div className="checkout-actions">
                  <button type="submit" className="button button-primary" disabled={submission.busy || switchingBranch || validation.status === "pending" || (delivery && districtState.status !== "ready")}>
                    {validation.status === "pending" ? <Loading variant="inline" message="Menghitung kuotasi…" announce={false} /> : "Periksa Pesanan"}
                  </button>
                  <Link to="/cart">Kembali ke Keranjang</Link>
                </div>
                {validation.status === "pending" && <p role="status" className="checkout-help">Memeriksa stok, harga, dan ongkir terbaru…</p>}
                <CheckoutFeedback validation={validation} cartItems={cart.cartItems}
                  priceChanges={priceChanges} acknowledge={acknowledge} busy={submission.busy} />
              </form>
              <CheckoutSummary cart={cart} snapshot={snapshot} method={method}
                orderEnabled={orderEnabled} retry={retry} onCreateOrder={() => {
                  if (orderEnabled) setConfirmation({ body: currentInput.body, method, snapshot, retry });
                }} />
            </div>
          )}
        </div>
      </main>
      {confirmation && (submission.busy || (orderEnabled && confirmation.snapshot === snapshot)) && (
        <OrderConfirmationDialog
          method={confirmation.method}
          snapshot={confirmation.snapshot}
          retry={confirmation.retry}
          busy={submission.busy}
          onClose={() => setConfirmation(null)}
          onConfirm={() => void submitConfirmed()}
        />
      )}
      <Footer showBranchDirectory />
    </>
  );
}
