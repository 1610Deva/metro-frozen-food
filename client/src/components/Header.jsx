import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useCart } from "../context/useCart";
import { useAuth } from "../context/useAuth";
import Icon from "./Icon";
import { readCatalogFilters, buildCatalogPath } from "../utils/catalog-query";

export default function Header() {
  const { cartCount, setCartOpen } = useCart();
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, search: locationSearch, key: locationKey } = useLocation();
  const onHomePage = pathname === "/";
  const onProductPage =
    pathname === "/catalog" || pathname.startsWith("/products/");
  const [menuOpen, setMenuOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [area, setArea] = useState("Surabaya");
  const [areaDraft, setAreaDraft] = useState(area);
  const catalogFilters = readCatalogFilters(
    new URLSearchParams(pathname === "/catalog" ? locationSearch : ""),
  );

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setLocationOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const handleAuth = async () => {
    setMenuOpen(false);
    if (user) await logout();
    else navigate("/masuk");
  };

  const searchProducts = (event) => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const term = String(formData.get("search") ?? "");

    const destination = buildCatalogPath({
      ...catalogFilters,
      search: term,
    });

    if (destination !== `${pathname}${locationSearch}`) {
      navigate(destination);
    }

    setMenuOpen(false);

    if (pathname === "/catalog") {
      document
        .getElementById("catalog-results")
        ?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <>
      <div className="announcement-bar">
        <div className="container announcement-inner">
          <span>
            <Icon name="sparkle" size={13} /> Frozen food pilihan, siap dikirim
            ke rumah Anda
          </span>
          <span className="announcement-right">
            Melayani area Surabaya &amp; sekitarnya
          </span>
        </div>
      </div>
      <header className="site-header">
        <div className="container header-inner">
          <Link
            to="/"
            aria-label="Metro Frozen Food - kembali ke beranda"
            className="brand"
          >
            <span className="brand-icon">
              <span>Metro</span>
              <small>FOOD</small>
            </span>
            <span className="brand-text">
              <strong>Metro Frozen</strong>
              <small>FOOD SURABAYA</small>
            </span>
          </Link>
          <nav
            className={`main-nav ${menuOpen ? "mobile-open" : ""}`}
            aria-label="Navigasi utama"
          >
            <a
              className={onHomePage ? "active" : ""}
              aria-current={onHomePage ? "page" : undefined}
              href="/#beranda"
              onClick={() => setMenuOpen(false)}
            >
              Beranda
            </a>
            <Link
              className={onProductPage ? "active" : ""}
              aria-current={pathname === "/catalog" ? "page" : undefined}
              to="/catalog"
              onClick={() => setMenuOpen(false)}
            >
              Produk
            </Link>
            <a href="/#cara-pemesanan" onClick={() => setMenuOpen(false)}>
              Cara Pemesanan
            </a>
            <a href="/#tentang-kami" onClick={() => setMenuOpen(false)}>
              Tentang Kami
            </a>
            <button
              type="button"
              className="min-[721px]:hidden min-h-[43px] text-left text-[11px] font-bold"
              disabled={loading}
              onClick={handleAuth}
            >
              {user ? "Keluar" : "Login"}
            </button>
          </nav>

          <form
            key={locationKey}
            className="header-search"
            role="search"
            onSubmit={searchProducts}
          >
            <Icon name="search" size={19} />

            <input
              type="search"
              name="search"
              aria-label="Cari produk"
              placeholder="Cari produk favoritmu..."
              maxLength={100}
              defaultValue={catalogFilters.search}
            />

            <button
              type="submit"
              className="search-submit"
              aria-label="Mulai pencarian"
            >
              <Icon name="arrow" size={17} />
            </button>
          </form>

          <div className="header-actions">
            <button
              type="button"
              aria-label={`Buka keranjang, ${cartCount} item`}
              className="header-cart"
              onClick={() => setCartOpen(true)}
            >
              <Icon name="cart" size={23} />
              <span className="cart-badge">{cartCount}</span>
            </button>
            <button
              type="button"
              className="header-login"
              disabled={loading}
              onClick={handleAuth}
            >
              {user ? "Keluar" : "Login"}
            </button>
            <button
              type="button"
              className="mobile-toggle"
              aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <Icon name={menuOpen ? "close" : "menu"} size={24} />
            </button>
          </div>
        </div>
      </header>
      <div className="delivery-bar container">
        <div className="delivery-location">
          <Icon name="pin" size={18} />
          <span>
            Kirim ke: <strong>{area}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setAreaDraft(area);
              setLocationOpen(true);
            }}
          >
            Ubah lokasi <Icon name="diagonal" size={13} />
          </button>
        </div>
        <p>Pengiriman mudah, sampai ke rumah</p>
      </div>
      {locationOpen && (
        <div className="modal-root" role="presentation">
          <button
            type="button"
            className="modal-backdrop"
            aria-label="Tutup dialog lokasi"
            onClick={() => setLocationOpen(false)}
          />
          <div
            className="site-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="location-title"
          >
            <button
              type="button"
              className="icon-button modal-close"
              aria-label="Tutup"
              onClick={() => setLocationOpen(false)}
            >
              <Icon name="close" />
            </button>
            <div className="modal-illustration">
              <Icon name="pin" size={28} />
            </div>
            <h2 id="location-title">Lokasi pengiriman</h2>
            <p>
              Tuliskan area tujuan. Ketersediaan layanan dan ongkir akan
              dikonfirmasi saat checkout tersedia.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (areaDraft.trim()) {
                  setArea(areaDraft.trim());
                  setLocationOpen(false);
                }
              }}
            >
              <label htmlFor="delivery-area">Area / kecamatan</label>
              <input
                id="delivery-area"
                maxLength={55}
                value={areaDraft}
                onChange={(event) => setAreaDraft(event.target.value)}
                placeholder="Contoh: Rungkut, Surabaya"
                required
              />
              <button
                type="submit"
                className="button button-primary button-wide"
              >
                Simpan lokasi
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
