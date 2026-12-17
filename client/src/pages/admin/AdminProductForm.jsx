import Loading from "../../components/Loading";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import AdminCategoryPicker from "./AdminCategoryPicker";
import AdminFeedbackModal from "./AdminFeedbackModal";
import AdminProductImageUpload from "./AdminProductImageUpload";
import { CatalogField, ListFeedback, ResultNotice } from "./AdminCatalogUi";
import { AdminButton, AdminPageHeader, AdminPanel } from "./AdminUi";
import { useCatalogRead, useCatalogWrite } from "./useAdminCatalog";
import { focusAdminField, invalidAdminFields, normalizeAdminError } from "./admin-feedback";
import { buildProductInput } from "./product-form-input";

const defaults = { isActive: true, lowStockThreshold: 10 };

function ProductEditor({ item }) {
  const navigate = useNavigate();
  const { save } = useCatalogWrite();
  const formRef = useRef(null);
  const busy = useRef(false);
  const uploaded = useRef(null);
  const [stage, setStage] = useState(null);
  const [notice, setNotice] = useState(null);
  const [fields, setFields] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const [file, setFile] = useState(null);
  const [removed, setRemoved] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [category, setCategory] = useState({ id: item?.categoryId ?? "", name: item?.category?.name });

  const field = (name, label, props = {}) => <CatalogField name={name} label={label}
    defaultValue={item?.[name] ?? defaults[name] ?? ""} error={fields[name]} {...props} />;
  const integer = (name, label, min = 1, required = false) => field(name, label,
    { type: "number", min, max: 2147483647, required, step: 1 });

  function showError(error, input, errorStage) {
    const next = normalizeAdminError(error, { resource: "products", input, stage: errorStage });
    setFields(next.fields);
    setFeedback(next);
    if (next.review || next.blocked) setBlocked(true);
  }

  function setImageChoice(nextFile, removePrevious = false) {
    setFile(nextFile);
    setRemoved(removePrevious);
    setFileError(null);
    uploaded.current = null;
    setFields((previous) => ({ ...previous, imageUrl: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    if (blocked || busy.current) return;
    const form = new FormData(event.currentTarget);
    const { body, errors } = buildProductInput(form, item);
    Object.assign(errors, invalidAdminFields(event.currentTarget));
    if (fileError) errors.imageUrl = fileError;
    if (Object.keys(errors).length) {
      showError({ status: 400, errors: { fields: errors } }, body);
      return;
    }
    if (removed && item?.imageUrl) body.imageUrl = null;
    if (!file && !Object.keys(body).length) {
      setNotice({ message: "Belum ada perubahan." });
      return;
    }
    busy.current = true;
    setNotice(null);
    setFields({});
    try {
      if (file) {
        if (uploaded.current?.file !== file) {
          setStage("upload");
          const result = await save("products/image", "POST", file, {
            headers: { "Content-Type": file.type }, timeout: 30000,
          });
          if (!result) return;
          if (result.error) { showError(result.error, body, "upload"); return; }
          uploaded.current = { file, url: result.data.imageUrl };
        }
        body.imageUrl = uploaded.current.url;
      }
      setStage("save");
      const result = await save("products" + (item ? "/" + item.id : ""), item ? "PATCH" : "POST", body);
      if (!result) return;
      if (result.error) showError(result.error, body);
      else navigate("/admin/products", { replace: true, state: { notice: { message: "Produk berhasil disimpan." } } });
    } finally {
      busy.current = false;
      setStage(null);
    }
  }

  function dismissFeedback() {
    const target = feedback?.field;
    setFeedback(null);
    requestAnimationFrame(() => focusAdminField(formRef.current, target));
  }

  return <AdminPanel>
    <ResultNotice notice={notice} />
    <form ref={formRef} className="admin-catalog-form admin-product-editor" onSubmit={submit} noValidate aria-busy={Boolean(stage)}>
      <fieldset disabled={Boolean(stage) || blocked}>
        <section><h2>Informasi Produk</h2>
          {field("name", "Nama produk", { required: true, maxLength: 150 })}
          {field("sku", "SKU", { required: true, maxLength: 50 })}
          {field("brand", "Merek", { maxLength: 100 })}
          <div className="admin-form-wide">{field("description", "Deskripsi", { children: (attrs) =>
            <textarea {...attrs} maxLength={5000} defaultValue={item?.description ?? ""} /> })}</div>
        </section>
        <section><h2>Harga dan Kategori</h2>
          {field("price", "Harga (Rp)", {
            required: true, inputMode: "decimal", pattern: "[0-9]{1,10}(\\.[0-9]{1,2})?", placeholder: "25000.00",
          })}
          <AdminCategoryPicker value={category.id} selectedName={category.name} error={fields.categoryId}
            onChange={(id, name) => setCategory({ id, name })} />
          {item?.isUncategorized && category.id === item.categoryId &&
            <p className="admin-form-wide">Produk ini belum dikategorikan. Pilih kategori reguler untuk mengelompokkannya kembali.</p>}
        </section>
        <section><h2>Informasi Tambahan</h2>
          {integer("weightGram", "Berat (gram)")}
          {integer("lowStockThreshold", "Stok Minimum", 0, true)}
          {item ? <div><p>{item.isActive ? "Aktif" : "Nonaktif"} · Ubah status dari daftar produk.</p>
            <input type="hidden" name="isActive" value={String(item.isActive)} /></div> :
            field("isActive", "Status awal", { children: (attrs) =>
              <select {...attrs} defaultValue="true"><option value="true">Aktif</option><option value="false">Nonaktif</option></select> })}
          <p className="admin-form-wide">Produk baru memerlukan konfigurasi stok sebelum dapat dipesan.</p>
        </section>
        <section><h2>Gambar Produk</h2>
          <div className="admin-form-wide"><AdminProductImageUpload previous={item?.imageUrl} file={file} removed={removed}
            onChange={setImageChoice} onRemove={() => setImageChoice(null, !file && Boolean(item?.imageUrl))}
            error={fileError || fields.imageUrl} onError={setFileError} disabled={Boolean(stage) || blocked} stage={stage} /></div>
        </section>
        <section><h2>Informasi Lanjutan</h2>
          <details className="admin-form-wide">
            <summary>Metadata AI dan Data Science</summary>
            <div className="admin-product-fields">
              {integer("servingsPerPack", "Porsi per kemasan")}
              {integer("cartonQty", "Jumlah per karton")}
              {field("recipeType", "Jenis resep", { maxLength: 100 })}
              {field("pricePostedAt", "Tanggal pencatatan harga", { type: "date", max: "9999-12-31" })}
              {field("isLauk", "Jenis lauk", { children: (attrs) =>
                <select {...attrs} defaultValue={item?.isLauk == null ? "" : String(item.isLauk)}>
                  <option value="">Belum ditentukan</option><option value="true">Ya</option><option value="false">Tidak</option>
                </select> })}
              <div className="admin-form-wide">{field("aliases", "Alias (satu per baris)", { children: (attrs) =>
                <textarea {...attrs} defaultValue={item?.aliases?.join("\n") ?? ""} /> })}</div>
            </div>
          </details>
        </section>
        <AdminButton type="submit" variant="primary">
          {stage ? <Loading variant="inline" announce={false} message={stage === "upload" ? "Memproses gambar…" : "Menyimpan…"} /> : "Simpan Produk"}
        </AdminButton>
      </fieldset>
      {blocked && <Link className="admin-button" to="/admin/products">Periksa Data Terbaru</Link>}
    </form>
    <AdminFeedbackModal feedback={feedback} onDismiss={dismissFeedback} onReview={() => navigate("/admin/products")} />
  </AdminPanel>;
}

function EditProduct({ id }) {
  const request = useCatalogRead("products/" + encodeURIComponent(id));
  return <ListFeedback request={request}><ProductEditor item={request.data} /></ListFeedback>;
}

export default function AdminProductForm() {
  const { id } = useParams();
  return <main className="admin-page">
    <AdminPageHeader title={id ? "Edit Produk" : "Tambah Produk"} description="Informasi katalog untuk pelanggan."
      action={<Link className="admin-button" to="/admin/products">Kembali ke Daftar Produk</Link>} />
    {id ? <EditProduct key={id} id={id} /> : <ProductEditor />}
  </main>;
}
