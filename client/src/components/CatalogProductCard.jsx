import { useState } from "react";
import { formatRupiah } from "../data/products";
import Icon from "./Icon";

export default function CatalogProductCard({ product }) {
  const [failedImage, setFailedImage] = useState(null);

  const hasImage =
    Boolean(product.imageUrl) && failedImage !== product.imageUrl;

  return (
    <article className="product-card catalog-product-card">
      <div className="product-picture catalog-product-picture">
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
      </div>

      <div className="product-detail">
        <span className="catalog-product-category">
          {product.category?.name ?? "Frozen Food"}
        </span>

        <h3>{product.name}</h3>

        {product.weightGram && (
          <span className="catalog-product-weight">{product.weightGram} g</span>
        )}

        <p className="product-price">{formatRupiah(product.price)}</p>

        <p className="catalog-product-stock">Stok menunggu pemilihan cabang</p>

        <button type="button" className="product-add" disabled>
          <Icon name="plus" size={15} />
          Belanja segera tersedia
        </button>
      </div>
    </article>
  );
}
