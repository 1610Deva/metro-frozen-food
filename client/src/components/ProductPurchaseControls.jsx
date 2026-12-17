import Loading from "./Loading";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { useCart } from "../context/useCart";
import { inventoryAt, isQuantity, stockIssue } from "../utils/cart-data";
import AddToCartSuccessModal from "./AddToCartSuccessModal";
import BranchSelectionDialog from "./BranchSelectionDialog";
import Icon from "./Icon";

function purchaseStockMessage(stock, inventory, issue) {
  if (stock.status === "loading") return { title: "Memuat stok cabang…" };
  if (stock.status === "error") return {
    title: "Stok belum dapat diverifikasi", description: "Coba periksa stok kembali.", icon: "warning",
  };
  if (stock.status !== "success" || inventory.quantity === null) return {
    title: "Stok belum diketahui",
    description: inventory.status === "NOT_CONFIGURED" ? "Stok belum diatur di cabang pilihanmu." : "Data stok cabang belum tersedia.",
    icon: "inventory",
  };
  if (inventory.status === "OUT_OF_STOCK") return {
    title: "Stok habis", description: "Produk tidak tersedia di cabang pilihanmu.", icon: "warning", tone: "warning",
  };
  const available = `${inventory.quantity.toLocaleString("id-ID")} unit stok simulasi di cabang pilihanmu.`;
  return issue
    ? { title: "Stok tidak mencukupi", description: available, icon: "warning", tone: "warning" }
    : { title: "Stok tersedia", description: available, icon: "check", tone: "success" };
}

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
  useEffect(() => () => request.current?.abort(), []);

  const cartLine = cartItems.find(({ productId }) => productId === product.id);
  const existing = cartLine?.quantity ?? 0;
  const requested = Number(quantity);
  const validQuantity = /^\d+$/.test(quantity) && isQuantity(requested) && isQuantity(existing + requested);
  const inventory = inventoryAt(stock.availability, selectedBranch?.id);
  const issue = stockIssue({ status: "ready" }, inventory, existing + requested);
  const incompatible = branchCompatibility !== "empty" && branchCompatibility !== "matched";
  const maxAdditional = inventory.quantity === null ? undefined : Math.max(0, inventory.quantity - existing);
  const canAdjust = stock.status === "success" && maxAdditional > 0 && !pending;
  const canAdd = canManageCart && selectedBranch && !incompatible &&
    stock.status === "success" && !issue && validQuantity && !pending;
  const stockMessage = purchaseStockMessage(stock, inventory, issue);

  function stepQuantity(delta) {
    const next = isQuantity(requested) && /^\d+$/.test(quantity) ? requested + delta : 1;
    setQuantity(String(Math.max(1, Math.min(maxAdditional, next))));
  }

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
        <Loading variant="section" message="Memeriksa sesi pelanggan…" />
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
          <div className="detail-stepper">
            <button type="button" aria-label="Kurangi jumlah" disabled={!canAdjust || !isQuantity(requested) || requested <= 1}
              onClick={() => stepQuantity(-1)}><Icon name="minus" size={16} /></button>
            <input id="detail-cart-quantity" type="number" inputMode="numeric"
              min="1" max={canAdjust ? maxAdditional : undefined} step="1" required disabled={!canAdjust}
              aria-invalid={canAdjust && (!validQuantity || Boolean(issue))}
              aria-describedby="detail-purchase-stock-text"
              value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            <button type="button" aria-label="Tambah jumlah" disabled={!canAdjust || (validQuantity && requested >= maxAdditional)}
              onClick={() => stepQuantity(1)}><Icon name="plus" size={16} /></button>
          </div>
          <button type="submit" className="button button-primary detail-add-button" disabled={!canAdd}>
            {pending === "quantity" ? <Loading variant="inline" message="Memeriksa stok…" />
              : <><Icon name="cart" size={17} /> Tambah ke Keranjang</>}
          </button>
        </form>
      )}

      {canManageCart && selectedBranch && !incompatible && (
        <div className="detail-purchase-stock" data-tone={stockMessage.tone}>
          <div className="detail-purchase-stock-copy" id="detail-purchase-stock-text" role="status">
            <span className="detail-purchase-stock-icon">{stock.status === "loading" ? <Loading variant="inline" announce={false} /> : <Icon name={stockMessage.icon} size={18} />}</span>
            <div>
              <strong>{stockMessage.title}</strong>
              {stockMessage.description && <p>{stockMessage.description}</p>}
              {existing > 0 && <p>Sudah di keranjang: {existing} unit.</p>}
              {canAdjust && !validQuantity && <p>Masukkan jumlah berupa bilangan bulat positif.</p>}
            </div>
          </div>
          <button type="button" className="button button-secondary" disabled={stock.status === "loading" || Boolean(pending)}
            onClick={stock.retry}>Periksa stok</button>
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
          fallbackFocusRef={continueRef}
          onDismiss={dismissConfirmation}
        />
      )}
    </div>
  );
}
