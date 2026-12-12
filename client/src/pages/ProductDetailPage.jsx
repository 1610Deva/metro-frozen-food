import { useState } from "react";
import { Link, useParams } from "react-router";
import CartDrawer from "../components/CartDrawer";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import ProductCard from "../components/ProductCard";
import { useCart } from "../context/useCart";
import { branches, getBranchStock, getStockStatus } from "../data/branches";
import { categories, formatRupiah, products } from "../data/products";
import "./ProductDetailPage.css";

const gallery = [
  {
    key: "serving",
    label: "Penyajian",
    imageLabel: "Ilustrasi penyajian",
    caption: "01 / Ilustrasi penyajian",
  },
  {
    key: "angle",
    label: "Sudut lain",
    imageLabel: "Sudut pandang alternatif ilustrasi",
    caption: "02 / Sudut pandang lain",
  },
  {
    key: "texture",
    label: "Tekstur",
    imageLabel: "Detail ilustrasi produk",
    caption: "03 / Detail ilustrasi",
  },
];

export default function ProductDetailPage() {
  const { productId } = useParams();
  const { cartItems, addItem, setCartOpen, branchId, selectBranch } = useCart();
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const product = products.find((item) => item.id === productId);

  if (!product) {
    return (
      <>
        <Header />
        <main
          className="container detail-not-found"
          aria-labelledby="not-found-title"
        >
          <span className="eyebrow">Produk tidak ditemukan</span>
          <h1 id="not-found-title">Produk ini belum tersedia.</h1>
          <p>
            Silakan kembali untuk melihat pilihan frozen food yang ada di Metro.
          </p>
          <Link className="button button-primary" to="/catalog">
            Lihat produk pilihan <Icon name="arrow" size={17} />
          </Link>
        </main>
        <Footer />
        <CartDrawer />
      </>
    );
  }

  const categoryName =
    categories.find((category) => category.id === product.category)?.name ??
    "Frozen Food";
  const currentBranch =
    branches.find((branch) => branch.id === branchId) ?? branches[0];
  const stock = getBranchStock(product.id, currentBranch.id);
  const alreadyInCart =
    cartItems.find((item) => item.id === product.id)?.quantity ?? 0;
  const remaining = Math.max(0, stock - alreadyInCart);
  const chosenQuantity = Math.min(quantity, Math.max(remaining, 1));
  const status = getStockStatus(stock);
  const currentGallery = gallery[galleryIndex];
  const relatedProducts = products
    .filter((item) => item.id !== product.id)
    .slice(0, 4);

  const handleAdd = () => {
    if (remaining === 0) return;
    addItem(product.id, chosenQuantity);
    setQuantity(1);
    setCartOpen(true);
  };

  return (
    <>
      <Header />
      <main className="container product-detail-page">
        <nav className="detail-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Beranda</Link>
          <span aria-hidden="true">/</span>
          <Link to="/catalog">Produk</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{product.name}</span>
        </nav>

        <section className="detail-intro" aria-labelledby="detail-title">
          <div className="detail-gallery">
            <div
              className={`detail-gallery-main gallery-${currentGallery.key}`}
              style={{ "--gallery-bg": product.background }}
            >
              <span className="detail-art-halo" aria-hidden="true" />
              <span className="detail-art-decor decor-one" aria-hidden="true">
                ＋
              </span>
              <span className="detail-art-decor decor-two" aria-hidden="true">
                ✳
              </span>
              <span className="detail-art-decor decor-three" aria-hidden="true">
                ＋
              </span>
              <img
                src={product.image}
                alt={`${product.imageAlt} — ${currentGallery.imageLabel.toLowerCase()}`}
              />
              <span className="detail-gallery-caption">
                {currentGallery.caption}
              </span>
            </div>
            <div
              className="detail-thumbnails"
              role="group"
              aria-label="Pilihan tampilan ilustrasi produk"
            >
              {gallery.map((view, index) => (
                <button
                  className={`detail-thumbnail ${galleryIndex === index ? "is-selected" : ""}`}
                  key={view.key}
                  type="button"
                  aria-pressed={galleryIndex === index}
                  onClick={() => setGalleryIndex(index)}
                >
                  <span
                    className={`detail-thumb-picture gallery-${view.key}`}
                    style={{ "--gallery-bg": product.background }}
                  >
                    <img src={product.image} alt="" />
                  </span>
                  <span className="detail-thumb-label">{view.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="detail-purchase-card">
            <p className="eyebrow detail-type">Frozen Food / {categoryName}</p>
            <h1 id="detail-title">{product.name}</h1>
            <p className="detail-weight">Kemasan {product.weight}</p>
            <div className="detail-price-row">
              <strong>{formatRupiah(product.price)}</strong>
              <span className={`detail-stock-pill stock-${status.key}`}>
                <i aria-hidden="true" />
                {status.label}
              </span>
            </div>
            <div className="detail-description">
              <h2>Deskripsi Produk</h2>
              <p>{product.description}</p>
            </div>
            <div className="detail-order-controls">
              <label id="detail-quantity-label">Jumlah</label>
              <div className="detail-quantity-row">
                <div
                  className="detail-stepper"
                  role="group"
                  aria-labelledby="detail-quantity-label"
                >
                  <button
                    type="button"
                    aria-label="Kurangi jumlah"
                    disabled={chosenQuantity <= 1 || remaining === 0}
                    onClick={() =>
                      setQuantity((current) => Math.max(1, current - 1))
                    }
                  >
                    <Icon name="minus" size={18} />
                  </button>
                  <output aria-live="polite">{chosenQuantity}</output>
                  <button
                    type="button"
                    aria-label="Tambah jumlah"
                    disabled={chosenQuantity >= remaining}
                    onClick={() =>
                      setQuantity((current) => Math.min(remaining, current + 1))
                    }
                  >
                    <Icon name="plus" size={18} />
                  </button>
                </div>
                <button
                  type="button"
                  className="button button-primary detail-add-button"
                  onClick={handleAdd}
                  disabled={remaining === 0}
                >
                  <Icon name="plus" size={16} />{" "}
                  {remaining === 0
                    ? "Stok tidak tersedia"
                    : "Tambah ke Keranjang"}
                </button>
              </div>
              {remaining === 0 && stock > 0 && (
                <p className="detail-limit-message" role="status">
                  Seluruh stok simulasi cabang ini sudah ada di keranjangmu.
                </p>
              )}
              {stock === 0 && (
                <p className="detail-limit-message" role="status">
                  Pilih cabang lain yang masih memiliki stok.
                </p>
              )}
              <Link className="detail-continue" to="/catalog">
                <Icon name="arrow" size={16} className="detail-back-arrow" />{" "}
                Lanjut Belanja
              </Link>
            </div>
            <p className="detail-branch-hint">
              Cabang terpilih: <strong>{currentBranch.name}</strong> ·
              Bandingkan stok simulasi di bagian bawah.
            </p>
          </div>
        </section>

        <section
          className="detail-branches"
          aria-labelledby="branch-section-title"
        >
          <p className="eyebrow">Informasi cabang</p>
          <h2 id="branch-section-title">Ketersediaan Stok Cabang</h2>
          <p className="detail-branches-intro">
            Pilih cabang untuk pesananmu. Cek stok {product.name} sebelum
            menambahkan ke keranjang.
          </p>
          <div
            className="detail-branch-grid"
            role="group"
            aria-label="Pilih cabang"
          >
            {branches.map((branch) => {
              const branchStock = getBranchStock(product.id, branch.id);
              const branchStatus = getStockStatus(branchStock);
              const selected = branchId === branch.id;
              return (
                <button
                  type="button"
                  className={`detail-branch-card ${selected ? "branch-selected" : ""}`}
                  key={branch.id}
                  aria-pressed={selected}
                  disabled={branchStock === 0}
                  onClick={() => {
                    selectBranch(branch.id);
                    setQuantity(1);
                  }}
                >
                  <span className="detail-branch-top">
                    <span className="detail-branch-icon">
                      <Icon name="pin" size={23} />
                    </span>
                    <span
                      className="detail-branch-select-indicator"
                      aria-hidden="true"
                    >
                      {selected ? (
                        <Icon name="check" size={14} strokeWidth={3} />
                      ) : branchStock === 0 ? (
                        <Icon name="minus" size={13} />
                      ) : null}
                    </span>
                  </span>
                  <strong>Cabang {branch.name}</strong>
                  <span className="detail-branch-note">
                    {selected
                      ? "Cabang terpilih"
                      : branchStock === 0
                        ? "Tidak bisa dipilih"
                        : "Bisa dipilih"}
                  </span>
                  <span
                    className={`detail-branch-stock stock-${branchStatus.key}`}
                  >
                    <i aria-hidden="true" />
                    {branchStatus.label}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="detail-branch-footnote">
            Data cabang dan stok merupakan simulasi UI, bukan ketersediaan
            aktual. Mengganti cabang dapat menyesuaikan jumlah barang dalam
            keranjang demo.
          </p>
        </section>

        <section className="detail-related" aria-labelledby="related-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">02 / Lengkapi belanja</p>
              <h2 id="related-title">Produk Terkait</h2>
              <p>Pilihan lain untuk isi freezer di rumah.</p>
            </div>
            <Link className="section-link" to="/catalog">
              Lihat semua produk <Icon name="diagonal" size={15} />
            </Link>
          </div>
          <div className="product-grid detail-related-grid">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      </main>
      <Footer />
      <CartDrawer />
    </>
  );
}
