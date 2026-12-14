import { Link } from "react-router";
import { formatRupiah } from "../utils/currency";
import Icon from "./Icon";

export default function ProductCard({ product }) {
  return (
    <article className="product-card">
      <Link to={`/products/${product.id}`} className="product-picture" aria-label={`Lihat detail ${product.name}`} style={{ backgroundColor: product.background }}>
        <img src={product.image} alt={product.imageAlt} loading="lazy" />
      </Link>
      <div className="product-detail">
        <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
        <p className="product-price">{formatRupiah(product.price)}</p>
        <Link to={`/products/${product.id}`} className="product-add">
          Lihat Detail <Icon name="arrow" size={15} />
        </Link>
      </div>
    </article>
  );
}
