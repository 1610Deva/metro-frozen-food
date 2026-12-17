import Loading from "./Loading";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "../context/useAuth";
import { validCoordinates } from "../utils/checkout";
import { SURABAYA } from "../utils/geo";
import { icons } from "../utils/map-icons";
import Icon from "./Icon";
import LocationMap from "./LocationMap";

const errors = {
  1: "Izin lokasi ditolak. Izinkan akses lewat pengaturan browser lalu coba lagi.",
  2: "Lokasi perangkat tidak tersedia. Coba lagi.",
  3: "Waktu pencarian lokasi habis. Coba lagi.",
};

export default function CheckoutDeliveryLocation({ coordinates, branch, disabled, error, onChange }) {
  const { isCurrentSession, sessionKey } = useAuth();
  const [requestState, setRequestState] = useState({ loading: false, error: "" });
  const [showMap, setShowMap] = useState(false);
  const request = useRef(null);
  const id = useId();

  useLayoutEffect(() => () => { request.current = null; }, []);

  function setPoint(point) {
    if (disabled || !isCurrentSession(sessionKey)) return;
    if (point && !validCoordinates(point)) return;
    request.current = null;
    setRequestState({ loading: false, error: "" });
    onChange(point);
  }

  function locate() {
    if (disabled || request.current || !isCurrentSession(sessionKey)) return;
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      setRequestState({ loading: false, error: "Browser ini tidak mendukung lokasi perangkat." });
      return;
    }

    const active = {};
    request.current = active;
    const isCurrent = () => request.current === active && isCurrentSession(sessionKey);
    const fail = (message) => {
      if (!isCurrent()) return;
      request.current = null;
      setRequestState({ loading: false, error: message });
    };
    setRequestState({ loading: true, error: "" });
    try {
      geolocation.getCurrentPosition(({ coords }) => {
        if (!isCurrent()) return;
        const point = { latitude: coords.latitude, longitude: coords.longitude };
        if (validCoordinates(point)) setPoint(point);
        else fail(errors[2]);
      }, ({ code }) => fail(errors[code] ?? errors[2]), {
        enableHighAccuracy: true, timeout: 15000, maximumAge: 0,
      });
    } catch {
      fail(errors[2]);
    }
  }

  const point = validCoordinates(coordinates) ? coordinates : null;
  const markers = point ? [{
    ...point, id: "destination", icon: icons.customer(), popup: "Titik tujuan pengiriman",
    draggable: !disabled, onDragEnd: setPoint,
  }] : [];

  return (
    <section className="checkout-delivery-point" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Titik Lokasi Pengiriman <span>Opsional</span></h3>
      <p id={`${id}-help`} className="checkout-help">
        Gunakan lokasi perangkat hanya jika kamu berada di alamat tujuan pengiriman. Untuk alamat lain, pilih titik di peta. Alamat yang kamu ketik tetap dipakai.
      </p>
      <div className="checkout-location">
        <button type="button" className="button button-secondary" onClick={locate}
          disabled={disabled || requestState.loading} aria-describedby={`${id}-help`}>
          {!requestState.loading && <Icon name="pin" size={16} />}
          {requestState.loading ? <Loading variant="inline" message="Mencari lokasi…" announce={false} /> : requestState.error ? "Coba lagi lokasi saya"
            : point ? "Perbarui lokasi saya" : "Gunakan Lokasi Saya"}
        </button>
        <button type="button" className="button button-secondary" aria-expanded={showMap}
          disabled={disabled} onClick={() => setShowMap((open) => !open)}>
          {showMap ? "Tutup peta" : "Pilih titik di peta"}
        </button>
        {point && <button type="button" className="button button-secondary" disabled={disabled}
          onClick={() => setPoint(null)}>Hapus titik</button>}
      </div>
      <div role="status" className="checkout-help">
        {requestState.loading ? "Menunggu lokasi perangkat…"
          : point ? `Titik tujuan terpasang: ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}.`
            : "Belum ada titik tujuan. Kamu tetap bisa melanjutkan dengan alamat lengkap."}
      </div>
      {requestState.error && <p role="alert" className="checkout-field-error">
        {requestState.error} Kamu juga bisa memilih titik di peta atau melanjutkan dengan alamat lengkap.
      </p>}
      {error && <p role="alert" className="checkout-field-error">{error}</p>}
      {showMap && <>
        <p className="checkout-help">Klik peta atau geser pin untuk menetapkan titik tujuan.</p>
        <LocationMap center={point ?? (validCoordinates(branch) ? branch : SURABAYA)}
          zoom={point ? 15 : 12} markers={markers} fitKey={point} onMapClick={setPoint} />
      </>}
    </section>
  );
}
