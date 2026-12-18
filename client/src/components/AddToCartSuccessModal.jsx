import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { formatRupiah, priceMinorUnits } from "../utils/currency";
import Icon from "./Icon";
import "./AddToCartSuccessModal.css";

const CLOSE_AFTER_MS = 5000;

function isBackdropEvent(event) {
  if (event.target !== event.currentTarget) return false;
  const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right ||
    event.clientY < top || event.clientY >= bottom;
}

export default function AddToCartSuccessModal({
  product, quantity, unitPrice, trigger, fallbackFocusRef, onDismiss,
}) {
  const id = useId();
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  const backdropPressed = useRef(false);
  const remainingTime = useRef(CLOSE_AFTER_MS);
  const [hasControlFocus, setHasControlFocus] = useState(false);
  const [isHovered, setHovered] = useState(false);
  const [isTouching, setTouching] = useState(false);
  const [failedImage, setFailedImage] = useState(null);
  const paused = isHovered || hasControlFocus || isTouching;
  const hasImage = Boolean(product.imageUrl?.trim()) && failedImage !== product.imageUrl;
  const hasUnitPrice = priceMinorUnits(unitPrice) !== null;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const fallbackFocus = fallbackFocusRef?.current;
    dialog.showModal();
    // Focus the title first so the announcement does not pause the timer.
    titleRef.current.focus();

    return () => {
      dialog.close();
      if (trigger?.isConnected && !trigger.matches(":disabled")) trigger.focus({ preventScroll: true });
      else if (fallbackFocus?.isConnected) fallbackFocus.focus({ preventScroll: true });
    };
  }, [trigger, fallbackFocusRef]);

  useLayoutEffect(() => {
    if (paused) return undefined;
    const startedAt = performance.now();
    const timer = window.setTimeout(onDismiss, remainingTime.current);

    return () => {
      window.clearTimeout(timer);
      remainingTime.current = Math.max(0, remainingTime.current - (performance.now() - startedAt));
    };
  }, [paused, onDismiss]);

  return (
    <dialog
      ref={dialogRef}
      className="cart-success-dialog"
      aria-labelledby={id + "-title"}
      aria-describedby={id + "-description"}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onPointerDown={(event) => { backdropPressed.current = isBackdropEvent(event); }}
      onClick={(event) => {
        if (backdropPressed.current && isBackdropEvent(event)) onDismiss();
        backdropPressed.current = false;
      }}
    >
      <div
        className="cart-success-panel"
        onPointerEnter={(event) => { if (event.pointerType !== "touch") setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        onFocus={(event) => setHasControlFocus(event.target !== titleRef.current)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHasControlFocus(false);
        }}
      >
        <button type="button" className="icon-button cart-success-close"
          aria-label="Tutup konfirmasi penambahan produk" onClick={onDismiss}>
          <Icon name="close" />
        </button>

        <span className="cart-success-icon"><Icon name="check" size={29} strokeWidth={2.5} /></span>
        <h2 id={id + "-title"} ref={titleRef} tabIndex={-1}>Berhasil Ditambahkan!</h2>
        <p id={id + "-description"}>Produk berhasil ditambahkan ke keranjang belanja Anda.</p>

        <div className="cart-success-product">
          <div className="cart-success-image">
            {hasImage
              ? <img src={product.imageUrl} alt="" onError={() => setFailedImage(product.imageUrl)} />
              : <Icon name="box" size={25} />}
          </div>
          <div className="cart-success-product-copy">
            <strong>{product.name}</strong>
            <span>Ditambahkan: {quantity} unit</span>
            <span>{hasUnitPrice ? `${formatRupiah(unitPrice)} per unit` : "Harga belum tersedia"}</span>
          </div>
        </div>

        <div className="cart-success-actions">
          <Link to="/cart" className="button button-primary" onClick={onDismiss}>Lihat Keranjang</Link>
          <button type="button" className="button button-secondary" onClick={onDismiss}>Lanjut Belanja</button>
        </div>

        <p className="cart-success-note">
          Dialog menutup otomatis setelah 5 detik. Hitung mundur dijeda saat Anda berinteraksi.
        </p>
        <div className="cart-success-progress" aria-hidden="true">
          <span style={{
            "--cart-success-duration": `${CLOSE_AFTER_MS}ms`,
            animationPlayState: paused ? "paused" : "running",
          }} />
        </div>
      </div>
    </dialog>
  );
}
