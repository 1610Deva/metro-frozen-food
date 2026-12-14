import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { useCheckoutValidation } from "../context/useCheckoutValidation";
import { branchLabel } from "../utils/branch-display";
import { checkoutBlockReason, checkoutRequest, METHODS, validCoordinates } from "../utils/checkout";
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

function CheckoutSteps() {
  return (
    <nav aria-label="Tahapan checkout" className="checkout-steps">
      <ol>
        <li><Link to="/cart"><span><Icon name="check" size={15} /></span>Keranjang</Link></li>
        <li aria-current="step"><span>2</span>Pengiriman</li>
        <li><span>3</span>Pembayaran</li>
      </ol>
    </nav>
  );
}

function CheckoutField({ name, label, error, multiline, ...props }) {
  const id = `checkout-${name}`;
  const control = {
    ...props, id, name,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
  };
  return (
    <div className="checkout-field">
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea {...control} rows={3} /> : <input {...control} />}
      {error && <p id={`${id}-error`} className="checkout-field-error">{error}</p>}
    </div>
  );
}

function CheckoutSummary({ cart, snapshot, method }) {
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
        <div><dt>Cabang</dt><dd>{branchLabel(branch)}</dd></div>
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
      <button type="button" className="button button-primary button-wide" disabled aria-describedby="checkout-payment-note">
        Lanjut ke Pembayaran <Icon name="arrow" size={17} />
      </button>
      <p id="checkout-payment-note">Pembayaran belum tersedia.</p>
      <Link className="button button-wide checkout-back" to="/cart">Kembali ke Keranjang</Link>
    </aside>
  );
}

function CheckoutFeedback({ validation, cartItems, priceChanges, acknowledge }) {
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
          <>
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
            <Link to="/cart">Kembali ke Keranjang</Link>
          </>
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
        <input type="checkbox" checked={validation.acknowledged}
          onChange={(event) => acknowledge(event.target.checked)} />
        Saya telah meninjau harga, ongkir, dan total sementara pada kuotasi ini.
      </label>
    </div>
  );
}

