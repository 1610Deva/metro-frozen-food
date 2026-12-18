import Loading from "./Loading";
import { useEffect, useId, useRef, useState } from "react";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { branchLabel, isDemoBranch } from "../utils/branch-display";
import DataState from "./DataState";
import Icon from "./Icon";

export default function BranchSelectionDialog({ initialBranchId, trigger, fallbackFocusRef, onDismiss }) {
  const {
    branches, branchStatus, branchError, selectedBranch, selectionNotice,
    hasUnverifiedPreference, retryBranches,
  } = useBranch();
  const { switchBranch, pending, branchId: cartBranchId, cartCount } = useCart();
  const [branchDraft, setBranchDraft] = useState(initialBranchId);
  const [branchFeedback, setBranchFeedback] = useState(null);
  const [isSaving, setSaving] = useState(false);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const submitRequest = useRef(null);
  const backdropPointerDown = useRef(false);
  const id = useId();

  const branchId = branchDraft ?? selectedBranch?.id ?? "";
  const draftBranch = branches.find((branch) => branch.id === branchId);

  useEffect(() => {
    const dialog = dialogRef.current;
    const fallbackFocus = fallbackFocusRef?.current;
    dialog.showModal();
    closeRef.current.focus();

    return () => {
      submitRequest.current?.abort();
      dialog.close();
      if (trigger?.isConnected) trigger.focus();
      else if (fallbackFocus?.isConnected) fallbackFocus.focus();
    };
  }, [trigger, fallbackFocusRef]);

  function dismiss() {
    submitRequest.current?.abort();
    onDismiss();
  }

  async function confirm(event) {
    event.preventDefault();
    if (submitRequest.current || pending || !draftBranch) return;
    const controller = new AbortController();
    submitRequest.current = controller;
    setSaving(true);
    setBranchFeedback(null);
    const result = await switchBranch(draftBranch.id, { signal: controller.signal });
    if (controller.signal.aborted) return;
    submitRequest.current = null;
    setSaving(false);
    if (!result.ok) {
      setBranchFeedback(result);
      return;
    }
    dismiss();
  }

  return (
    <dialog
      ref={dialogRef}
      className="branch-selection-dialog"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }}
      onPointerDown={(event) => {
        backdropPointerDown.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPointerDown.current && event.target === event.currentTarget) dismiss();
        backdropPointerDown.current = false;
      }}
    >
      <div className="site-modal branch-selection-panel">
        <button
          ref={closeRef}
          type="button"
          className="icon-button modal-close"
          aria-label="Tutup pemilihan cabang"
          onClick={dismiss}
        >
          <Icon name="close" />
        </button>
        <div className="modal-illustration" aria-hidden="true">
          <Icon name="store" size={28} />
        </div>
        <h2 id={`${id}-title`}>Pilih Cabang</h2>

        <form onSubmit={confirm}>
          <div className="branch-selection-field">
            {branchStatus === "success" && (
              <>
                <label htmlFor={`${id}-branch`}>Cabang pilihan</label>
                <select
                  id={`${id}-branch`}
                  aria-describedby={`${id}-branch-help`}
                  value={draftBranch?.id ?? ""}
                  disabled={isSaving}
                  onChange={(event) => {
                    setBranchDraft(event.target.value);
                    setBranchFeedback(null);
                  }}
                >
                  <option value="" disabled>Pilih cabang</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>{branchLabel(branch)}</option>
                  ))}
                </select>
                {draftBranch && !isDemoBranch(draftBranch) && <p>{draftBranch.address}</p>}
              </>
            )}

            {branchStatus === "loading" && <Loading variant="section" message="Memuat daftar cabang…" />}
            {branchStatus === "error" && (
              <DataState
                status="error"
                variant="compact"
                title="Cabang gagal dimuat"
                message={branchError}
                actionLabel="Coba lagi"
                onAction={retryBranches}
              />
            )}
            {branchStatus === "empty" && (
              <DataState
                status="empty"
                variant="compact"
                title="Belum ada cabang aktif"
                actionLabel="Coba lagi"
                onAction={retryBranches}
              />
            )}

            {hasUnverifiedPreference && <p role="status">Cabang tersimpan belum terverifikasi.</p>}
            {selectionNotice && <p role="status">{selectionNotice}</p>}
            {isSaving && <Loading variant="inline" message="Memeriksa stok keranjang di cabang tujuan…" />}
            {cartCount !== "0" && cartBranchId !== selectedBranch?.id && (
              <p>Pilih cabang untuk memeriksa kecocokan dengan keranjang.</p>
            )}
            {branchFeedback && (
              <div role="alert">
                <p>{branchFeedback.message}</p>
                {branchFeedback.issues.length > 0 && (
                  <ul className="branch-cart-issues">
                    {branchFeedback.issues.map((issue, index) => <li key={index}>{issue}</li>)}
                  </ul>
                )}
              </div>
            )}
            <p id={`${id}-branch-help`}>Semua stok masih simulasi. Cabang Demo adalah cabang simulasi.</p>
          </div>

          <div className="branch-selection-actions">
            <button type="button" className="button button-secondary" onClick={dismiss}>Batal</button>
            <button type="submit" className="button button-primary" disabled={isSaving || Boolean(pending) || !draftBranch}>
              Gunakan cabang
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
