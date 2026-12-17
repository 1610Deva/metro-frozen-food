import Loading from "./Loading";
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

export default function BranchRecommendation() {
  const { cartItems, branchId, isRefreshing } = useCart();
  const { selectedBranch } = useBranch();
  const [changed, setChanged] = useState(null);
  const tooLarge = cartItems.length > 50 || cartItems.some(item => item.quantity > 1000);
  const key = JSON.stringify([branchId, selectedBranch?.id, isRefreshing,
    cartItems.map(item => [item.productId, item.quantity])]);

  return <section className="branch-recommendation" aria-labelledby="branch-recommendation-title">
    <div className="branch-recommendation-heading">
      <span><Icon name="pin" size={20} /></span>
      <div>
        <h3 id="branch-recommendation-title">Cari cabang yang sesuai</h3>
        <p>Cari cabang berdasarkan stok, jarak, atau cakupan pengiriman gabungan. Metode dan tujuan di sini hanya untuk pencarian.</p>
      </div>
    </div>
    {tooLarge
      ? <p role="status">Rekomendasi mencakup hingga 50 jenis produk dan 1.000 unit per produk. Silakan pilih cabang secara manual.</p>
      : <BranchSearch cartKey={key} onChanged={setChanged} />}
    {changed && changed.id === branchId && <p role="status">Cabang diubah ke {branchLabel(changed)}.</p>}
  </section>;
}

// Keep area lookups mounted when cart changes invalidate a recommendation.
function BranchSearch({ cartKey, onChanged }) {
  const { sessionKey, isCurrentSession, verifySession } = useAuth();
  const [areas, setAreas] = useState(null);
  const [referenceAreas, setReferenceAreas] = useState(null);
  const [areaError, setAreaError] = useState(false);
  const [areaRevision, setAreaRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    // Skip the discarded mount when Strict Mode replays effects.
    queueMicrotask(() => {
      if (!current()) return;
      getCheckoutDistricts(controller.signal).then(districts => {
        if (current()) setAreas([...districts].sort((a, b) => a.localeCompare(b, "id-ID")));
      }).catch(err => {
        if (!current()) return;
        if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
        setAreaError(true);
      });
    });
    return () => controller.abort();
  }, [sessionKey, areaRevision, isCurrentSession, verifySession]);

  useEffect(() => {
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    queueMicrotask(() => {
      if (!current()) return;
      getRecommendationAreas(controller.signal).then(rows => {
        if (current()) setReferenceAreas(rows);
      }).catch(err => {
        if (!current()) return;
        if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
        setReferenceAreas([]);
      });
    });
    return () => controller.abort();
  }, [sessionKey, isCurrentSession, verifySession]);

  return <div className="branch-search">
    <BranchSearchForm key={cartKey} areas={areas} referenceAreas={referenceAreas} onChanged={onChanged} />
    {areas === null && !areaError ? <Loading variant="inline" message="Memuat pilihan area…" />
      : referenceAreas === null && <Loading variant="inline" message="Memeriksa titik acuan area…" />}
    {areaError && <p role="alert">Daftar kecamatan belum tersedia. <button type="button" onClick={() => {
      setAreaError(false);
      setAreaRevision(value => value + 1);
    }}>Coba lagi</button></p>}
  </div>;
}

function BranchSearchForm({ areas, referenceAreas, onChanged }) {
  const { sessionKey, isCurrentSession, verifySession } = useAuth();
  const { branches } = useBranch();
  const cart = useCart();
  const [fulfillment, setFulfillment] = useState("SELF_PICKUP");
  const [area, setArea] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const busy = loading || Boolean(cart.pending) || cart.isRefreshing;
  const canSearch = !busy && area !== "" && areas !== null && referenceAreas !== null;
  useLayoutEffect(() => () => request.current?.abort(), []);

  function reset() {
    onChanged(null);
    setResult(null);
    setError("");
  }

  async function search() {
    if (!canSearch || request.current || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    reset();
    setLoading(true);
    try {
      if (!areas.includes(area)) throw new Error("Kecamatan tidak tersedia. Pilih kembali dari daftar.");
      const selected = referenceAreas.find(row => row.name === area);
      const point = selected ? referencePoint(selected) : null;
      if (!current()) return;
      if (point && !validCoordinates(point)) throw new Error("Titik acuan tidak valid. Pilih area lain atau cabang secara manual.");
      if (point) {
        const body = recommendationRequest(cart.cartItems, fulfillment, point);
        const data = await recommendBranch(body, controller.signal);
        if (current()) setResult({ ...data, mode: "distance", branch: recommendedBranch(data, branches) });
      } else {
        const data = await recommendBatchCoverage({ area, items: cart.cartItems.map(({ productId, quantity }) =>
          ({ product_id: productId, quantity })) }, controller.signal);
        if (current()) {
          const active = data.branches.filter(row => branches.some(branch => branch.id === row.id));
          if (active.length !== data.branches.length) {
            throw new Error("Data cabang belum sesuai dengan katalog toko. Silakan muat ulang halaman.");
          }
          setResult({ ...data, mode: "coverage", branches: active });
        }
      }
    } catch (err) {
      if (!current()) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setError(err.status >= 500 || err.status === 0
        ? "Layanan rekomendasi sementara tidak tersedia. Coba lagi atau pilih cabang secara manual." : err.message);
    } finally {
      if (request.current === controller) request.current = null;
      if (current()) setLoading(false);
    }
  }

  async function accept(branch) {
    if (busy || request.current || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const outcome = await cart.switchBranch(branch.id, { signal: controller.signal }).finally(() => {
      if (request.current === controller) request.current = null;
    });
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
  return <>
    <form className="branch-search-fields" onSubmit={event => { event.preventDefault(); void search(); }}>
      <label>Metode pencarian
        <select disabled={busy} value={fulfillment} onChange={event => { setFulfillment(event.target.value); reset(); }}>
          {METHODS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <label>Kecamatan acuan
        <select disabled={busy || areas === null} value={area} onChange={event => { setArea(event.target.value); reset(); }}>
          <option value="" disabled>Pilih kecamatan</option>
          {areas?.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <button type="submit" className="button branch-search-submit" disabled={!canSearch}>
        {loading ? <Loading variant="inline" message="Mencari…" /> : <><Icon name="search" size={17} /> Cari Cabang</>}
      </button>
    </form>
    {error && <p role="alert">{error}</p>}
    {cart.pending === "branch" && <Loading variant="inline" message="Memeriksa kembali stok di cabang tujuan…" />}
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
          <button type="button" disabled={busy} className="button button-secondary" onClick={reset}>Tetap di cabang awal</button>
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
        <button type="button" disabled={busy} className="button button-secondary" onClick={reset}>Tetap di cabang awal</button>
      </div>}
    </div>}
  </>;
}