export default function CheckoutPage() {
  const { user, sessionKey } = useAuth();
  const { customerLocation } = useBranch();
  const cart = useCart();
  const [draft, setDraft] = useState(() => ({
    fulfillmentMethod: "",
    recipientName: (user?.name ?? "").slice(0, 150),
    recipientPhone: user?.phone ?? "",
    deliveryAddress: "",
    deliveryArea: "",
    coordinates: null,
  }));
  const [revision, setRevision] = useState(0);

  const blocked = checkoutBlockReason(cart);
  const draftKey = checkoutQuoteKey(sessionKey, revision, cart, blocked);
  const { validation, checkOrder, cancelValidation, acknowledge } = useCheckoutValidation(draftKey);
  const snapshot = validation.status === "success" ? validation.snapshot : null;
  const fields = validation.fields ?? {};
  const method = METHODS.find(({ id }) => id === draft.fulfillmentMethod);
  const delivery = Boolean(method && method.id !== "SELF_PICKUP");
  const hasDeviceLocation = validCoordinates(customerLocation.coordinates);
  const estimates = new Map(cart.cartItems.map(({ productId, unitPrice }) => [productId, unitPrice]));
  const priceChanges = (snapshot?.items ?? []).flatMap((item) => {
    const previous = estimates.get(item.productId);
    return priceMinorUnits(previous) !== priceMinorUnits(Number(item.unitPrice))
      ? [{ productId: item.productId, name: item.productName, previous, latest: item.unitPrice }]
      : [];
  });

  function change(name, value) {
    cancelValidation();
    setDraft((current) => ({ ...current, [name]: value }));
    setRevision((version) => version + 1);
  }

  function submit(event) {
    event.preventDefault();
    if (blocked) return;
    const input = checkoutRequest(draft, cart);
    void checkOrder(input.body, input.fields);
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
            <CheckoutSteps />
          </div>
          {blocked ? (
            <section className="checkout-card checkout-blocked" aria-labelledby="checkout-blocked-title">
              <h2 id="checkout-blocked-title">Checkout belum bisa dilanjutkan</h2>
              <p role="status">{blocked}</p>
              <Link className="button button-primary" to="/cart">Kembali ke Keranjang</Link>
            </section>
          ) : (
            <div className="checkout-columns">
              <form className="checkout-card checkout-form" autoComplete="off" noValidate onSubmit={submit}>
                <fieldset className="checkout-methods" aria-describedby={fields.fulfillmentMethod ? "checkout-method-error" : undefined}>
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

                <fieldset className="checkout-fields">
                  <legend>Informasi Penerima</legend>
                  <CheckoutField name="recipientName" label="Nama penerima" required maxLength={150}
                    value={draft.recipientName} error={fields.recipientName}
                    onChange={(event) => change("recipientName", event.target.value)} />
                  <CheckoutField name="recipientPhone" label="Nomor telepon" required maxLength={30}
                    type="tel" value={draft.recipientPhone} error={fields.recipientPhone}
                    onChange={(event) => change("recipientPhone", event.target.value)} />
                </fieldset>

                {delivery && (
                  <fieldset className="checkout-fields">
                    <legend>Tujuan Pengiriman</legend>
                    <CheckoutField name="deliveryAddress" label="Alamat pengiriman lengkap" required multiline maxLength={1000}
                      value={draft.deliveryAddress} error={fields.deliveryAddress}
                      onChange={(event) => change("deliveryAddress", event.target.value)} />
                    <CheckoutField name="deliveryArea"
                      label={method.id === "BATCH_DELIVERY" ? "Area pengiriman" : "Area pengiriman (opsional)"}
                      required={method.id === "BATCH_DELIVERY"} maxLength={80}
                      value={draft.deliveryArea} error={fields.deliveryArea}
                      onChange={(event) => change("deliveryArea", event.target.value)} />
                    <p className="checkout-help">
                      Area yang Anda masukkan belum diverifikasi sebagai zona layanan.
                      {method.id === "BATCH_DELIVERY" && " Pemetaan zona dan pilihan jadwal pengiriman gabungan belum tersedia."}
                    </p>
                    <div className="checkout-location">
                      <button type="button" className="button button-secondary" disabled={!hasDeviceLocation}
                        onClick={() => change("coordinates", { ...customerLocation.coordinates })}>
                        <Icon name="pin" size={16} /> Gunakan lokasi saya
                      </button>
                      {draft.coordinates && (
                        <button type="button" className="button button-secondary"
                          onClick={() => change("coordinates", null)}>Hapus titik lokasi</button>
                      )}
                    </div>
                    <p className="checkout-help" role="status">
                      {draft.coordinates
                        ? "Titik perangkat ditambahkan sebagai tujuan. Pastikan alamat lengkap tetap benar."
                        : "Titik perangkat opsional. Atur lokasi di Header jika ingin menggunakannya sebagai tujuan."}
                    </p>
                    {fields.coordinates && <p className="checkout-field-error">{fields.coordinates}</p>}
                  </fieldset>
                )}

                <p className="checkout-help">Informasi penerima tidak tersimpan setelah halaman dimuat ulang.</p>
                <div className="checkout-actions">
                  <button type="submit" className="button button-primary" disabled={validation.status === "pending"}>
                    {validation.status === "pending" ? "Menghitung kuotasi…" : "Periksa Pesanan"}
                  </button>
                  <Link to="/cart">Kembali ke Keranjang</Link>
                </div>
                {validation.status === "pending" && <p role="status" className="checkout-help">Memeriksa stok, harga, dan ongkir terbaru…</p>}
                <CheckoutFeedback validation={validation} cartItems={cart.cartItems}
                  priceChanges={priceChanges} acknowledge={acknowledge} />
              </form>
              <CheckoutSummary cart={cart} snapshot={snapshot} method={method} />
            </div>
          )}
        </div>
      </main>
      <Footer showBranchDirectory />
    </>
  );
}
