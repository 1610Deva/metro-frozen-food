import Loading from "../../components/Loading";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import LocationMap from "../../components/LocationMap";
import { icons } from "../../utils/map-icons";
import { useAuth } from "../../context/useAuth";
import { requestAdminCatalog } from "../../services/admin.service";
import { googleMapsDirectionsUrl, nearestNeighborRoute, roadPath } from "../../utils/geo";
import {
  AdminButton, AdminDataTable, AdminEmptyState, AdminPageHeader, AdminPanel, AdminPanelHeader,
  AdminStatus,
} from "./AdminUi";

const km = (v) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " km";
const statusLabel = {
  CONFIRMED: "Dikonfirmasi", PROCESSING: "Diproses", BATCH_ASSIGNED: "Masuk batch", OUT_FOR_DELIVERY: "Sedang dikirim",
};

function RoutePlanner({ accountId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [branchId, setBranchId] = useState("");
  const [done, setDone] = useState(() => new Set());
  const [courier, setCourier] = useState(null);
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [roadState, setRoad] = useState(null);
  const [fit, setFit] = useState(0);
  const watchId = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    requestAdminCatalog("delivery-route", { accountId, signal: controller.signal })
      .then((rows) => {
        if (controller.signal.aborted) return;
        setData(rows);
        const withOrders = rows.branches.find((b) => rows.orders.some((o) => o.branchId === b.id));
        setBranchId((withOrders ?? rows.branches[0])?.id ?? "");
        setFit((n) => n + 1);
      })
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [accountId]);

  useEffect(() => () => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
  }, []);

  const branch = data?.branches.find((b) => b.id === branchId);
  const pending = useMemo(
    () => (data?.orders ?? []).filter((o) => o.branchId === branchId && !done.has(o.id)),
    [data, branchId, done],
  );
  const origin = courier ?? branch;
  // Urutan dihitung ulang dari posisi kurir terkini (live) atau dari cabang.
  const route = useMemo(() => (origin ? nearestNeighborRoute(origin, pending) : []), [origin, pending]);
  const totalKm = route.reduce((sum, s) => sum + s.legKm, 0);
  const next = route[0];

  // Garis rute mengikuti jalan; diperbarui maksimal tiap 15 detik saat live.
  const routeKey = origin ? `${origin.latitude.toFixed(3)},${origin.longitude.toFixed(3)}|${route.map((s) => s.id).join(",")}` : "";
  useEffect(() => {
    if (!origin || !route.length) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      roadPath([origin, ...route], controller.signal)
        .then((r) => setRoad({ ...r, key: routeKey }))
        .catch(() => !controller.signal.aborted && setRoad(null));
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  function toggleTracking() {
    if (tracking) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      setTracking(false);
      setCourier(null);
      return;
    }
    if (!navigator.geolocation) { setTrackError("Browser tidak mendukung GPS."); return; }
    setTrackError("");
    setTracking(true);
    watchId.current = navigator.geolocation.watchPosition(
      ({ coords }) => setCourier({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      (err) => { setTrackError(err.code === 1 ? "Izin lokasi ditolak." : "Lokasi GPS belum tersedia."); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }

  const markers = useMemo(() => {
    const list = [];
    if (branch) list.push({ id: "branch", ...branch, icon: icons.branch(true), popup: branch.name });
    route.forEach((s, i) => list.push({
      id: s.id, latitude: s.latitude, longitude: s.longitude, icon: icons.stop(i + 1),
      popup: `${i + 1}. ${s.orderCode}\n${s.recipientName}\n${s.deliveryAddress ?? ""}`,
    }));
    (data?.orders ?? []).filter((o) => o.branchId === branchId && done.has(o.id)).forEach((o) => list.push({
      id: o.id, latitude: o.latitude, longitude: o.longitude, icon: icons.stop("✓", true), popup: o.orderCode + " (selesai)",
    }));
    if (courier) list.push({ id: "courier", ...courier, icon: icons.courier(), popup: "Posisi kurir (live)" });
    return list;
  }, [branch, route, courier, data, branchId, done]);

  const road = roadState?.key === routeKey ? roadState : null;
  const line = road?.line ?? (origin && route.length ? [origin, ...route].map((p) => [p.latitude, p.longitude]) : null);
  const gmaps = origin ? googleMapsDirectionsUrl(origin, route) : null;

  if (error) return <div className="admin-page-notice" role="alert">{error}</div>;
  if (!data) return <Loading variant="page" message="Memuat rute pengantaran…" />;

  return <>
    <AdminPanel>
      <AdminPanelHeader title="Peta Rute"
        description="Urutan antar otomatis: selalu ke alamat terdekat berikutnya dari posisi saat ini."
        action={<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select value={branchId} onChange={(e) => { setBranchId(e.target.value); setDone(new Set()); setFit((n) => n + 1); }}>
            {data.branches.map((b) => <option key={b.id} value={b.id}>
              {b.name} ({data.orders.filter((o) => o.branchId === b.id).length})
            </option>)}
          </select>
          <AdminButton variant={tracking ? "primary" : "secondary"} onClick={toggleTracking}>
            {tracking ? "⏹ Hentikan live" : "📍 Mulai live tracking"}
          </AdminButton>
          {gmaps && <a className="admin-button admin-button--primary" href={gmaps} target="_blank" rel="noreferrer">
            Buka di Google Maps
          </a>}
        </div>} />
      {trackError && <p role="alert" className="admin-modal__note">{trackError}</p>}
      {tracking && courier && <p className="admin-modal__note" role="status">
        Live: posisi diperbarui otomatis (akurasi ±{Math.round(courier.accuracy)} m).
        {next && <> Tujuan berikutnya: <b>{next.orderCode}</b> · {km(next.legKm)}</>}
      </p>}
      {branch && <LocationMap className="location-map--tall" center={branch} markers={markers} line={line} fitKey={fit} />}
      <p className="admin-modal__note">
        {route.length ? <>Total ±{km(road?.km ?? totalKm)}{road && <> · ±{Math.round(road.min)} menit berkendara</>}
          {!road && " (garis lurus)"}</> : "Tidak ada alamat tersisa untuk cabang ini."}
      </p>
    </AdminPanel>

    <AdminPanel>
      <AdminPanelHeader title="Urutan Pengantaran" description="Tandai selesai setelah paket diterima; urutan sisanya dihitung ulang." />
      {!route.length ? <AdminEmptyState title="Belum ada pesanan antar"
        message="Pesanan antar yang dikonfirmasi dan punya titik lokasi akan muncul di sini." /> :
        <AdminDataTable label="Urutan antar" columns={["#", "PESANAN", "PENERIMA", "ALAMAT", "JARAK", "STATUS", "AKSI"]}>
          {route.map((s, i) => <tr key={s.id}>
            <td><b>{i + 1}</b></td>
            <td><Link className="admin-text-link" to={"/admin/orders/" + s.id}>{s.orderCode}</Link></td>
            <td>{s.recipientName}<br /><small>{s.recipientPhone}</small></td>
            <td>{s.deliveryAddress}{s.deliveryZone && <><br /><small>{s.deliveryZone}</small></>}</td>
            <td>{km(s.legKm)}</td>
            <td><AdminStatus>{statusLabel[s.status] ?? s.status}</AdminStatus></td>
            <td><AdminButton onClick={() => setDone(new Set(done).add(s.id))}>Selesai</AdminButton></td>
          </tr>)}
        </AdminDataTable>}
      {done.size > 0 && <AdminButton onClick={() => setDone(new Set())}>Reset tanda selesai</AdminButton>}
    </AdminPanel>
  </>;
}

export default function AdminDeliveryRoutePage() {
  const { user, sessionKey } = useAuth();
  if (user?.role !== "ADMIN") return null;
  return <main className="admin-page">
    <AdminPageHeader eyebrow="DASHBOARD ADMIN" title="Rute Pengantaran"
      description="Rekomendasi alur antar berdasarkan jarak terdekat, dengan pelacakan lokasi kurir secara langsung." />
    <RoutePlanner key={sessionKey} accountId={user.id} />
  </main>;
}
