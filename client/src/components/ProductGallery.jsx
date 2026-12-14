import { useState } from "react";
import Icon from "./Icon";

export default function ProductGallery({ imageUrl, productName }) {
  const [failedImage, setFailedImage] = useState(null);

  const hasImage = Boolean(imageUrl?.trim()) && failedImage !== imageUrl;

  return (
    <figure className="detail-gallery">
      <div
        className={[
          "detail-gallery-main",
          "detail-gallery--api",
          !hasImage ? "detail-gallery--placeholder" : "",
        ].join(" ")}
      >
        {!hasImage && (
          <>
            <span className="detail-art-halo" aria-hidden="true" />

            <span className="detail-art-decor decor-one" aria-hidden="true">
              +
            </span>

            <span className="detail-art-decor decor-two" aria-hidden="true">
              ✳
            </span>

            <span className="detail-art-decor decor-three" aria-hidden="true">
              +
            </span>
          </>
        )}

        {hasImage ? (
          <img
            src={imageUrl}
            alt={productName}
            onError={() => setFailedImage(imageUrl)}
          />
        ) : (
          <div className="detail-image-placeholder">
            <div className="detail-placeholder-icon">
              <Icon name="box" size={72} />
            </div>

            <strong>Foto belum tersedia</strong>

            <span>Foto produk akan ditambahkan kemudian.</span>
          </div>
        )}
      </div>

      <figcaption className="detail-gallery-meta">
        <span>01 / Foto Produk</span>

        <span>{hasImage ? "Foto produk" : "Belum tersedia"}</span>
      </figcaption>
    </figure>
  );
}
