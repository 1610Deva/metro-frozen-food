import { Link } from "react-router";
import { getBranchStock } from "../data/branches";
import { useCart } from "../context/useCart";
import { formatRupiah } from "../data/products";
import Icon from "./Icon";

export default function ProductCard({ product }) {
  const { addItem, cartItems, branchId } = useCart();
  const quantity = cartItems.find((item) => item.id === product.id)?.quantity ?? 0;
  const soldOut = getBranchStock(product.id, branchId) <= quantity;
  return (
    <article className="product-card">
      <Link to={`/products/${product.id}`} className="product-picture" aria-label={`Lihat detail ${product.name}`} style={{ backgroundColor: product.background }}>
        <img src={product.image} alt={product.imageAlt} loading="lazy" />
      </Link>
      <div className="product-detail">
        <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
        <p className="product-price">{formatRupiah(product.price)}</p>
        <p className="product-stock"><span aria-hidden="true" />{soldOut ? "Maksimal stok di keranjang" : "Stok tersedia"}</p>
        <button type="button" className="product-add" disabled={soldOut} onClick={() => addItem(product.id)}>
          {quantity ? <><Icon name="plus" size={15} /> Tambah lagi <span className="product-added-count">{quantity}</span></> : <><Icon name="plus" size={15} /> Tambah</>}
        </button>
      </div>
    </article>
  );
}
