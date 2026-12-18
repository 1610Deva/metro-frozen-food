import { useState } from "react";
import { useSearchParams } from "react-router";
import { Link } from "react-router";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Icon from "../components/Icon";
import HomeProductGrid from "../components/HomeProductGrid";
import CategoryGrid from "../components/CategoryGrid";
import { buildCatalogPath } from "../utils/catalog-query";

function SectionHeading({
  id,
  number,
  overline,
  title,
  subtitle,
  action,
  actionHref,
}) {
  return (
    <div className="section-heading">
      <div>
        <div className="eyebrow">
          <span>{number}</span> / {overline}
        </div>
        <h2 id={id}>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {action && (
        <Link className="section-link" to={actionHref}>
          {action} <Icon name="diagonal" size={15} />
        </Link>
      )}
    </div>
  );
}

const benefits = [
  {
    icon: "sparkle",
    title: "Produk Berkualitas",
    description: "Pilihan produk terpercaya",
  },
  {
    icon: "home",
    title: "Cabang Terdekat",
    description: "Dekat dengan kebutuhanmu",
  },
  {
    icon: "diagonal",
    title: "Pengiriman Fleksibel",
    description: "Sesuai jadwal pilihanmu",
  },
  {
    icon: "check",
    title: "Belanja Praktis",
    description: "Mudah dalam beberapa klik",
  },
];

const shippingMethods = [
  {
    icon: "truck",
    number: "01",
    title: "Pengiriman Langsung",
    description:
      "Pesanan dikirim langsung ke alamatmu tanpa menunggu pengiriman gabungan.",
    badge: "Dikirim langsung ke alamat",
    className: "shipping-direct",
  },
  {
    icon: "box",
    number: "02",
    title: "Pengiriman Gabungan",
    description:
      "Pesananmu dikirim bersama pesanan lain dalam jadwal yang sama agar ongkir lebih hemat.",
    badge: "Ongkir lebih hemat",
    className: "shipping-batch",
  },
  {
    icon: "store",
    number: "03",
    title: "Ambil Barang di Toko",
    description:
      "Pilih cabang saat checkout, lalu ambil pesanan setelah mendapat konfirmasi.",
    badge: "Tanpa ongkir",
    className: "shipping-pickup",
  },
];

const testimonials = [
  {
    quote:
      "Biasanya beli frozen food buat stok di rumah. Kalau lagi sibuk, enak tinggal pesan aja, nggak perlu keluar rumah.",
    type: "Pengiriman Langsung",
    className: "quote-blue",
  },
  {
    quote:
      "Kalau buat stok mingguan sih nggak harus sampai hari itu juga. Saya nggak masalah nunggu beberapa hari kalau ongkirnya bisa lebih hemat.",
    type: "Pengiriman Gabungan",
    className: "quote-cream",
  },
  {
    quote:
      "Saya biasanya pesan dulu sebelum pulang kerja. Nanti tinggal mampir ke cabang yang searah sama jalan pulang.",
    type: "Ambil di Toko",
    className: "quote-green",
  },
];

