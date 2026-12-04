import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { useCart } from "../context/useCart";
import Icon from "./Icon";

export default function Header({ onSearch = () => {} }) {
  const { cartCount, setCartOpen } = useCart();
  const { pathname } = useLocation();
  const onHomePage = pathname === "/";
  const onProductPage = pathname === "/catalog" || pathname.startsWith("/products/");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [area, setArea] = useState("Surabaya");
  const [areaDraft, setAreaDraft] = useState(area);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setLocationOpen(false);
        setLoginOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const searchProducts = (event) => {
    event.preventDefault();
    onSearch(search.trim());
    setMenuOpen(false);
    if (window.location.pathname === "/") {
      document.getElementById("produk")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <>
      <div className="announcement-bar">
        <div className="container announcement-inner">
          <span><Icon name="sparkle" size={13} /> Frozen food pilihan, siap dikirim ke rumah Anda</span>
          <span className="announcement-right">Melayani area Surabaya &amp; sekitarnya</span>
        </div>
      </div>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" aria-label="Metro Frozen Food - kembali ke beranda" className="brand">
            <span className="brand-icon"><span>Metro</span><small>FOOD</small></span>
            <span className="brand-text"><strong>Metro Frozen</strong><small>FOOD SURABAYA</small></span>
          </Link>
          <nav className={`main-nav ${menuOpen ? "mobile-open" : ""}`} aria-label="Navigasi utama">
            <a className={onHomePage ? "active" : ""} aria-current={onHomePage ? "page" : undefined} href="/#beranda" onClick={() => setMenuOpen(false)}>Beranda</a>
            <a className={onProductPage ? "active" : ""} aria-current={onProductPage ? "page" : undefined} href="/#produk" onClick={() => setMenuOpen(false)}>Produk</a>
            <a href="/#cara-pemesanan" onClick={() => setMenuOpen(false)}>Cara Pemesanan</a>
            <a href="/#tentang-kami" onClick={() => setMenuOpen(false)}>Tentang Kami</a>
          </nav>
          <form className="header-search" role="search" onSubmit={searchProducts}>
            <Icon name="search" size={19} />
            <input aria-label="Cari produk" placeholder="Cari produk favoritmu..." value={search} onChange={(event) => setSearch(event.target.value)} />
            {search && <button type="submit" className="search-submit" aria-label="Mulai pencarian"><Icon name="arrow" size={17} /></button>}
          </form>
          <div className="header-actions">
            <button type="button" aria-label={`Buka keranjang, ${cartCount} item`} className="header-cart" onClick={() => setCartOpen(true)}>
              <Icon name="cart" size={23} />
              <span className="cart-badge">{cartCount}</span>
            </button>
            <button type="button" className="header-login" onClick={() => setLoginOpen(true)}>Login</button>
            <button type="button" className="mobile-toggle" aria-label={menuOpen ? "Tutup menu" : "Buka menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? "close" : "menu"} size={24} /></button>
          </div>
        </div>
      </header>
      <div className="delivery-bar container">
        <div className="delivery-location"><Icon name="pin" size={18} /><span>Kirim ke: <strong>{area}</strong></span><button type="button" onClick={() => { setAreaDraft(area); setLocationOpen(true); }}>Ubah lokasi <Icon name="diagonal" size={13} /></button></div>
        <p>Pengiriman mudah, sampai ke rumah</p>
      </div>
      {locationOpen && (
        <div className="modal-root" role="presentation">
          <button type="button" className="modal-backdrop" aria-label="Tutup dialog lokasi" onClick={() => setLocationOpen(false)} />
          <div className="site-modal" role="dialog" aria-modal="true" aria-labelledby="location-title">
            <button type="button" className="icon-button modal-close" aria-label="Tutup" onClick={() => setLocationOpen(false)}><Icon name="close" /></button>
            <div className="modal-illustration"><Icon name="pin" size={28} /></div>
            <h2 id="location-title">Lokasi pengiriman</h2>
            <p>Tuliskan area tujuan. Ketersediaan layanan dan ongkir akan dikonfirmasi saat checkout tersedia.</p>
            <form onSubmit={(event) => { event.preventDefault(); if (areaDraft.trim()) { setArea(areaDraft.trim()); setLocationOpen(false); } }}>
              <label htmlFor="delivery-area">Area / kecamatan</label>
              <input id="delivery-area" maxLength={55} value={areaDraft} onChange={(event) => setAreaDraft(event.target.value)} placeholder="Contoh: Rungkut, Surabaya" required />
              <button type="submit" className="button button-primary button-wide">Simpan lokasi</button>
            </form>
          </div>
        </div>
      )}
      {loginOpen && (
        <div className="modal-root" role="presentation">
          <button type="button" className="modal-backdrop" aria-label="Tutup dialog login" onClick={() => setLoginOpen(false)} />
          <div className="site-modal" role="dialog" aria-modal="true" aria-labelledby="login-title">
            <button type="button" className="icon-button modal-close" aria-label="Tutup" onClick={() => setLoginOpen(false)}><Icon name="close" /></button>
            <div className="modal-illustration"><Icon name="lock" size={28} /></div>
            <h2 id="login-title">Login segera hadir</h2>
            <p>Halaman autentikasi belum diimplementasikan. Untuk sekarang, kamu bisa menjelajahi produk dan mencoba keranjang demo.</p>
            <button type="button" className="button button-primary button-wide" onClick={() => setLoginOpen(false)}>Lanjut jelajahi Metro</button>
          </div>
        </div>
      )}
    </>
  );
}
