import L from "leaflet";

function pinIcon(className, label = "") {
  return L.divIcon({
    className: "map-pin-wrap",
    html: `<span class="map-pin ${className}"><span class="map-pin-label">${label}</span></span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}

export const icons = {
  customer: () => pinIcon("map-pin--customer", "●"),
  branch: (active) => pinIcon(active ? "map-pin--branch-active" : "map-pin--branch", "🏪"),
  stop: (n, done) => pinIcon(done ? "map-pin--done" : "map-pin--stop", String(n)),
  courier: () => pinIcon("map-pin--courier", "🛵"),
};

