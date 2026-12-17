import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { getRecommendationAreas, recommendBatchCoverage, recommendBranch } from "../services/branch.service";
import { getCheckoutDistricts } from "../services/checkout.service";
import { branchLabel } from "../utils/branch-display";
import { recommendationRequest, recommendedBranch, referencePoint } from "../utils/branch-recommendation";
import { METHODS, validCoordinates } from "../utils/checkout";
import { formatRupiah } from "../utils/currency";
import Icon from "./Icon";
import "./BranchRecommendation.css";

export default function BranchRecommendation({ method, coordinates }) {
  const { cartItems, branchId, pending, isRefreshing } = useCart();
  const { selectedBranch } = useBranch();
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState(null);
  const location = method && method !== "SELF_PICKUP" && validCoordinates(coordinates) ? coordinates : null;
  const tooLarge = cartItems.length > 50 || cartItems.some(item => item.quantity > 1000);
  const key = JSON.stringify([branchId, selectedBranch?.id, method, location,
    cartItems.map(item => [item.productId, item.quantity])]);

  return <div className="branch-recommendation">
    <button type="button" className="branch-recommendation-toggle" aria-expanded={open}
      disabled={Boolean(pending) || isRefreshing} onClick={() => { setOpen(!open); setChanged(null); }}>
      <Icon name="pin" size={17} /> Cari cabang yang sesuai <Icon name="chevron" size={15} />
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
  const [referenceAreas, setReferenceAreas] = useState([]);
  const [referencesLoading, setReferencesLoading] = useState(true);
  const [areaError, setAreaError] = useState(false);
  const [areaRevision, setAreaRevision] = useState(0);
  const [area, setArea] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const fulfillment = method || previewMethod;
  const busy = loading || Boolean(cart.pending) || cart.isRefreshing;

  useEffect(() => {
    const controller = new AbortController();
    setAreas(null);
    setReferenceAreas([]);
    setReferencesLoading(true);
    setAreaError(false);
    getCheckoutDistricts(controller.signal).then(districts => {
      if (!controller.signal.aborted && isCurrentSession(sessionKey)) {
        setAreas([...districts].sort((a, b) => a.localeCompare(b, "id-ID")));
      }
    }).catch(err => {
      if (controller.signal.aborted || !isCurrentSession(sessionKey)) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setAreas([]);
      setAreaError(true);
    });
    getRecommendationAreas(controller.signal).then(rows => {
      if (!controller.signal.aborted && isCurrentSession(sessionKey)) {
        setReferenceAreas(rows);
        setReferencesLoading(false);
      }
    }).catch(err => {
      if (controller.signal.aborted || !isCurrentSession(sessionKey)) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setReferenceAreas([]);
      setReferencesLoading(false);
    });
    return () => controller.abort();
  }, [sessionKey, areaRevision, isCurrentSession, verifySession]);
  useLayoutEffect(() => () => request.current?.abort(), []);

  function reset() {
    setResult(null);
    setError("");
  }

  async function search() {
    if (busy || referencesLoading || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    reset();
    setLoading(true);
    try {
      if (area && !areas?.includes(area)) throw new Error("Kecamatan tidak tersedia. Pilih kembali dari daftar.");
      const selected = area ? referenceAreas.find(row => row.name === area) : location;
      const point = selected ? referencePoint(selected) : null;
      if (!current()) return;
      if (point && !validCoordinates(point)) throw new Error("Titik acuan tidak valid. Pilih area lain atau cabang secara manual.");
      if (point) {
        const body = recommendationRequest(cart.cartItems, fulfillment, point);
        const data = await recommendBranch(body, controller.signal);
        if (current()) setResult({ ...data, mode: "distance", branch: recommendedBranch(data, branches) });
      } else if (area) {
        const data = await recommendBatchCoverage({ area, items: cart.cartItems.map(({ productId, quantity }) =>
          ({ product_id: productId, quantity })) }, controller.signal);
        if (current()) {
          const active = data.branches.filter(row => branches.some(branch => branch.id === row.id));
          if (active.length !== data.branches.length) {
            throw new Error("Data cabang belum sesuai dengan katalog toko. Silakan muat ulang halaman.");
          }
          setResult({ ...data, mode: "coverage", branches: active });
        }
      } else {
        throw new Error("Koordinat acuan tidak tersedia. Pilih area atau cabang secara manual.");
      }
    } catch (err) {
      if (!current()) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setError(err.status >= 500 || err.status === 0
        ? "Layanan rekomendasi sementara tidak tersedia. Coba lagi atau pilih cabang secara manual." : err.message);
    } finally {
      if (current()) setLoading(false);
    }
  }

  async function accept(branch) {
    if (busy || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const outcome = await cart.switchBranch(branch.id, { signal: controller.signal });
    if (controller.signal.aborted || !isCurrentSession(sessionKey)) return;
    if (outcome.ok) onChanged(branch);
    else {
      setResult(null);
      setError(outcome.issues?.[0] || outcome.message);
    }
  }

  const target = result?.mode === "distance" ? result.recommended : null;
  const same = target?.id === cart.branchId && cart.branchCompatibility === "matched";
  const nearest = result?.mode === "distance" ? result.branches.find(row => row.is_nearest) : null;
  const shortage = nearest?.missing_items[0];
  const coverageWarning = result?.mode === "coverage" &&
    (result.branches.length === 0 || result.rejectedBranches.length > 0);
  const coverageTitle = result?.status === "NO_ZONE_COVERAGE" ? "Belum ada cakupan batch demo untuk area ini"
    : result?.status === "NO_ACTIVE_BRANCHES" ? "Cabang dalam cakupan belum aktif"
      : result?.status === "NO_COMPATIBLE_STOCK" ? "Stok cabang dalam cakupan belum mencukupi"
        : result?.branches.length === 0 ? "Belum ada cabang yang sesuai"
          : "Sebagian cabang belum dapat memenuhi keranjang";
  const productReason = {
    OUT_OF_STOCK: "stok habis",
    INSUFFICIENT_STOCK: "jumlah tersedia belum mencukupi",
    UNCONFIGURED_INVENTORY: "stok belum dikonfigurasi di cabang ini",
    PRODUCT_UNAVAILABLE: "produk tidak tersedia",
  };
  return <div className="branch-search">
    <div className="branch-search-fields">
      {!method && <label>Metode untuk perkiraan
        <select disabled={busy} value={previewMethod} onChange={event => { setPreviewMethod(event.target.value); reset(); }}>
          {METHODS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>}
      <label>Titik acuan
        <select disabled={busy || areas === null || areaError} value={area} onChange={event => { setArea(event.target.value); reset(); }}>
          <option value="" disabled={!location}>{location ? "Titik pengiriman di checkout" : "Pilih area"}</option>
          {areas?.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <button type="button" className="button button-secondary" disabled={busy || referencesLoading || (area && areaError) || (!area && !location)} onClick={search}>
        {loading ? "Mencari…" : "Cari cabang"}
      </button>
    </div>
    <p>Area dengan titik acuan memakai perkiraan jarak. Area tanpa titik acuan hanya dapat diperiksa menurut cakupan batch demo. Alamat pengiriman tetap sama.</p>
    {areas === null && <p role="status">Memuat pilihan area…</p>}
    {referencesLoading && <p role="status">Memeriksa titik acuan area…</p>}
    {areaError && <p role="alert">Daftar kecamatan belum tersedia. <button type="button" onClick={() => setAreaRevision(value => value + 1)}>Coba lagi</button></p>}
    {error && <p role="alert">{error}</p>}
    {cart.pending === "branch" && <p role="status">Memeriksa kembali stok di cabang tujuan…</p>}
    {coverageWarning && <div className="branch-search-warning" role="status">
        <strong><Icon name="warning" size={18} /> {coverageTitle}</strong>
        {result.rejectedBranches.map((branch, index) => <div key={`${branch.branchName}-${index}`}>
          <b>{branch.branchName}</b>
          {branch.reason === "INACTIVE_BRANCH" ? <p>Cabang sedang tidak aktif.</p>
            : <ul>{branch.products.map((product, productIndex) => <li key={`${product.name}-${productIndex}`}>
              {product.name}: {productReason[product.reason] ?? "belum tersedia"}.
            </li>)}</ul>}
        </div>)}
        <p>{result.status === "NO_ZONE_COVERAGE" ? "Pilih area lain atau pilih cabang secara manual."
          : result.status === "NO_ACTIVE_BRANCHES" ? "Pilih cabang aktif lain secara manual."
            : "Sesuaikan isi keranjang atau pilih cabang lain. Periksa kembali sebelum checkout."}</p>
    </div>}
    {result?.mode === "coverage" && result.branches.map(branch => {
      const currentBranch = branch.id === cart.branchId && cart.branchCompatibility === "matched";
      return <div key={branch.id} className="branch-search-result branch-search-result--success" role="status">
        <strong className="branch-search-success-heading"><Icon name="check" size={18} /> Cabang yang sesuai ditemukan</strong>
        <strong>{branchLabel(branch)}</strong>
        <p>Kecamatan {result.area} · Stok simulasi seluruh keranjang mencukupi.</p>
        <p>Cabang tercakup dalam zona batch demo. Ini hasil cakupan, bukan perhitungan jarak.</p>
        <p>Biaya kirim akhir, jadwal, dan kelayakan pengiriman diperiksa saat checkout.</p>
        {!currentBranch && <div className="branch-search-actions">
          <button type="button" disabled={busy} className="button button-primary" onClick={() => void accept(branch)}>Gunakan cabang ini</button>
          <button type="button" disabled={busy} className="button button-secondary" onClick={onClose}>Tetap di cabang awal</button>
        </div>}
        {currentBranch && <p>Cabang saat ini</p>}
      </div>;
    })}
    {result?.mode === "distance" && shortage && <div className="branch-search-warning" role="status">
      <strong><Icon name="warning" size={18} /> Stok cabang terdekat belum mencukupi</strong>
      <p>Stok simulasi di {nearest.name} untuk {shortage.name} hanya {shortage.available} dari {shortage.requested} unit yang diminta.</p>
    </div>}
    {result?.mode === "distance" && !target && <div className="branch-search-warning" role="status">
      <strong><Icon name="warning" size={18} /> {result.status === "OUT_OF_RANGE"
        ? "Di luar jangkauan pengiriman simulasi. Coba ambil di toko."
        : "Belum ada satu cabang yang stoknya cukup untuk seluruh keranjang."}</strong>
    </div>}
    {result?.mode === "distance" && target && <div className="branch-search-result branch-search-result--success" role="status">
      <strong className="branch-search-success-heading"><Icon name="check" size={18} /> Cabang yang sesuai ditemukan</strong>
      <strong>{branchLabel(result.branch)}</strong>
      <p>{same ? "Cabang saat ini" : target.is_nearest ? "Cabang terdekat" : "Cabang alternatif"} · Stok simulasi seluruh keranjang mencukupi.</p>
      {area && <p>Kecamatan {area}.</p>}
      <p>{target.distance_km.toLocaleString("id-ID")} km · ±{target.duration_min} menit</p>
      {result.distance_source === "estimasi_garis_lurus" && <p>Jarak diperkirakan dari garis lurus.</p>}
      {fulfillment !== "SELF_PICKUP" && <p>
        {result.fee_is_dummy ? "Simulasi" : "Estimasi"} tambahan ongkir {formatRupiah(target.extra_fee)}.
      </p>}
      <p>Biaya kirim akhir, jadwal, dan kelayakan pengiriman diperiksa saat checkout.</p>
      {!same && <div className="branch-search-actions">
        <button type="button" disabled={busy} className="button button-primary" onClick={() => void accept(result.branch)}>Gunakan cabang ini</button>
        <button type="button" disabled={busy} className="button button-secondary" onClick={onClose}>Tetap di cabang awal</button>
      </div>}
    </div>}
  </div>;
}
