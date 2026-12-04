import { Link, useNavigate } from "react-router";
import CartDrawer from "../components/CartDrawer";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";

export default function CatalogPlaceholder() {
  const navigate = useNavigate();
  return (
    <>
      <Header onSearch={(term) => navigate(`/?q=${encodeURIComponent(term)}#produk`)} />
      <main className="container placeholder-page">
        <span className="eyebrow">Tahap development berikutnya</span>
        <h1>Katalog produk</h1>
        <p>Halaman katalog belum dikembangkan. Untuk sementara, kamu bisa melihat empat produk pilihan pada homepage.</p>
        <Link className="button button-primary" to="/#produk">Kembali ke produk pilihan <Icon name="arrow" size={18} /></Link>
      </main>
      <Footer />
      <CartDrawer />
    </>
  );
}
