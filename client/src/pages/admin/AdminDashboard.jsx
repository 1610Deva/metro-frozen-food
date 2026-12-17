import { useEffect, useState } from "react";
import BrandLogo from "../../components/BrandLogo";
import Icon from "../../components/Icon";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { AdminModal } from "./AdminUi";
import "./AdminDashboard.css";

const navigationGroups = [
  {
    label: "Umum",
    items: [
      { label: "Overview", icon: "dashboard", to: "/admin", end: true },
      { label: "Analytics", icon: "analytics", to: "/admin/analytics" },
    ],
  },
  {
    label: "Operasional",
    items: [
      { label: "Manajemen Pesanan", icon: "document", to: "/admin/orders" },
      { label: "Batch Delivery", icon: "box", to: "/admin/batches" },
      { label: "Rute Pengantaran", icon: "truck", to: "/admin/delivery-route" },
    ],
  },
  {
    label: "Katalog & Inventaris",
    items: [
      { label: "Manajemen Produk", icon: "box", to: "/admin/products" },
      { label: "Manajemen Kategori", icon: "inventory", to: "/admin/categories" },
      { label: "Pengelolaan Stok", icon: "inventory", to: "/admin/inventory" },
      { label: "Manajemen Cabang", icon: "pin", to: "/admin/branches" },
    ],
  },
];

const routeLabels = [
  { prefix: "/admin/products/new", label: "Tambah Produk" },
  { prefix: "/admin/products", label: "Manajemen Produk" },
  { prefix: "/admin/categories", label: "Manajemen Kategori" },
  { prefix: "/admin/orders", label: "Manajemen Pesanan" },
  { prefix: "/admin/batches", label: "Batch Delivery" },
  { prefix: "/admin/delivery-route", label: "Rute Pengantaran" },
  { prefix: "/admin/analytics", label: "Analytics" },
  { prefix: "/admin/inventory/movements", label: "Riwayat Pergerakan Stok" },
  { prefix: "/admin/inventory", label: "Pengelolaan Stok" },
  { prefix: "/admin/branches", label: "Manajemen Cabang" },
  { prefix: "/admin", label: "Overview" },
];

function initialsFor(name) {
  return name
    .replace(/[._-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function Sidebar({ user, onLogout, onNavigate, mobile = false }) {
  const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Administrator";

  return (
    <aside className={`admin-sidebar ${mobile ? "admin-sidebar--mobile" : "admin-sidebar--desktop"}`}>
      <div className="admin-sidebar__identity">
        <Link className="admin-sidebar__brand" to="/admin" onClick={onNavigate} aria-label="Metro Frozen, Overview">
          <BrandLogo className="admin-sidebar__brand-logo" />
          <span className="admin-sidebar__brand-copy">
            <strong>Metro Frozen Food</strong>
            <span>HALAMAN ADMIN</span>
          </span>
        </Link>

        <div className="admin-sidebar__workspace">
          <Icon name="pin" size={16} />
          <span><small>Area Operasional</small><strong>Surabaya</strong></span>
        </div>
      </div>

      <nav className="admin-sidebar__nav" aria-label="Navigasi Admin">
        {navigationGroups.map(({ label, items }) => (
          <div className="admin-sidebar__nav-group" role="group" aria-label={label} key={label}>
            <div className="admin-sidebar__section-label">{label}</div>
            {items.map((item) => (
              <NavLink
                key={item.to}
                className={({ isActive }) => `admin-sidebar__nav-item${isActive ? " is-active" : ""}`}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
              >
                <Icon name={item.icon} size={20} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="admin-sidebar__account">
        <span className="admin-sidebar__avatar" aria-hidden="true">{initialsFor(displayName)}</span>
        <span className="admin-sidebar__account-copy" title={user?.email || displayName}>
          <strong>{displayName}</strong>
          <small>Administrator</small>
        </span>
        <button className="admin-sidebar__logout" type="button" onClick={onLogout} aria-label="Keluar">
          <Icon name="logout" size={17} />
        </button>
      </div>
    </aside>
  );
}

function MobileNavigation({ user, onLogout }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 820px)");
    const onResize = (event) => { if (!event.matches) setOpen(false); };
    mobile.addEventListener("change", onResize);
    return () => mobile.removeEventListener("change", onResize);
  }, []);

  return (
    <div className="admin-mobile-navigation">
      <button className="admin-button admin-button--secondary" type="button" aria-haspopup="dialog"
        aria-expanded={open} onClick={() => setOpen(true)}>
        <Icon name="menu" size={18} /> Menu
      </button>
      {open && (
        <AdminModal title="Navigasi admin" className="admin-navigation-drawer" onClose={() => setOpen(false)}>
          <Sidebar user={user} onLogout={onLogout} onNavigate={() => setOpen(false)} mobile />
        </AdminModal>
      )}
    </div>
  );
}

export default function AdminDashboard({ user, onLogout }) {
  const { pathname, key } = useLocation();
  const currentRoute = routeLabels.find((route) => pathname.startsWith(route.prefix));

  return (
    <div className="admin-dashboard">
      <Sidebar user={user} onLogout={onLogout} />

      <div className="admin-dashboard__workspace">
        <header className="admin-topbar">
          <MobileNavigation key={key} user={user} onLogout={onLogout} />
          <nav className="admin-breadcrumb" aria-label="Lokasi halaman">
            <Link to="/admin">Admin</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{pathname.startsWith("/admin/products/") && pathname.endsWith("/edit")
              ? "Edit Produk" : currentRoute?.label || "Overview"}</span>
          </nav>
        </header>

        <Outlet />
      </div>
    </div>
  );
}
