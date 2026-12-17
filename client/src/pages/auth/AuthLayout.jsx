import { Link, NavLink, useLocation } from "react-router";
import ridwanFrozenLogo from "../../assets/ridwan-frozen-logo.jpg";
import foodPlate from "../../assets/auth-food-plate.png";
import { postLoginDestination } from "../../lib/roles";

const tabClass = ({ isActive }) =>
  `flex-1 rounded-lg py-2 text-center text-xs font-bold transition lg:py-[0.78vh] lg:text-[0.9vw] lg:leading-[1.82vh] ${
    isActive
      ? "bg-navy-800 text-white shadow-sm"
      : "text-slate-500 hover:text-navy-800"
  }`;

export default function AuthLayout({ eyebrow = "METRO FROZEN FOOD / SURABAYA", title, subtitle, children }) {
  const location = useLocation();
  const returnState = { from: { pathname: postLoginDestination("CUSTOMER", location.state?.from) } };

  return (
    <div className="min-h-screen overflow-x-hidden bg-cream px-4 py-4 sm:px-10 sm:py-[2.6vh]">
      <header className="mx-auto flex h-[6.9vh] max-w-[1328px] items-center justify-between gap-4 rounded-[1.4vw] bg-white px-[1.9vw] shadow-[0_6px_20px_rgba(20,40,75,0.08)]">
        <Link to="/" className="flex min-w-0 items-center gap-[0.4vw]">
          <img
            src={ridwanFrozenLogo}
            alt="Ridwan Frozen"
            className="h-[4.2vh] w-[4.2vh] min-h-8 min-w-8 max-h-11 max-w-11 shrink-0 rounded-[0.8vw] object-cover"
          />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[clamp(14px,1.4vw,20px)] font-extrabold text-navy-800">
              Metro Frozen
            </span>
            <span className="block text-[clamp(7px,0.7vw,10px)] font-bold tracking-[0.15em] text-slate-500">
              FOOD SURABAYA
            </span>
          </span>
        </Link>
        <Link to="/" className="shrink-0 text-[clamp(9px,0.9vw,13px)] font-bold text-navy-800 hover:underline">
          ← Kembali ke Beranda
        </Link>
      </header>

      <main className="mx-auto mt-[2.75vh] grid max-w-[1328px] gap-4 lg:gap-[2.15vw] lg:grid-cols-[0.866fr_1fr]">
        <section className="relative isolate min-h-[520px] overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#183051_0%,#275176_100%)] p-6 text-white lg:min-h-[74.6vh] lg:rounded-[2vw] lg:p-[2.35vw]">
          <div className="relative z-10">
            <p className="text-[clamp(7px,0.7vw,10px)] font-extrabold tracking-[0.22em] text-gold-300">{eyebrow}</p>
            <h2 className="mt-[1.8vh] max-w-[85%] text-[34px] font-extrabold leading-[1.05] tracking-tight lg:text-[5.2vh]">
              {title.panel}
            </h2>
            <p className="mt-[1.4vh] max-w-[85%] text-xs leading-[1.5] text-white/75 lg:text-[1.55vh]">
              {subtitle.panel}
            </p>
          </div>
          <img
            src={foodPlate}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-[8%] top-[38%] z-0 h-[45%] w-[84%] object-fill lg:left-[12.3%] lg:top-[33.2%] lg:h-[50.8%] lg:w-[85.5%]"
          />
          <p className="absolute bottom-6 left-6 right-6 z-10 flex min-h-[45px] items-center rounded-[10px] border border-white/20 bg-white/10 px-3 text-[10px] font-semibold sm:px-4 lg:bottom-[3.25vh] lg:left-[5.6%] lg:right-[5.6%] lg:min-h-[5.9vh] lg:rounded-[1vw] lg:px-[1.1vw] lg:text-[0.95vw]">
            Kirim langsung · Kirim gabungan · Ambil di toko
          </p>
        </section>

        <section className="min-w-0 rounded-[20px] bg-white p-6 shadow-[0_8px_24px_rgba(20,40,75,0.08)] lg:min-h-[74.6vh] lg:rounded-[2vw] lg:pb-[3.4vh] lg:pl-[5.27vw] lg:pr-[4.7vw] lg:pt-[3.4vh]">
          <nav className="flex rounded-[10px] bg-slate-100 p-1 lg:p-[0.52vh]" aria-label="Pilih Masuk atau Daftar">
            <NavLink to="/masuk" state={returnState} className={tabClass}>Masuk</NavLink>
            <NavLink to="/daftar" state={returnState} className={tabClass}>Daftar</NavLink>
          </nav>
          <h1 className="mt-[2.6vh] text-[28px] font-extrabold leading-tight tracking-tight text-navy-800 lg:mt-[2.6vh] lg:text-[3.9vh]">
            {title.form}
          </h1>
          <p className="mt-1 text-[11px] text-slate-500 lg:mt-[0.4vh] lg:text-[1.1vw]">{subtitle.form}</p>
          {children}
        </section>
      </main>

      <footer className="mx-auto mt-8 max-w-[1328px] text-[9px] text-slate-500 lg:mt-[6.8vh] lg:text-[1.05vh]">
        © 2026 Metro Frozen Food Surabaya
      </footer>
    </div>
  );
}
