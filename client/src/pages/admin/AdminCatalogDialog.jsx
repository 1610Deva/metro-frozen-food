import Loading from "../../components/Loading";
import { useRef, useState } from "react";
import AdminFeedbackModal from "./AdminFeedbackModal";
import { AdminButton, AdminModal } from "./AdminUi";
import { focusAdminField, invalidAdminFields, normalizeAdminError } from "./admin-feedback";
import { useCatalogWrite } from "./useAdminCatalog";

export default function AdminCatalogDialog({ title, resource, item, method, fields, buildInput, actionLabel = "Simpan", onClose, onSaved, onRefresh, children, submitDisabled = false }) {
  const { save, pending } = useCatalogWrite();
  const form = useRef(null);
  const [feedback, setFeedback] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [blocked, setBlocked] = useState(false);
  const path = resource + (item ? "/" + item.id : "");

  async function submit(event) {
    event.preventDefault();
    if (pending || blocked || submitDisabled) return;
    const invalid = invalidAdminFields(event.currentTarget);
    if (Object.keys(invalid).length) {
      showError({ status: 400, errors: { fields: invalid } });
      return;
    }
    const input = buildInput?.(new FormData(event.currentTarget));
    if (method === "PATCH" && input && !Object.keys(input).length) {
      setNotice("Belum ada perubahan.");
      return;
    }
    setNotice("");
    setFieldErrors({});
    const result = await save(path, method, input);
    if (!result) return;
    if (!result.error) onSaved(result.data);
    else showError(result.error, input);
  }

  function showError(error, input) {
    const next = normalizeAdminError(error, { resource, input });
    setFieldErrors(next.fields);
    setFeedback(next);
    if (next.review || next.blocked) setBlocked(true);
  }
  function dismissFeedback() {
    const field = feedback?.field;
    setFeedback(null);
    requestAnimationFrame(() => focusAdminField(form.current, field));
  }
  const close = () => {
    if (pending) return;
    if (blocked) onRefresh();
    else onClose();
  };

  return <><AdminModal title={title} onClose={close}>
    <form ref={form} className="admin-catalog-form" onSubmit={submit} aria-busy={pending} noValidate>
      <fieldset disabled={pending}>
        {children}
        {fields?.(fieldErrors)}
        {notice && <p role="status">{notice}</p>}
        <div className="admin-catalog-inline">
          <AdminButton onClick={close}>Batal</AdminButton>
          {blocked ? <AdminButton variant="primary" onClick={onRefresh}>Periksa Data Terbaru</AdminButton> :
            <AdminButton variant="primary" type="submit" disabled={submitDisabled}>{pending ? <Loading variant="inline" message="Menyimpan…" /> : actionLabel}</AdminButton>}
        </div>
      </fieldset>
    </form>
  </AdminModal><AdminFeedbackModal feedback={feedback} onDismiss={dismissFeedback} onReview={onRefresh} /></>;
}