export default function HomePage() {
  const [params] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchTerm, setSearchTerm] = useState(() => params.get("q") ?? "");

  const clearFilters = () => {
    setSelectedCategory(null);
    setSearchTerm("");
  };

  const selectCategory = (category) => {
    setSelectedCategory(category);
    setSearchTerm("");

    document.getElementById("produk")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  return (
    <>
      <Header />

      <main id="beranda">
        <section className="container hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="hero-kicker">
              <span className="yellow-dot" /> Frozen food · Surabaya
            </div>
            <h1 id="hero-title">
              Belanja Frozen Food
              <br />
              Jadi Lebih Mudah!
            </h1>
            <p>
              Stok lauk dan camilan favorit tanpa ribet. Pilih frozen food
              berkualitas dan cara pengiriman yang cocok untukmu.
            </p>
            <div className="hero-buttons">
              <a className="button button-primary" href="#kategori">
                Belanja Sekarang <Icon name="arrow" size={19} />
              </a>
              <a className="button button-secondary" href="#cara-pemesanan">
                Lihat Cara Pemesanan
              </a>
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-halo" />
            <span className="hero-decor hero-decor-one">＋</span>
            <span className="hero-decor hero-decor-two">✳</span>
            <span className="hero-decor hero-decor-three">＋</span>
            <img
              src="/images/nugget.svg"
              alt="Ilustrasi nugget ayam keemasan di atas piring biru"
              fetchPriority="high"
            />
            <div className="hero-status">
              <span className="status-check">
                <Icon name="check" size={15} strokeWidth={3} />
              </span>{" "}
              Siap untuk stok di rumah
            </div>
            <span className="hero-index">01 / Pilihan Metro</span>
          </div>
        </section>

        <section
          className="container benefits"
          aria-label="Keunggulan Metro Frozen Food"
        >
          {benefits.map((benefit) => (
            <div className="benefit" key={benefit.title}>
              <div className="benefit-icon">
                <Icon name={benefit.icon} size={21} />
              </div>
              <div>
                <h2>{benefit.title}</h2>
                <p>{benefit.description}</p>
              </div>
            </div>
          ))}
        </section>

        <section
          className="container categories-section"
          id="kategori"
          aria-labelledby="category-title"
        >
          <SectionHeading
            id="category-title"
            number="01"
            overline="Jelajahi kategori"
            title="Kategori Produk"
            subtitle="Dari lauk sehari-hari sampai camilan favorit."
            action="Semua kategori"
            actionHref="/catalog"
          />

          <CategoryGrid
            selectedCategoryId={selectedCategory?.id}
            onSelect={selectCategory}
          />
        </section>

        <section
          className="container products-section"
          id="produk"
          aria-labelledby="products-title"
        >
          <SectionHeading
            id="products-title"
            number="02"
            overline="Pilihan Metro"
            title="Produk Pilihan"
            subtitle="Favorit praktis untuk isi freezer di rumah."
            action="Lihat semua produk"
            actionHref={buildCatalogPath({
              categoryId: selectedCategory?.id,
              search: searchTerm,
            })}
          />

          {(selectedCategory || searchTerm) && (
            <div className="products-filter">
              <span>
                {searchTerm
                  ? `Hasil pencarian: “${searchTerm}”`
                  : `Kategori: ${selectedCategory.name}`}
              </span>

              <button type="button" onClick={clearFilters}>
                Hapus filter
                <Icon name="close" size={14} />
              </button>
            </div>
          )}

          <HomeProductGrid
            key={JSON.stringify([
              selectedCategory?.id ?? null,
              searchTerm.trim(),
            ])}
            categoryId={selectedCategory?.id}
            search={searchTerm.trim()}
            onClearFilters={clearFilters}
          />
        </section>

        <section
          className="container shipping-section"
          id="cara-pemesanan"
          aria-labelledby="shipping-title"
        >
          <div className="shipping-heading">
            <div>
              <div className="eyebrow yellow-eyebrow">03 / Cara Belanja</div>
              <h2 id="shipping-title">Tiga cara menerima pesanan.</h2>
              <p>
                Pilih cara yang paling cocok dengan kebutuhanmu saat checkout.
              </p>
            </div>
            <div className="checkout-steps">
              <span>Alur checkout</span>
              <p>
                Pilih produk <Icon name="arrow" size={15} /> Pilih metode{" "}
                <Icon name="arrow" size={15} /> Bayar
              </p>
            </div>
          </div>
          <div className="shipping-grid">
            {shippingMethods.map((method) => (
              <article
                className={`shipping-card ${method.className}`}
                key={method.number}
              >
                <div className="shipping-card-top">
                  <span className="shipping-card-icon">
                    <Icon name={method.icon} size={25} />
                  </span>
                  <span className="shipping-number">{method.number}</span>
                </div>
                <h3>{method.title}</h3>
                <p>{method.description}</p>
                <span className="shipping-badge">{method.badge}</span>
              </article>
            ))}
          </div>
          <p className="shipping-note">
            Ongkir, jadwal, dan ketersediaan metode menyesuaikan lokasi serta
            cabang pilihanmu.
          </p>
        </section>

        <section
          className="container testimonials-section"
          aria-labelledby="testimonials-title"
          aria-describedby="testimonials-disclosure"
        >
          <div className="section-heading">
            <div>
              <div className="eyebrow">04 / Pengalaman Belanja</div>
              <h2 id="testimonials-title">Mereka Sudah Coba. Ini Yang Mereka Rasakan</h2>
              <p id="testimonials-disclosure">Cerita ini menggambarkan contoh pengalaman belanja. Tidak ada ulasan pelanggan terverifikasi di bagian ini.</p>
            </div>
          </div>
          <div className="testimonials-grid">
            {testimonials.map((item) => (
              <figure
                className={`testimonial-card ${item.className}`}
                key={item.type}
              >
                <span className="quote-icon">“</span>
                <blockquote>“{item.quote}”</blockquote>
                <figcaption>
                  <span>{item.type}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      </main>
      <Footer showBranchDirectory />
    </>
  );
}
