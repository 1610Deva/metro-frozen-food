import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";

import CartDrawer from "../components/CartDrawer";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import DataState from "../components/DataState";

import { getProductById } from "../services/product.service";
import { formatRupiah } from "../data/products";

import "./ProductDetailPage.css";

import ProductGallery from "../components/ProductGallery";
import { buildCatalogPath } from "../utils/catalog-query";
import ProductBranchAvailability from "../components/ProductBranchAvailability";
import RelatedProducts from "../components/RelatedProducts";

export default function ProductDetailPage() {
  const { productId } = useParams();

  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProduct() {
      try {
        const data = await getProductById(productId, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setProduct(data);
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setProduct(null);

        if (error.status === 404) {
          setStatus("not-found");
          return;
        }

        if (error.status === 400) {
          setStatus("invalid-id");
          return;
        }

        setError(error.message || "Gagal memuat detail produk.");

        setStatus("error");
      }
    }

    loadProduct();

    return () => controller.abort();
  }, [productId, requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  return (
    <>
      <Header />

      <main className="container product-detail-page">
        <nav className="detail-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Beranda</Link>

          <span aria-hidden="true">/</span>

          <Link to="/catalog">Produk</Link>

          <span aria-hidden="true">/</span>

          <span aria-current="page">{product?.name ?? "Detail Produk"}</span>
        </nav>

        {status === "loading" && (
          <div className="detail-feedback">
            <DataState
              status="loading"
              variant="compact"
              count={2}
              title="Memuat detail produk..."
            />
          </div>
        )}

        {status === "error" && (
          <div className="detail-feedback">
            <DataState
              status="error"
              title="Detail produk gagal dimuat"
              message={error}
              actionLabel="Coba lagi"
              onAction={retry}
            />
          </div>
        )}

        {(status === "not-found" || status === "invalid-id") && (
          <section
            className="detail-not-found"
            aria-labelledby="not-found-title"
          >
            <span className="eyebrow">Produk tidak ditemukan</span>

            <h1 id="not-found-title">
              {status === "invalid-id"
                ? "Link produk tidak valid."
                : "Produk ini tidak tersedia."}
            </h1>

            <p>
              Silakan kembali ke katalog untuk melihat pilihan produk frozen
              food dari Metro.
            </p>

            <Link className="button button-primary" to="/catalog">
              Lihat Katalog
              <Icon name="arrow" size={17} />
            </Link>
          </section>
        )}

        {status === "success" && product && (
          <>
            <section className="detail-intro" aria-labelledby="detail-title">
              <ProductGallery
                key={product.id}
                imageUrl={product.imageUrl}
                productName={product.name}
              />

              <div className="detail-purchase-card">
                <p className="eyebrow detail-type">
                  Frozen Food /{" "}
                  {product.category?.id ? (
                    <Link
                      className="detail-category-link"
                      to={buildCatalogPath({
                        categoryId: product.category.id,
                      })}
                    >
                      {product.category.name}
                    </Link>
                  ) : (
                    "Produk"
                  )}
                </p>

                <h1 id="detail-title">{product.name}</h1>

                <div className="detail-price-row">
                  <strong>{formatRupiah(product.price)}</strong>
                </div>

                <div className="detail-description">
                  <h2>Deskripsi Produk</h2>

                  <p>
                    {product.description?.trim() ||
                      "Deskripsi produk belum tersedia."}
                  </p>
                </div>

                <section
                  className="detail-specifications"
                  aria-labelledby="detail-specifications-title"
                >
                  <h2 id="detail-specifications-title">Informasi Produk</h2>

                  <dl className="detail-specification-list">
                    <div className="detail-specification-row">
                      <dt>SKU</dt>
                      <dd>{product.sku || "Belum tersedia"}</dd>
                    </div>

                    <div className="detail-specification-row">
                      <dt>Kategori</dt>
                      <dd>{product.category?.name || "Belum tersedia"}</dd>
                    </div>

                    <div className="detail-specification-row">
                      <dt>Merek</dt>
                      <dd>{product.brand?.trim() || "Belum tersedia"}</dd>
                    </div>

                    <div className="detail-specification-row">
                      <dt>Berat kemasan</dt>
                      <dd>
                        {product.weightGram > 0
                          ? `${product.weightGram.toLocaleString("id-ID")} g`
                          : "Belum tersedia"}
                      </dd>
                    </div>
                  </dl>
                </section>

                <div className="detail-order-controls">
                  <button
                    type="button"
                    className="button button-primary detail-add-button"
                    disabled
                  >
                    <Icon name="cart" size={17} />
                    Tambah ke Keranjang
                  </button>

                  <p className="detail-purchase-notice">
                    Fitur pembelian belum tersedia.
                  </p>

                  <Link className="detail-continue" to="/catalog">
                    <Icon
                      name="arrow"
                      size={16}
                      className="detail-back-arrow"
                    />
                    Lanjut Belanja
                  </Link>
                </div>
              </div>
            </section>

            <ProductBranchAvailability
              key={product.id}
              productId={product.id}
              productName={product.name}
            />

            <RelatedProducts
              key={`related-${product.id}`}
              productId={product.id}
              categoryId={product.category?.id}
              categoryName={product.category?.name}
            />
          </>
        )}
      </main>

      <Footer showBranchDirectory />
      <CartDrawer />
    </>
  );
}
