import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { branchLabel, isDemoBranch } from "../utils/branch-display";
import DataState from "./DataState";
import Icon from "./Icon";
import LocationMap from "./LocationMap";
import { icons } from "../utils/map-icons";
import { SURABAYA, branchesByDistance, googleMapsPlaceUrl } from "../utils/geo";

const GEO_ERRORS = {
  1: "Izin lokasi ditolak. Kamu tetap bisa mengisi area secara manual.",
  2: "Lokasi perangkat tidak tersedia. Coba lagi atau isi area secara manual.",
  3: "Waktu untuk mendapatkan lokasi habis. Coba lagi atau isi area secara manual.",
};

const coordinateFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 5,
  useGrouping: false,
});

export default function BranchSelectionDialog({ initialBranchId, trigger, fallbackFocusRef, onDismiss }) {
  const {
    branches, branchStatus, branchError, selectedBranch, selectionNotice,
    hasUnverifiedPreference, retryBranches, customerLocation,
    setCustomerLocation,
  } = useBranch();
  const { switchBranch, pending, branchId: cartBranchId, cartCount } = useCart();
  const [branchDraft, setBranchDraft] = useState(initialBranchId);
  const [areaDraft, setAreaDraft] = useState(customerLocation.area);
  const [coordinatesDraft, setCoordinatesDraft] = useState(customerLocation.coordinates);
  const [branchFeedback, setBranchFeedback] = useState(null);
  const [isSaving, setSaving] = useState(false);
  const [geoStatus, setGeoStatus] = useState("idle");
  const [geoFeedback, setGeoFeedback] = useState("");
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const geoRequest = useRef(0);
  const submitRequest = useRef(null);
  const backdropPointerDown = useRef(false);
  const id = useId();

  const branchId = branchDraft ?? selectedBranch?.id ?? "";
  const draftBranch = branches.find((branch) => branch.id === branchId);
  const coordinatesConfirmed = coordinatesDraft === customerLocation.coordinates;
  const nearest = useMemo(
    () => (coordinatesDraft ? branchesByDistance(coordinatesDraft, branches).slice(0, 3) : []),
    [coordinatesDraft, branches],
  );
  const [mapFit, setMapFit] = useState(0);
  const mapMarkers = useMemo(() => {
    const list = branches
      .filter((b) => Number.isFinite(b.latitude) && Number.isFinite(b.longitude))
      .map((b) => ({
        id: b.id, latitude: b.latitude, longitude: b.longitude,
        icon: icons.branch(b.id === branchId),
        popup: branchLabel(b),
        onClick: () => { setBranchDraft(b.id); setBranchFeedback(null); },
      }));
    if (coordinatesDraft) {
      list.push({
        id: "me", ...coordinatesDraft, icon: icons.customer(), draggable: true,
        popup: "Titik antar kamu — geser untuk menyesuaikan",
        onDragEnd: (p) => setCoordinatesDraft(p),
      });
    }
    return list;
  }, [branches, branchId, coordinatesDraft]);

  function pickPoint(point) {
    geoRequest.current += 1;
    setCoordinatesDraft(point);
    setGeoStatus("idle");
    setGeoFeedback("");
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    closeRef.current.focus();

    return () => {
      geoRequest.current += 1;
      submitRequest.current?.abort();
      dialog.close();
      if (trigger?.isConnected) trigger.focus();
      else fallbackFocusRef?.current?.focus();
    };
  }, [trigger, fallbackFocusRef]);

  function dismiss() {
    geoRequest.current += 1;
    submitRequest.current?.abort();
    onDismiss();
  }

  async function confirm(event) {
    event.preventDefault();
    if (submitRequest.current) return;
    const location = { area: areaDraft.trim(), coordinates: coordinatesDraft };
    if (branchDraft) {
      if (geoStatus === "loading") {
        geoRequest.current += 1;
        setGeoStatus("idle");
        setGeoFeedback("Permintaan lokasi dibatalkan saat menyimpan perubahan.");
      }
      const controller = new AbortController();
      submitRequest.current = controller;
      setSaving(true);
      setBranchFeedback(null);
      const result = await switchBranch(branchDraft, { signal: controller.signal });
      if (controller.signal.aborted) return;
      submitRequest.current = null;
      setSaving(false);
      if (!result.ok) {
        setBranchFeedback(result);
        return;
      }
    }
    setCustomerLocation(location);
    dismiss();
  }

  function requestLocation() {
    const requestId = ++geoRequest.current;
    if (!navigator.geolocation) {
      setGeoStatus("error");
      setGeoFeedback("Browser ini tidak mendukung lokasi perangkat. Silakan isi area secara manual.");
      return;
    }

    setGeoStatus("loading");
    setGeoFeedback("Mencari lokasi perangkat…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (geoRequest.current !== requestId) return;
        const { latitude, longitude } = position?.coords ?? {};
        if (
          !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 || Math.abs(longitude) > 180
        ) {
          setGeoStatus("error");
          setGeoFeedback("Lokasi perangkat tidak valid. Silakan isi area secara manual.");
          return;
        }
        setCoordinatesDraft({ latitude, longitude });
        setMapFit((n) => n + 1);
        setGeoStatus("idle");
        setGeoFeedback("");
      },
      (error) => {
        if (geoRequest.current !== requestId) return;
        setGeoStatus("error");
        setGeoFeedback(GEO_ERRORS[error.code] ?? GEO_ERRORS[2]);
      },
      { timeout: 10000 },
    );
  }

  function clearLocation() {
    geoRequest.current += 1;
    setCoordinatesDraft(null);
    setGeoStatus("idle");
    setGeoFeedback("Pilih Simpan perubahan untuk menghapus lokasi perangkat.");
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
          aria-label="Tutup pengaturan cabang dan lokasi"
          onClick={dismiss}
        >
          <Icon name="close" />
        </button>
        <div className="modal-illustration" aria-hidden="true">
          <Icon name="pin" size={28} />
        </div>
        <h2 id={`${id}-title`}>Cabang dan lokasi</h2>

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

            {branchStatus === "loading" && <p role="status">Memuat daftar cabang…</p>}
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
            {isSaving && <p role="status">Memeriksa stok keranjang di cabang tujuan…</p>}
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

          <div className="branch-selection-field">
            <label htmlFor={`${id}-area`}>Area pelanggan (opsional)</label>
            <input
              id={`${id}-area`}
              aria-describedby={`${id}-area-help`}
              maxLength={55}
              value={areaDraft}
              disabled={isSaving}
              placeholder="Contoh: Rungkut, Surabaya"
              onChange={(event) => setAreaDraft(event.target.value)}
            />
            <p id={`${id}-area-help`}>Area ini belum menjadi alamat pengiriman yang terverifikasi.</p>
          </div>

          <div className="branch-selection-field">
            <div className="branch-geolocation-actions">
              <button type="button" className="button button-secondary" disabled={isSaving} onClick={requestLocation}>
                {geoStatus === "loading" ? "Ulangi permintaan lokasi" : "Gunakan lokasi perangkat"}
              </button>
              {coordinatesDraft && (
                <button type="button" className="button button-secondary" disabled={isSaving} onClick={clearLocation}>
                  Hapus lokasi
                </button>
              )}
            </div>
            <p>Lokasi perangkat opsional dan hanya disimpan selama aplikasi terbuka.</p>
            <div role="status">
              {coordinatesDraft && (
                <p className="branch-geolocation-result">
                  <strong>
                    {coordinatesConfirmed
                      ? "Lokasi perangkat tersimpan untuk sesi ini"
                      : "Lokasi perangkat terdeteksi"}
                  </strong>
                  <span>
                    Lintang {coordinateFormat.format(coordinatesDraft.latitude)}
                    {" · Bujur "}{coordinateFormat.format(coordinatesDraft.longitude)}
                  </span>
                  {!coordinatesConfirmed && <span>Pilih Simpan perubahan untuk menggunakan lokasi ini.</span>}
                </p>
              )}
              {geoFeedback && geoStatus !== "error" && <p>{geoFeedback}</p>}
            </div>
            {geoStatus === "error" && <p role="alert">{geoFeedback}</p>}
          </div>

          <div className="branch-selection-field">
            <label>Titik antar di peta</label>
            <LocationMap
              center={coordinatesDraft ?? draftBranch ?? SURABAYA}
              zoom={coordinatesDraft ? 15 : 11}
              markers={mapMarkers}
              fitKey={mapFit}
              onMapClick={isSaving ? undefined : pickPoint}
            />
            <p className="map-hint">
              Klik peta atau geser pin merah untuk menentukan alamat antar. Klik ikon toko untuk memilih cabang.
              {coordinatesDraft && <> {" "}<a href={googleMapsPlaceUrl(coordinatesDraft)} target="_blank" rel="noreferrer">Lihat di Google Maps</a></>}
            </p>
            {nearest.length > 0 && (
              <>
                <strong>Rekomendasi cabang terdekat</strong>
                <ul className="nearest-branch-list">
                  {nearest.map((b, i) => (
                    <li key={b.id} className={b.id === branchId ? "is-selected" : ""}>
                      <span>
                        {i === 0 && "⭐ "}{branchLabel(b)}
                        <small>{b.distanceKm.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km (garis lurus)</small>
                      </span>
                      <button type="button" className="button button-secondary" disabled={isSaving || b.id === branchId}
                        onClick={() => { setBranchDraft(b.id); setBranchFeedback(null); }}>
                        {b.id === branchId ? "Dipilih" : "Pilih"}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="branch-selection-actions">
            <button type="button" className="button button-secondary" onClick={dismiss}>Batal</button>
            <button type="submit" className="button button-primary" disabled={isSaving || Boolean(branchDraft && pending)}>
              Simpan perubahan
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
