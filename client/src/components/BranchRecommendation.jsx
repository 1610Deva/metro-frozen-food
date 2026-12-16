import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { getRecommendationAreas, recommendBranch } from "../services/branch.service";
import { branchLabel } from "../utils/branch-display";
import { recommendationRequest, recommendedBranch, referencePoint } from "../utils/branch-recommendation";
import { METHODS, validCoordinates } from "../utils/checkout";
import { formatRupiah } from "../utils/currency";
import Icon from "./Icon";
import "./BranchRecommendation.css";

export default function BranchRecommendation({ method, coordinates }) {
  const { cartItems, branchId, pending, isRefreshing } = useCart();
  const { customerLocation, selectedBranch } = useBranch();
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState(null);
  const location = coordinates ?? customerLocation.coordinates;
  const tooLarge = cartItems.length > 50 || cartItems.some(item => item.quantity > 1000);
  const key = JSON.stringify([branchId, selectedBranch?.id, method, location,
    cartItems.map(item => [item.productId, item.quantity])]);

  return <div className="branch-recommendation">
    <button type="button" className="branch-recommendation-toggle" aria-expanded={open}
      disabled={Boolean(pending) || isRefreshing} onClick={() => { setOpen(!open); setChanged(null); }}>
      <Icon name="pin" size={17} /> Cari cabang terdekat <Icon name="chevron" size={15} />
    </button>
    {changed && changed.id === branchId && <p role="status">Cabang diubah ke {branchLabel(changed)}.
      {method && " Periksa pesanan kembali untuk memperbarui total."}</p>}
    {open && !isRefreshing && (tooLarge
      ? <p role="status">Rekomendasi mencakup hingga 50 jenis produk dan 1.000 unit per produk. Silakan pilih cabang secara manual.</p>
      : <BranchSearch key={key} method={method} location={location} onClose={() => setOpen(false)}
          onChanged={branch => { setChanged(branch); setOpen(false); }} />)}
  </div>;
}

function BranchSearch({ method, location, onClose, onChanged }) {
  const { sessionKey, isCurrentSession, verifySession } = useAuth();
  const { branches } = useBranch();
  const cart = useCart();
  const [previewMethod, setPreviewMethod] = useState("SELF_PICKUP");
  const [areas, setAreas] = useState(null);
  const [area, setArea] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const fulfillment = method || previewMethod;
  const busy = loading || Boolean(cart.pending) || cart.isRefreshing;

  useEffect(() => {
    const controller = new AbortController();
    getRecommendationAreas(controller.signal).then(rows => {
      if (!controller.signal.aborted) setAreas(rows);
    }).catch(err => {
      if (controller.signal.aborted) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setAreas([]);
    });
    return () => controller.abort();
  }, [sessionKey, verifySession]);
  useLayoutEffect(() => () => request.current?.abort(), []);

  function reset() {
    setResult(null);
    setError("");
  }

  async function search() {
    if (busy || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    reset();
    setLoading(true);
    try {
      const selected = area ? areas.find(row => row.name === area) : location;
      const point = await referencePoint(selected, navigator.geolocation);
      if (!current()) return;
      if (!validCoordinates(point)) throw new Error("Titik lokasi tidak valid. Silakan pilih area secara manual.");
      const body = recommendationRequest(cart.cartItems, fulfillment, point);
      const data = await recommendBranch(body, controller.signal);
      if (current()) setResult({ ...data, branch: recommendedBranch(data, branches) });
    } catch (err) {
      if (!current()) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setError(err.status >= 500 || err.status === 0
        ? "Rekomendasi belum tersedia. Coba lagi atau pilih cabang secara manual." : err.message);
    } finally {
      if (current()) setLoading(false);
    }
  }

  async function accept() {
    if (busy || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const outcome = await cart.switchBranch(result.branch.id, { signal: controller.signal });
    if (controller.signal.aborted || !isCurrentSession(sessionKey)) return;
    if (outcome.ok) onChanged(result.branch);
    else {
      setResult(null);
      setError(outcome.issues?.[0] || outcome.message);
    }
  }

  const target = result?.recommended;
  const same = target?.id === cart.branchId && cart.branchCompatibility === "matched";
  const nearest = result?.branches.find(row => row.is_nearest);
  const shortage = nearest?.missing_items[0];
  return <div className="branch-search">
    <div className="branch-search-fields">
      {!method && <label>Metode untuk perkiraan
        <select disabled={busy} value={previewMethod} onChange={event => { setPreviewMethod(event.target.value); reset(); }}>
          {METHODS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>}
      <label>Titik acuan
        <select disabled={busy} value={area} onChange={event => { setArea(event.target.value); reset(); }}>
          <option value="">{location ? "Lokasi perangkat tersimpan" : "Lokasi perangkat"}</option>
          {areas?.map(row => <option key={row.name} value={row.name}>{row.name} (perkiraan)</option>)}
        </select>
      </label>
      <button type="button" className="button button-secondary" disabled={busy} onClick={search}>
        {loading ? "Mencari…" : "Cari cabang"}
      </button>
    </div>
    <p>Saat mencari, titik acuan dikirim ke layanan rute untuk memperkirakan jarak. Alamat pengiriman tetap sama.</p>
    {areas === null && <p role="status">Memuat pilihan area…</p>}
    {areas?.length === 0 && <p role="status">Daftar area belum tersedia. Pilih cabang secara manual melalui pengaturan cabang.</p>}
    {error && <p role="alert">{error}</p>}
    {cart.pending === "branch" && <p role="status">Memeriksa kembali stok di cabang tujuan…</p>}
    {result && <div className="branch-search-result" role="status">
      {shortage && <p>Stok simulasi di {nearest.name} untuk {shortage.name} hanya {shortage.available} dari {shortage.requested} unit yang diminta.</p>}
      {!target ? <strong>{result.status === "OUT_OF_RANGE"
        ? "Di luar jangkauan pengiriman simulasi. Coba ambil di toko."
        : "Belum ada satu cabang yang stoknya cukup untuk seluruh keranjang."}</strong> : <>
        <strong>{same ? "Cabang saat ini" : target.is_nearest ? "Cabang terdekat" : "Cabang alternatif"} · {branchLabel(result.branch)}</strong>
        <p>{target.distance_km.toLocaleString("id-ID")} km · ±{target.duration_min} menit · Stok simulasi mencukupi</p>
        {result.distance_source === "estimasi_garis_lurus" && <p>Jarak diperkirakan dari garis lurus.</p>}
        {fulfillment !== "SELF_PICKUP" && <p>
          {result.fee_is_dummy ? "Simulasi" : "Estimasi"} tambahan ongkir {formatRupiah(target.extra_fee)}.
          {" "}Ongkir akhir dihitung saat checkout.
        </p>}
        {fulfillment === "BATCH_DELIVERY" && <p>Ketersediaan zona dan jadwal gabungan baru diperiksa saat memilih Periksa Pesanan.</p>}
        {!same && <div className="branch-search-actions">
          <button type="button" disabled={busy} className="button button-primary" onClick={accept}>Gunakan cabang ini</button>
          <button type="button" disabled={busy} className="button button-secondary" onClick={onClose}>Tetap di cabang awal</button>
        </div>}
      </>}
    </div>}
  </div>;
}
