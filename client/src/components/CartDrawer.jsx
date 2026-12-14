import { useEffect } from "react";
import { branches } from "../data/branches";
import { formatRupiah } from "../data/products";
import { useCart } from "../context/useCart";
import Icon from "./Icon";

export default function CartDrawer() {
  const { cartItems, cartCount, cartTotal, isCartOpen, setCartOpen, updateQuantity, clearCart, branchId } = useCart();

  useEffect(() => {
    if (!isCartOpen) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setCartOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isCartOpen, setCartOpen]);

  if (!isCartOpen) return null;

  return (
    <div className="drawer-root">
      <button type="button" className="drawer-backdrop" aria-label="Tutup keranjang" onClick={() => setCartOpen(false)} />
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
        <div className="drawer-head">
          <div>
            <span className="eyebrow">Simulasi belanja</span>
            <h2 id="cart-title">Keranjang demo <span className="cart-title-count">{cartCount}</span></h2>
            <p className="cart-branch">Cabang keranjang demo: {branches.find((branch) => branch.id === branchId)?.name ?? "Gubeng"} · Stok simulasi</p>
          </div>
          <button type="button" className="icon-button" aria-label="Tutup keranjang" onClick={() => setCartOpen(false)}><Icon name="close" /></button>
        </div>
        {cartItems.length === 0 ? (
          <div className="empty-cart">
            <div className="empty-cart-icon"><Icon name="cart" size={32} /></div>
            <h3>Keranjang masih kosong</h3>
            <p>Yuk, pilih frozen food favoritmu dulu!</p>
            <button type="button" className="button button-primary" onClick={() => setCartOpen(false)}>Lanjut belanja <Icon name="arrow" size={16} /></button>
          </div>
        ) : (
          <>
            <div className="cart-list">
              {cartItems.map((item) => (
                <div className="cart-line" key={item.id}>
                  <div className="cart-line-picture" style={{ background: item.background }}><img src={item.image} alt="" /></div>
                  <div className="cart-line-detail">
                    <strong>{item.name}</strong>
                    <span>{formatRupiah(item.price)}</span>
                    <div className="quantity-control">
                      <button type="button" aria-label={`Kurangi ${item.name}`} onClick={() => updateQuantity(item.id, item.quantity - 1)}><Icon name="minus" size={15} /></button>
                      <span aria-label={`Jumlah ${item.name}: ${item.quantity}`}>{item.quantity}</span>
                      <button type="button" disabled={item.quantity >= item.stock} aria-label={`Tambah ${item.name}`} onClick={() => updateQuantity(item.id, item.quantity + 1)}><Icon name="plus" size={15} /></button>
                    </div>
                  </div>
                  <button type="button" className="remove-item" aria-label={`Hapus ${item.name}`} onClick={() => updateQuantity(item.id, 0)}><Icon name="trash" size={17} /></button>
                </div>
              ))}
            </div>
            <div className="cart-summary">
              <button type="button" className="clear-cart" onClick={clearCart}>Kosongkan keranjang</button>
              <div className="cart-total"><span>Subtotal</span><strong>{formatRupiah(cartTotal)}</strong></div>
              <p>Belum termasuk ongkos kirim. Checkout akan tersedia setelah integrasi backend.</p>
              <button type="button" className="button button-primary button-wide" disabled>Checkout belum tersedia</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
