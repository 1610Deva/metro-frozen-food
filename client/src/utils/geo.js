export const SURABAYA = { latitude: -7.2575, longitude: 112.7521 };

export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function branchesByDistance(point, branches) {
  return branches
    .filter((b) => Number.isFinite(b.latitude) && Number.isFinite(b.longitude))
    .map((b) => ({ ...b, distanceKm: distanceKm(point, b) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

// Urutan antar: dari titik saat ini selalu ke tujuan terdekat berikutnya.
export function nearestNeighborRoute(start, stops) {
  const left = [...stops];
  const route = [];
  let here = start;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i += 1) {
      if (distanceKm(here, left[i]) < distanceKm(here, left[best])) best = i;
    }
    const [next] = left.splice(best, 1);
    route.push({ ...next, legKm: distanceKm(here, next) });
    here = next;
  }
  return route;
}

const ll = (p) => `${p.latitude},${p.longitude}`;

export function googleMapsDirectionsUrl(origin, stops) {
  if (!stops.length) return null;
  const params = new URLSearchParams({ api: "1", origin: ll(origin), destination: ll(stops.at(-1)), travelmode: "driving" });
  if (stops.length > 1) params.set("waypoints", stops.slice(0, -1).map(ll).join("|"));
  return "https://www.google.com/maps/dir/?" + params.toString();
}

export function googleMapsPlaceUrl(point) {
  return `https://www.google.com/maps/search/?api=1&query=${ll(point)}`;
}

// Garis rute mengikuti jalan dari OSRM publik; kalau gagal, pakai garis lurus.
export async function roadPath(points, signal) {
  if (points.length < 2) return null;
  const coords = points.map((p) => `${p.longitude},${p.latitude}`).join(";");
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`, { signal });
  if (!res.ok) throw new Error("OSRM gagal");
  const data = await res.json();
  const route = data.routes?.[0];
  if (!route) throw new Error("Rute tidak ditemukan");
  return { line: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]), km: route.distance / 1000, min: route.duration / 60 };
}
