import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./LocationMap.css";

/**
 * Peta Leaflet sederhana.
 * markers: [{ id, latitude, longitude, icon, popup, draggable, onDragEnd, onClick }]
 * line: [[lat,lng], ...]
 */
export default function LocationMap({ center, zoom = 12, markers = [], line, onMapClick, fitKey, className = "" }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const clickRef = useRef(onMapClick);
  useEffect(() => { clickRef.current = onMapClick; }, [onMapClick]);

  useEffect(() => {
    const m = L.map(el.current, { scrollWheelZoom: true }).setView([center.latitude, center.longitude], zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on("click", (e) => clickRef.current?.({ latitude: e.latlng.lat, longitude: e.latlng.lng }));
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const group = layer.current;
    group.clearLayers();
    for (const mk of markers) {
      const marker = L.marker([mk.latitude, mk.longitude], { icon: mk.icon, draggable: Boolean(mk.draggable) });
      if (mk.popup) {
        // Selalu teks biasa (bukan HTML) supaya data pelanggan tidak bisa menyisipkan skrip.
        const box = document.createElement("div");
        box.style.whiteSpace = "pre-line";
        box.textContent = mk.popup;
        marker.bindPopup(box);
      }
      if (mk.onDragEnd) marker.on("dragend", () => {
        const p = marker.getLatLng();
        mk.onDragEnd({ latitude: p.lat, longitude: p.lng });
      });
      if (mk.onClick) marker.on("click", mk.onClick);
      group.addLayer(marker);
    }
    if (line?.length > 1) group.addLayer(L.polyline(line, { color: "#1d4ed8", weight: 5, opacity: 0.75 }));
  }, [markers, line]);

  useEffect(() => {
    if (fitKey === undefined) return;
    const pts = markers.map((m) => [m.latitude, m.longitude]);
    if (pts.length > 1) map.current.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
    else if (pts.length === 1) map.current.setView(pts[0], 15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  return <div ref={el} className={"location-map " + className} />;
}
