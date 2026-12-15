import { useEffect, useId, useRef, useState } from "react";
import Icon from "../../components/Icon";
import AdminCatalogImage from "./AdminCatalogImage";
import { AdminButton } from "./AdminUi";

const formats = ["image/jpeg", "image/png", "image/webp"];
const maxSize = 5 * 1024 * 1024;

function FilePreview({ file }) {
  const image = useRef(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const element = image.current;
    element.src = objectUrl;
    return () => {
      element.removeAttribute("src");
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);
  return <img ref={image} className="admin-catalog-image" alt="Pratinjau file gambar produk" />;
}

export default function AdminProductImageUpload({ previous, file, removed, onChange, onRemove, error, onError, disabled, stage }) {
  const id = useId();
  const picker = useRef(null);
  const [dragging, setDragging] = useState(false);
  const existing = !removed && previous;

  function select(files) {
    if (disabled || !files?.length) return;
    const selected = files[0];
    if (files.length !== 1) onError("Pilih satu file gambar.");
    else if (!formats.includes(selected.type)) onError("Pilih file JPEG, PNG, atau WebP.");
    else if (selected.size > maxSize) onError("Ukuran file maksimal 5 MiB.");
    else if (!selected.size) onError("File gambar kosong.");
    else onChange(selected);
  }

  return <div className="admin-image-upload" data-admin-field="imageUrl">
    {(file || existing) && <div className="admin-catalog-preview admin-upload-preview">
      {file ? <FilePreview file={file} /> : <AdminCatalogImage key={existing} src={existing} />}
      {file && <div><strong>{file.name}</strong><small>{new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 })
        .format(file.size / 1024)} KiB</small></div>}
    </div>}
    <div className="admin-upload-drop" data-dragging={dragging || undefined}
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); select(event.dataTransfer.files); }}>
      <Icon name="upload" size={24} />
      <p>Seret satu gambar ke area ini atau pilih file.</p>
      <small id={id + "-hint"}>JPEG, PNG, WebP statis · maksimal 5 MiB dan 16 megapiksel.</small>
      <div className="admin-catalog-inline">
        <AdminButton disabled={disabled} onClick={() => picker.current?.click()}
          aria-invalid={Boolean(error)} aria-describedby={id + "-hint" + (error ? " " + id + "-error" : "")}>
          {file || existing ? "Ganti Gambar" : "Pilih Gambar"}
        </AdminButton>
        {(file || existing || error) && <AdminButton disabled={disabled} onClick={onRemove}>
          {file ? "Batalkan Gambar Baru" : existing ? "Hapus Gambar" : "Bersihkan Pilihan"}
        </AdminButton>}
      </div>
      <input ref={picker} hidden type="file" aria-label="File gambar produk" accept={formats.join(",")} disabled={disabled}
        onChange={(event) => { select(event.target.files); event.target.value = ""; }} />
    </div>
    {removed && previous && !file && <small>Gambar lama akan dilepas setelah penyimpanan berhasil.{" "}
      <AdminButton disabled={disabled} onClick={() => onChange(null)}>Pertahankan Gambar Lama</AdminButton></small>}
    {error && <small className="admin-upload-error" id={id + "-error"}>{error}</small>}
    {stage && <p role="status">{stage === "upload" ? "Mengunggah dan memproses gambar…" : "Menyimpan produk…"}</p>}
  </div>;
}
