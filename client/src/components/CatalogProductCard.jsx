import { useState } from "react";
import { Link } from "react-router";
import { formatRupiah } from "../utils/currency";
import { useBranch } from "../context/useBranch";
import Icon from "./Icon";

export default function CatalogProductCard({ product }) {
  const [failedImage, setFailedImage] = useState(null);
  const { selectedBranch } = useBranch();

  const hasImage =
    Boolean(product.imageUrl) && failedImage !== product.imageUrl;

  const detailPath = `/products/${encodeURIComponent(product.id)}`;

  return (
    <article className="product-card catalog-product-card">
      <Link
        to={detailPath}
        className="product-picture catalog-product-picture"
        aria-label={`Lihat detail ${product.name}`}
      >
        {hasImage ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            onError={() => setFailedImage(product.imageUrl)}
          />
        ) : (
          <div className="product-image-placeholder">
            <Icon name="box" size={42} />
            <span>Foto belum tersedia</span>
          </div>
        )}
      </Link>

      <div className="product-detail">
        <span className="catalog-product-category">
          {product.category?.name ?? "Frozen Food"}
        </span>

        <h3>
          <Link to={detailPath}>{product.name}</Link>
        </h3>

        {product.weightGram > 0 && (
          <span className="catalog-product-weight">{product.weightGram} g</span>
        )}

        <p className="product-price">{formatRupiah(product.price)}</p>

        <p className="catalog-product-stock">
          {selectedBranch ? "Cek stok cabang pilihan di detail" : "Cek stok per cabang di detail"}
        </p>

        <Link
          to={detailPath}
          className="product-add catalog-detail-link"
          aria-label={`Lihat detail ${product.name}`}
        >
          Lihat Detail
          <Icon name="arrow" size={15} />
        </Link>
      </div>
    </article>
  );
}
