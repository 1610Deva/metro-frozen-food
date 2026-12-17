import { Link } from "react-router";
import BranchDirectory from "./BranchDirectory";
import BrandLogo from "./BrandLogo";
import Icon from "./Icon";

export default function Footer({ showBranchDirectory = false }) {
  return (
    <footer className="site-footer" id="tentang-kami">
      <div className="container footer-grid">
        <div className="footer-about">
          <div className="brand footer-brand">
            <BrandLogo className="brand-logo" />
            <h2>Metro Frozen Food</h2>
          </div>

          <p>
            Pilihan frozen food praktis untuk kebutuhan keluarga di Surabaya.
          </p>
        </div>

        <div className="footer-links">
          <h3>Jelajahi</h3>

          <nav aria-label="Navigasi footer">
            <Link to="/">Beranda</Link>
            <Link to="/catalog">Produk</Link>
            <Link to="/#cara-pemesanan">Cara Pemesanan</Link>
            <Link to="/#tentang-kami">Tentang Kami</Link>
          </nav>
        </div>

        <div className="footer-area">
          <h3>Area Layanan</h3>
          <p className="footer-service-area"><Icon name="pin" size={17} /> Surabaya &amp; sekitarnya</p>

          {showBranchDirectory && <BranchDirectory />}
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Metro Frozen Food Surabaya</span>

      </div>
    </footer>
  );
}
