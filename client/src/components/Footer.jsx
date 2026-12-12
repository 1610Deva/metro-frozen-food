import { Link } from "react-router";
import BranchDirectory from "./BranchDirectory";

export default function Footer({ showBranchDirectory = false }) {
  return (
    <footer className="site-footer" id="tentang-kami">
      <div className="container footer-grid">
        <div className="footer-about">
          <h2>Metro Frozen Food</h2>

          <p>
            Pilihan frozen food praktis untuk kebutuhan keluarga di Surabaya.
          </p>
        </div>

        <div className="footer-links">
          <h3>Jelajahi</h3>

          <nav aria-label="Navigasi footer">
            <Link to="/">Beranda</Link>
            <Link to="/#produk">Produk</Link>
            <Link to="/#cara-pemesanan">Cara Pemesanan</Link>
            <Link to="/#tentang-kami">Tentang Kami</Link>
          </nav>
        </div>

        <div className="footer-area">
          <h3>Area Layanan</h3>
          <p>Surabaya &amp; sekitarnya</p>

          {showBranchDirectory && <BranchDirectory />}
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Metro Frozen Food Surabaya</span>

        <span>Belanja mudah setiap hari.</span>
      </div>
    </footer>
  );
}
