import Loading from "../../components/Loading";
import { useEffect, useRef, useState } from "react";
import AdminFeedbackModal from "./AdminFeedbackModal";
import { CatalogField, ListFeedback } from "./AdminCatalogUi";
import { InventoryProduct, StockBadge } from "./AdminInventoryUi";
import { labelBranch, movementLabels } from "./admin-inventory";
import { AdminButton, AdminModal } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";
import { useStockMutation } from "./useStockMutation";
import { focusAdminField, normalizeAdminError } from "./admin-feedback";

const maxInt = 2147483647;
const number = new Intl.NumberFormat("id-ID");

export default function AdminInventoryAdjustment({ branchId, productId, onClose, onSaved }) {
  const request = useCatalogRead(`inventory/branches/${branchId}/products/${productId}`);
  const mutation = useStockMutation(branchId, productId);
  const form = useRef(null);
  const confirmationHeading = useRef(null);
  const [operation, setOperation] = useState("RESTOCK");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmation, setConfirmation] = useState(null);
  const [mustReview, setMustReview] = useState(false);
  const { product, branch, stock } = request.data ?? {};
  const missing = stock?.quantity === null;
  const active = product?.isActive && branch?.isActive;
  const method = missing ? "RESTOCK" : operation;
  const before = stock?.quantity ?? 0;
  const quantity = /^\d+$/.test(value) ? Number(value) : NaN;
  const after = method === "ADJUSTMENT" ? quantity : before + (method === "RESTOCK" ? quantity : -quantity);
  const error = !Number.isInteger(quantity) || quantity < (method === "ADJUSTMENT" ? 0 : 1) || quantity > maxInt
    ? "Masukkan jumlah bulat dalam rentang yang diizinkan."
    : after < 0 ? "Pengurangan melebihi stok tercatat."
    : after > maxInt ? "Hasil melebihi batas jumlah stok."
    : after === before ? "Stok aktual harus menghasilkan perubahan." : "";
  const field = method === "ADJUSTMENT" ? "targetQuantity" : "quantity";
  const blocked = mutation.busy || Boolean(mutation.journal.key) || mutation.journal.failed || !mutation.supported || mustReview;

  useEffect(() => {
    if (confirmation) confirmationHeading.current?.focus();
  }, [confirmation]);

  function report(error, unresolved = false) {
    const next = normalizeAdminError(error, { resource: "stock" });
    setFieldErrors(next.fields);
    if (!unresolved && next.review) setMustReview(true);
    setFeedback(unresolved && next.review ? { ...next, review: false, action: "Kembali ke Pemulihan" } : next);
  }

  function preview(event) {
    event.preventDefault();
    if (blocked || !active || !stock) return;
    const fields = {
      ...(error && { [field]: error }),
      ...(!reason.trim() && { reason: "Alasan perubahan stok wajib diisi." }),
    };
    if (Object.keys(fields).length) {
      report({ status: 400, errors: { fields } });
      return;
    }
    setFieldErrors({});
    setConfirmation({
      before, after, missing,
      body: {
        operation: method, [field]: quantity, reason: reason.trim(),
        expected: missing ? null : { id: stock.id, quantity: stock.quantity, updatedAt: stock.updatedAt, auditVersion: stock.auditVersion },
      },
    });
  }

  async function finish(action) {
    const result = await action();
    if (!result) return;
    setConfirmation(null);
    if (result.movement) onSaved(result.movement);
    else report(result.error, result.unresolved);
  }

  function reload() {
    setFeedback(null);
    setMustReview(false);
    setFieldErrors({});
    request.reload();
  }

  function cancelReview() {
    setConfirmation(null);
    requestAnimationFrame(() => form.current?.querySelector('[type="submit"]')?.focus());
  }

  return <><AdminModal title={missing ? "Atur Stok Awal" : "Kelola Stok"} onClose={() => {
    if (mutation.busy) return;
    if (confirmation) cancelReview();
    else onClose();
  }}>
    {mutation.journal.key && <section className="admin-overview-note" aria-label="Pemulihan pergerakan stok">
      <p>Hasil perubahan sebelumnya belum dikonfirmasi. Simpan kunci ini untuk penelusuran.</p>
      <p className="admin-stock-key"><code>{mutation.journal.key}</code></p>
      <div className="admin-catalog-inline">
        <AdminButton variant="primary" disabled={mutation.busy} onClick={() => finish(mutation.recover)}>Periksa Hasil</AdminButton>
        {mutation.canRetry && <AdminButton disabled={mutation.busy} onClick={() => finish(mutation.retry)}>
          Kirim Ulang Permintaan yang Sama
        </AdminButton>}
      </div>
      {!mutation.canRetry && <p>Jika hasil belum ditemukan setelah pemuatan ulang, hubungi pengelola dengan kunci tersebut.</p>}
    </section>}
    {(!mutation.supported || mutation.journal.failed) && <p role="status">
      Penyimpanan perubahan stok memerlukan penyimpanan lokal dan browser dengan Web Locks pada HTTPS atau localhost.
    </p>}
    {mutation.busy && <Loading variant="inline" message="Memproses pergerakan stok…" />}
    <ListFeedback request={request}>
      {product && <div className="admin-inventory-adjustment-context">
        <InventoryProduct product={product} />
        <p>{labelBranch(branch)} · Minimum {number.format(product.lowStockThreshold)} unit</p>
        <StockBadge status={stock.status} />
      </div>}
      {product && !active && <p>Perubahan stok hanya tersedia untuk produk dan cabang aktif.</p>}
      {active && !confirmation && <form ref={form} onSubmit={preview} className="admin-catalog-form" noValidate>
        <p>{missing ? "Cabang ini belum memiliki catatan stok untuk produk ini. Masukkan jumlah stok awal." :
          `Stok tercatat: ${number.format(before)} unit.`}</p>
        <fieldset disabled={blocked}>
          {!missing && <CatalogField name="operation" label="Jenis pergerakan">{(attrs) =>
            <select {...attrs} value={method} onChange={(event) => setOperation(event.target.value)}>
              {["RESTOCK", "REDUCTION", "ADJUSTMENT"]
                .map((type) => <option key={type} value={type}>{movementLabels[type]}</option>)}
            </select>}
          </CatalogField>}
          <CatalogField name={field} label={missing ? "Jumlah stok awal" : method === "ADJUSTMENT" ? "Target stok" :
            method === "REDUCTION" ? "Jumlah pengurangan" : "Jumlah tambahan"}
            inputMode="numeric" maxLength={10} value={value} onChange={(event) => setValue(event.target.value)}
            error={fieldErrors[field] || (value ? error : undefined)} />
          <CatalogField name="reason" label="Alasan (wajib)" error={fieldErrors.reason}>{(attrs) =>
            <textarea {...attrs} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />}
          </CatalogField>
          <div className="admin-adjustment-preview admin-stock-preview" aria-live="polite">
            <div><span>Sebelum</span><strong>{missing ? "Belum dikonfigurasi" : number.format(before)}</strong></div>
            <div><span>Perubahan</span><strong>{error ? "—" : `${after > before ? "+" : ""}${number.format(after - before)}`}</strong></div>
            <div><span>Sesudah</span><strong>{error ? "—" : number.format(after)}</strong></div>
          </div>
          <p>Pratinjau memakai saldo yang terakhir dimuat. Server memeriksa ulang stok sebelum menyimpan.</p>
          <AdminButton type="submit" variant="primary">Tinjau Penyesuaian</AdminButton>
        </fieldset>
        {mustReview && <AdminButton onClick={reload}>Muat Stok Terbaru</AdminButton>}
        <AdminButton disabled={mutation.busy} onClick={onClose}>Batal</AdminButton>
      </form>}
    </ListFeedback>
    {confirmation && <section className="admin-inventory-confirmation">
      <h3 ref={confirmationHeading} tabIndex={-1}>Konfirmasi Penyesuaian</h3>
      <p>{movementLabels[confirmation.body.operation]} untuk {product?.name} di {branch && labelBranch(branch)}.</p>
      <p>Saldo {confirmation.missing ? "belum dikonfigurasi" : number.format(confirmation.before)} menjadi {number.format(confirmation.after)} unit.
        {" "}Perubahan {confirmation.after > confirmation.before ? "+" : ""}{number.format(confirmation.after - confirmation.before)} unit.</p>
      <p>Alasan: {confirmation.body.reason}</p>
      <div className="admin-catalog-inline">
        <AdminButton disabled={mutation.busy} onClick={cancelReview}>Batal</AdminButton>
        <AdminButton variant="primary" disabled={blocked} onClick={() => finish(() => mutation.submit(confirmation.body))}>
          {mutation.busy ? "Menyimpan…" : "Simpan Penyesuaian"}
        </AdminButton>
      </div>
    </section>}
  </AdminModal>
  <AdminFeedbackModal feedback={feedback} onReview={reload} onDismiss={() => {
    const target = feedback?.field;
    setFeedback(null);
    requestAnimationFrame(() => focusAdminField(form.current, target));
  }} />
  </>;
}
