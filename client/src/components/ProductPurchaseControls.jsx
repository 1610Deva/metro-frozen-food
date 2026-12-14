import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { inventoryAt, isQuantity, stockIssue } from "../utils/cart-data";
import AddToCartSuccessModal from "./AddToCartSuccessModal";
import BranchSelectionDialog from "./BranchSelectionDialog";
import Icon from "./Icon";

export default function ProductPurchaseControls({ product, stock }) {
  const { selectedBranch } = useBranch();
  const { user, loading } = useAuth();
  const { cartItems, branchCompatibility, pending, addItem, canManageCart } = useCart();
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const [trigger, setTrigger] = useState(null);
  const request = useRef(null);
  const continueRef = useRef(null);
  const quantityRef = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  const cartLine = cartItems.find(({ productId }) => productId === product.id);
  const existing = cartLine?.quantity ?? 0;
  const requested = Number(quantity);
  const validQuantity = /^\d+$/.test(quantity) && isQuantity(requested) && isQuantity(existing + requested);
  const inventory = inventoryAt(stock.availability, selectedBranch?.id);
  const issue = stockIssue({ status: "ready" }, inventory, existing + requested);
  const incompatible = branchCompatibility !== "empty" && branchCompatibility !== "matched";
  const canAdd = canManageCart && selectedBranch && !incompatible &&
    stock.status === "success" && !issue && validQuantity && !pending;

  const dismissConfirmation = useCallback(() => {
    if (!confirmation) return;
    setConfirmation(null);
    setAnnouncement(`${confirmation.quantity} unit ${product.name} ditambahkan ke keranjang.`);
  }, [confirmation, product.name]);

  async function onAdd(event) {
    event.preventDefault();
    if (!canAdd || request.current) return;
    const submitter = event.nativeEvent.submitter;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setAnnouncement("");
    const result = await addItem(product.id, requested, { signal: controller.signal });
    if (controller.signal.aborted) return;
    request.current = null;
    if (result.ok) {
      setConfirmation({ quantity: requested, submitter });
    } else {
      setError(result.message);
      stock.retry();
    }
  }

  return (
    <div className="detail-order-controls">
      {loading ? (
        <p className="detail-purchase-notice" role="status">Memeriksa sesi pelanggan…</p>
      ) : !canManageCart ? (
        <>
          {!user && (
            <Link
              className="button button-primary detail-add-button"
              to="/masuk"
              state={{ from: { pathname: `/products/${product.id}` } }}
            >
              Login untuk Berbelanja
            </Link>
          )}
          <p className="detail-purchase-notice">Masuk dengan akun pelanggan untuk berbelanja.</p>
        </>
      ) : (!selectedBranch || incompatible) ? (
        <button type="button" className="button button-primary detail-add-button" aria-haspopup="dialog"
          onClick={(event) => setTrigger(event.currentTarget)}>
          {incompatible ? "Sesuaikan cabang keranjang" : "Pilih cabang"}
        </button>
      ) : (
        <form className="product-cart-form" onSubmit={onAdd}>
          <label htmlFor="detail-cart-quantity">Jumlah</label>
          <input ref={quantityRef} id="detail-cart-quantity" type="number" min="1" step="1" required
            value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          <button type="submit" className="button button-primary detail-add-button" disabled={!canAdd}>
            <Icon name="cart" size={17} />
            {pending === "quantity" ? "Memeriksa stok…" : "Tambah ke Keranjang"}
          </button>
        </form>
      )}

      {canManageCart && selectedBranch && !incompatible && (
        <div className="detail-purchase-notice" role="status">
          {stock.status === "loading" ? "Memuat stok cabang…" : stock.status === "error" ?
            "Stok cabang belum dapat diverifikasi." : !validQuantity ?
              "Masukkan jumlah berupa bilangan bulat positif." : issue ?
                `Belum bisa ditambahkan: ${issue}.` : `Stok simulasi: ${inventory.quantity} unit.`}
          {existing > 0 && ` Sudah di keranjang: ${existing} unit.`}
          {(stock.status === "error" || stock.status === "success" && issue) && (
            <button type="button" className="button button-secondary" onClick={stock.retry}>Periksa stok</button>
          )}
        </div>
      )}
      {canManageCart && error && <p className="detail-purchase-notice" role="alert">{error}</p>}
      <p className="sr-only" role="status">{announcement}</p>

      <Link ref={continueRef} className="detail-continue" to="/catalog">
        <Icon name="arrow" size={16} className="detail-back-arrow" /> Lanjut Belanja
      </Link>
      {canManageCart && trigger && (
        <BranchSelectionDialog
          initialBranchId={incompatible ? selectedBranch?.id : undefined}
          trigger={trigger}
          fallbackFocusRef={continueRef}
          onDismiss={() => setTrigger(null)}
        />
      )}
      {canManageCart && confirmation && (
        <AddToCartSuccessModal
          product={cartLine?.product ?? product}
          quantity={confirmation.quantity}
          unitPrice={cartLine?.unitPrice}
          trigger={confirmation.submitter}
          fallbackFocusRef={quantityRef}
          onDismiss={dismissConfirmation}
        />
      )}
    </div>
  );
}
