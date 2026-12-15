import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useCart } from "../context/useCart";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { branchLabel } from "../utils/branch-display";
import BranchSelectionDialog from "./BranchSelectionDialog";
import Icon from "./Icon";
import { readCatalogFilters, buildCatalogPath } from "../utils/catalog-query";

export default function Header() {
  const { cartCount, canManageCart } = useCart();
  const { selectedBranch, customerLocation, hasUnverifiedPreference, selectionNotice } = useBranch();
  const { area, coordinates } = customerLocation;
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, search: locationSearch, key: locationKey } = useLocation();
  const onHomePage = pathname === "/";
  const onProductPage =
    pathname === "/catalog" || pathname.startsWith("/products/");
  const [menuOpen, setMenuOpen] = useState(false);
  const [locationTrigger, setLocationTrigger] = useState(null);
  const branchSummary = selectedBranch
    ? branchLabel(selectedBranch)
    : hasUnverifiedPreference ? "Belum terverifikasi" : "Belum dipilih";
  const catalogFilters = readCatalogFilters(
    new URLSearchParams(pathname === "/catalog" ? locationSearch : ""),
  );

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const handleAuth = async () => {
    setMenuOpen(false);
    if (user) await logout();
    else navigate("/masuk", { state: { from: { pathname } } });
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
            <Link
              className={onHomePage ? "active" : ""}
              aria-current={onHomePage ? "page" : undefined}
              to="/#beranda"
              onClick={() => setMenuOpen(false)}
            >
              Beranda
            </Link>
            <Link
              className={onProductPage ? "active" : ""}
              aria-current={pathname === "/catalog" ? "page" : undefined}
              to="/catalog"
              onClick={() => setMenuOpen(false)}
            >
              Produk
            </Link>
            <Link to="/#cara-pemesanan" onClick={() => setMenuOpen(false)}>
              Cara Pemesanan
            </Link>
            <Link to="/#tentang-kami" onClick={() => setMenuOpen(false)}>
              Tentang Kami
            </Link>
            {user?.role === "CUSTOMER" && <Link to="/orders"
              className={pathname.startsWith("/orders") ? "active" : ""}
              aria-current={pathname === "/orders" ? "page" : undefined}
              onClick={() => setMenuOpen(false)}>Pesanan Saya</Link>}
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
            {(!user || canManageCart) && (
              <Link
                to={user || loading ? "/cart" : "/masuk"}
                state={user || loading ? undefined : { from: { pathname: "/cart" } }}
                aria-label={`Buka keranjang, ${cartCount} item`}
                aria-current={pathname === "/cart" ? "page" : undefined}
                className="header-cart"
              >
                <Icon name="cart" size={23} />
                <span className="cart-badge">{cartCount}</span>
              </Link>
            )}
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
          <div className="delivery-location-summary" role="status">
            <span>Cabang: <strong>{branchSummary}</strong></span>
            {!area && coordinates ? (
              <strong>Lokasi perangkat terdeteksi</strong>
            ) : (
              <span>Area: <strong>{area || "Belum diisi"}</strong></span>
            )}
            {selectionNotice && <span className="delivery-location-notice">{selectionNotice}</span>}
          </div>
          <button type="button" aria-haspopup="dialog" onClick={(event) => setLocationTrigger(event.currentTarget)}>
            Atur cabang dan lokasi <Icon name="diagonal" size={13} />
          </button>
        </div>
      </div>
      {locationTrigger && (
        <BranchSelectionDialog
          trigger={locationTrigger}
          onDismiss={() => setLocationTrigger(null)}
        />
      )}
    </>
  );
}
