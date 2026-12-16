import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import Icon from "../components/Icon";
import { getPayment, savePayment } from "../services/payment.service";
import { readOrderAttempt } from "../utils/order-attempt";
import { formatRupiah } from "../utils/currency";
import { paymentLabel } from "../utils/order-display";
import OwnedOrderPage from "./OwnedOrderPage";
import "./OrderPaymentPage.css";

const labels = { BANK_TRANSFER: "Transfer Bank", COD: "Bayar di Tempat (COD)", PAY_AT_STORE: "Bayar di Toko" };
const methodDetails = {
  BANK_TRANSFER: { icon: "bank", description: "Transfer ke rekening toko lalu unggah bukti." },
  COD: { icon: "truck", description: "Bayar tunai saat pesanan diterima." },
  PAY_AT_STORE: { icon: "store", description: "Bayar tunai saat mengambil pesanan." },
};
const proofTypes = ["image/jpeg", "image/png", "image/webp"];
const fileSize = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

function PaymentForm({ order, options: initial, accountId, sessionKey, isCurrentSession, verifySession }) {
  const navigate = useNavigate();
  const confirmation = "/orders/" + order.id + "/confirmation";
  const [options, setOptions] = useState(initial);
  const [method, setMethod] = useState(initial.eligible && initial.payment?.status === "REJECTED" ? "BANK_TRANSFER" : "");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [progress, setProgress] = useState(null);
  const active = useRef(null);
  const fileInput = useRef(null);
  const filePicker = useRef(null);
  const previewUrl = useRef("");
  const bank = method === "BANK_TRANSFER";
  const total = formatRupiah(order.totalAmount);
  const proofLocked = busy || uncertain;
  const blockedReason = !method ? "Pilih metode pembayaran untuk melanjutkan."
    : bank && !options.bank ? "Transfer bank sedang tidak tersedia."
    : bank && !file ? "Unggah bukti transfer untuk mengaktifkan pengiriman." : "";

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);

  function replacePreview(url = "") {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = url;
    setPreview(url);
  }

  function resetFile() {
    if (fileInput.current) fileInput.current.value = "";
    setFile(null);
    replacePreview();
    setFileError("");
  }

  function selectProof(files) {
    if (proofLocked || active.current || !files?.length) return;
    setMessage("");
    const selected = files[0];
    if (files.length !== 1 || !proofTypes.includes(selected.type) || !selected.size || selected.size > 5 * 1024 * 1024) {
      resetFile();
      setFileError("Pilih satu gambar JPEG, PNG, atau WebP hingga 5 MiB.");
      return;
    }
    setFileError("");
    setFile(selected);
    replacePreview(URL.createObjectURL(selected));
  }

  async function send(recover) {
    if (active.current || !isCurrentSession(sessionKey) || (!recover && blockedReason)) return;
    try {
      if (readOrderAttempt(accountId)) { navigate("/checkout"); return; }
    } catch {
      setMessage("Pemulihan checkout belum dapat diperiksa. Kembali ke keranjang untuk memulihkan pesanan.");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    setBusy(true);
    setMessage("");
    setProgress(null);
    try {
      if (recover) {
        const updated = await getPayment(order.id, accountId, controller.signal);
        if (!current()) return;
        if (updated.eligible) {
          setOptions(updated);
          setUncertain(false);
          if (!updated.bank && bank) { setMethod(""); resetFile(); }
          setMessage("Pengajuan belum tercatat. Periksa informasi pembayaran sebelum mengirim kembali.");
          return;
        }
        if (!updated.payment || updated.payment.status === "REJECTED") {
          setOptions(updated);
          setUncertain(false);
          return;
        }
      } else {
        await savePayment(order.id, accountId, method, file, controller.signal, event => {
          if (current() && bank && event.total) setProgress(Math.round(100 * event.loaded / event.total));
        });
      }
      if (current()) navigate(confirmation, { replace: true });
    } catch (error) {
      if (!current()) return;
      if (error.status === 401 || error.status === 403) void verifySession(sessionKey).catch(() => {});
      const check = recover || !error.status || error.status >= 500 || error.status === 409;
      setUncertain(check);
      setMessage(check ? "Periksa status pesanan ini sebelum mencoba lagi. Stok tidak dialokasikan ulang." : error.message);
    } finally {
      if (current()) setBusy(false);
      if (active.current === controller) active.current = null;
    }
  }

  if (!options.eligible) return (
    <section className="order-success-panel owned-order-state" aria-labelledby="payment-state-title">
      <header className="order-success-heading">
        <span className="order-outcome-icon" data-attention={!options.payment}><Icon name="wallet" size={26} /></span>
        <h1 id="payment-state-title">{options.batchExpired ? "Jadwal pengiriman terlewat"
          : options.payment ? "Pembayaran sudah tercatat" : "Pembayaran tidak tersedia"}</h1>
        <p>{order.orderCode}</p>
        <p role="status">{options.batchExpired ? "Hubungi admin untuk menjadwalkan ulang sebelum melanjutkan pembayaran."
          : options.payment ? paymentLabel(options.payment) : "Pesanan ini tidak dapat menerima pengajuan pembayaran."}</p>
      </header>
      <div className="order-outcome-actions">
        <Link className="button button-primary" to={"/orders/" + order.id}>Lihat Detail Pesanan</Link>
        <Link className="button button-secondary" to="/orders">Kembali ke Pesanan Saya</Link>
      </div>
    </section>
  );
  return <>
    <header className="checkout-hero payment-hero">
      <div>
        <h1>Pilih Pembayaran</h1>
        <p>Pilih cara bayar dan periksa kembali ringkasan pesanan.</p>
        <p className="payment-order-code">Kode pesanan <strong>{order.orderCode}</strong></p>
      </div>
      <nav className="checkout-steps" aria-label="Tahapan checkout"><ol>
        {["Keranjang", "Pengiriman"].map(step => (
          <li key={step} className="payment-completed-step" aria-label={step + " selesai"}>
            <span><Icon name="check" size={17} /></span>{step}
          </li>
        ))}
        <li aria-current="step"><span>3</span>Pembayaran</li>
      </ol></nav>
    </header>
    <form className="checkout-columns payment-layout" onSubmit={e => { e.preventDefault(); void send(uncertain); }}>
      <section className="checkout-card checkout-form">
        <fieldset disabled={busy || uncertain}><legend>Metode pembayaran</legend>
          <div className="checkout-methods">{["BANK_TRANSFER", options.cash].filter(Boolean).map(value => (
            <label className="payment-option" key={value}>
              <span className="checkout-method-icon"><Icon name={methodDetails[value].icon} /></span>
              <span className="checkout-method-copy"><strong>{labels[value]}</strong><span>{methodDetails[value].description}</span></span>
              <input type="radio" name="payment" value={value} checked={method === value}
                disabled={value === "BANK_TRANSFER" && !options.bank}
                onChange={() => { resetFile(); setMethod(value); setMessage(""); setCopyMessage(""); }} />
            </label>
          ))}</div>
        </fieldset>
        {options.payment?.status === "REJECTED" && <p className="checkout-notice" role="status">
          <strong>Bukti transfer ditolak.</strong> {options.rejectionReason || "Periksa kembali bukti transfer Anda."}
        </p>}
        {!options.bank && <p className="checkout-notice">{order.fulfillmentMethod === "BATCH_DELIVERY"
          ? "Transfer demo atau jadwal pengiriman gabungan tidak tersedia. Hubungi admin untuk memeriksa pesanan."
          : "Transfer bank belum tersedia." + (options.cash ? " Anda dapat memilih pembayaran tunai." : " Coba lagi setelah layanan tersedia.")}</p>}
        {bank && options.bank && <>
          <section className="payment-detail" aria-labelledby="payment-bank">
            {options.bank.demo && <p className="payment-demo"><strong>Mode demo.</strong> Jangan transfer uang. Gunakan bukti sintetis.</p>}
            <div className="payment-detail-heading">
              <span className="checkout-method-icon"><Icon name="bank" /></span>
              <div><h2 id="payment-bank">{options.bank.name}</h2><p>Atas nama {options.bank.holder}</p></div>
            </div>
            <div className="payment-account">
              <div><span>Nomor rekening</span><strong>{options.bank.account}</strong></div>
              <button type="button" className="button button-secondary" aria-label={options.bank.demo ? "Salin nomor rekening demo" : "Salin nomor rekening"}
                onClick={async () => {
                  try { await navigator.clipboard.writeText(options.bank.account); setCopyMessage("Nomor rekening disalin."); }
                  catch { setCopyMessage("Pilih nomor rekening untuk menyalinnya secara manual."); }
                }}>Salin</button>
            </div>
            <p role="status" className="payment-copy-feedback">{copyMessage}</p>
            <div className="payment-amount"><span>Total pesanan</span><strong>{total}</strong></div>
            {!options.bank.demo && <p>Transfer sesuai total pesanan, lalu unggah bukti untuk diverifikasi.</p>}
          </section>
          <section className="payment-uploader" aria-labelledby="payment-upload-title"
            onDragOver={event => {
              event.preventDefault();
              event.dataTransfer.dropEffect = proofLocked ? "none" : "copy";
            }}
            onDrop={event => { event.preventDefault(); selectProof(event.dataTransfer.files); }}>
            <span className="checkout-method-icon"><Icon name="upload" /></span>
            <h2 id="payment-upload-title">Unggah bukti transfer</h2>
            <p id="proof-help">Tarik gambar ke sini atau pilih file. JPEG, PNG, atau WebP hingga 5 MiB dan 16 megapiksel.</p>
            <input id="payment-proof" ref={fileInput} type="file" accept={proofTypes.join(",")}
              hidden disabled={proofLocked} aria-label="Pilih bukti transfer"
              onChange={event => {
                selectProof(event.currentTarget.files);
                event.currentTarget.value = "";
              }} />
            {file && preview && <div className="payment-file">
              <img className="payment-preview" src={preview} alt="Pratinjau bukti transfer" />
              <div><strong>{file.name}</strong><p>{file.size >= 1048576
                ? fileSize.format(file.size / 1048576) + " MiB"
                : fileSize.format(Math.max(0.1, file.size / 1024)) + " KiB"}</p></div>
            </div>}
            <div className="payment-file-actions">
              <button type="button" ref={filePicker} className="button button-secondary" disabled={proofLocked}
                aria-describedby="proof-help" onClick={() => fileInput.current?.click()}>{file ? "Ganti File" : "Pilih File"}</button>
              {file && <button type="button" className="button button-secondary" disabled={proofLocked} onClick={() => {
                resetFile();
                filePicker.current?.focus();
              }}>Hapus</button>}
            </div>
            {fileError && <p className="checkout-field-error" role="alert">{fileError}</p>}
          </section>
        </>}
        {method && !bank && <section className="payment-detail">
          <div className="payment-detail-heading">
            <span className="checkout-method-icon"><Icon name="wallet" /></span>
            <div><h2>{labels[method]}</h2><p>{methodDetails[method].description}</p></div>
          </div>
          <div className="payment-amount"><span>Jumlah yang perlu disiapkan</span><strong>{total}</strong></div>
          <p>Pembayaran tetap menunggu hingga penerimaan uang dicatat. Bukti transfer tidak diperlukan.</p>
        </section>}
      </section>
      <aside className="checkout-summary payment-summary"><h2>Ringkasan Pesanan</h2>
        <ul className="checkout-summary-items">{order.items.map(item => <li key={item.productId}>
          <div><strong>{item.productName}</strong><span>{item.quantity} unit</span></div>
          <strong>{formatRupiah(item.lineSubtotal)}</strong></li>)}</ul>
        <dl><div><dt>Subtotal</dt><dd>{formatRupiah(order.subtotal)}</dd></div>
          <div><dt>Ongkos kirim</dt><dd>{formatRupiah(order.shippingFee)}</dd></div>
          <div><dt>Metode</dt><dd>{labels[method] || "Belum dipilih"}</dd></div>
          <div className="checkout-total"><dt>Total pesanan</dt><dd>{total}</dd></div></dl>
        <p>Stok simulasi telah dialokasikan untuk pesanan ini.</p>
        <button className="button button-primary button-wide" type="submit" disabled={busy || (!uncertain && Boolean(blockedReason))}
          aria-describedby="payment-submit-status">
          {busy ? "Memproses…" : uncertain ? "Periksa status pembayaran" : bank ? "Kirim Bukti Pembayaran" : "Konfirmasi Pesanan"}
        </button>
        <p id="payment-submit-status" role="status">
          {busy ? (progress !== null && progress < 100 ? "Mengunggah bukti " + progress + "%." : "Menunggu konfirmasi server.")
            : message || (!uncertain && blockedReason)}
        </p>
        <Link className="button button-wide payment-back" to="/cart">Kembali ke Keranjang</Link>
      </aside>
    </form>
  </>;
}
export default function OrderPaymentPage() {
  return <OwnedOrderPage title="Pembayaran" view="payment" render={props => <PaymentForm {...props} />} />;
}
