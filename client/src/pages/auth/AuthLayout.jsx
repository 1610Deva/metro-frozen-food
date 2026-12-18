import { Link, NavLink, useLocation } from "react-router";
import BrandLogo from "../../components/BrandLogo";
import foodPlate from "../../assets/auth-food-plate.png";
import { postLoginDestination } from "../../lib/roles";

const tabClass = ({ isActive }) =>
  `flex min-h-11 flex-1 items-center justify-center rounded-lg text-sm font-bold transition-colors ${
    isActive
      ? "bg-[#1C385D] text-white shadow-sm"
      : "text-slate-600 hover:text-navy-900"
  }`;

export default function AuthLayout({ title, subtitle, children }) {
  const location = useLocation();
  const returnState = { from: { pathname: postLoginDestination("CUSTOMER", location.state?.from) } };

  return (
    <div className="min-h-screen bg-cream px-4 py-4 text-[#1C385D] sm:px-8 sm:py-6 [&_a:focus-visible]:outline-[#1C385D]">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-3 py-3 shadow-sm sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Metro Frozen Food - kembali ke beranda">
          <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-slate-200 sm:size-12">
            <BrandLogo alt="" className="size-10 rounded-[10px] object-contain sm:size-11" />
          </span>
          <span className="leading-tight">
            <span className="block text-base font-extrabold sm:text-xl">Metro Frozen</span>
            <span className="block text-[10px] font-bold tracking-[0.15em] text-slate-600">FOOD SURABAYA</span>
          </span>
        </Link>
        <Link to="/" className="flex min-h-11 items-center gap-1 rounded-lg text-sm font-bold hover:underline">
          <span aria-hidden="true">←</span> <span className="hidden sm:inline">Kembali ke</span> Beranda
        </Link>
      </header>

      <main className="mx-auto mt-5 grid max-w-xl gap-6 lg:mt-6 lg:max-w-6xl lg:grid-cols-[0.9fr_1fr]">
        <section className="hidden min-w-0 flex-col gap-6 rounded-3xl bg-[#1C385D] p-10 text-white lg:flex xl:p-12">
          <div>
            <h2 className="text-4xl font-extrabold leading-tight tracking-tight">{title.panel}</h2>
            <p className="mt-3 max-w-sm leading-relaxed text-white/85">{subtitle.panel}</p>
          </div>
          <div className="relative flex-1">
            <img src={foodPlate} alt="" className="absolute inset-0 size-full object-contain" />
          </div>
        </section>

        <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8 xl:px-12">
          <nav className="flex rounded-xl bg-slate-100 p-1" aria-label="Pilih Masuk atau Daftar">
            <NavLink to="/masuk" state={returnState} className={tabClass}>Masuk</NavLink>
            <NavLink to="/daftar" state={returnState} className={tabClass}>Daftar</NavLink>
          </nav>
          <h1 className="mt-6 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
            {title.form}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{subtitle.form}</p>
          {children}
        </section>
      </main>

      <footer className="mx-auto mt-6 max-w-6xl text-xs text-slate-600">
        © 2026 Metro Frozen Food Surabaya
      </footer>
    </div>
  );
}
