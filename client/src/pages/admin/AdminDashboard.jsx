import Icon from "../../components/Icon";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import "./AdminDashboard.css";

const navigationItems = [
  { label: "Overview", icon: "dashboard", to: "/admin", end: true },
  { label: "Manajemen Pesanan", icon: "document", to: "/admin/orders" },
  { label: "Batch Delivery", icon: "box", to: "/admin/batches" },
  { label: "Analytics", icon: "analytics", to: "/admin/analytics" },
  { label: "Pengelolaan Stok", icon: "inventory", to: "/admin/inventory" },
  { label: "Manajemen Cabang", icon: "pin", to: "/admin/branches" },
];

const routeLabels = [
  { prefix: "/admin/orders", label: "Manajemen Pesanan" },
  { prefix: "/admin/batches", label: "Batch Delivery" },
  { prefix: "/admin/analytics", label: "Analytics" },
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

function Sidebar({ user, onLogout }) {
  const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Admin Preview";
  const roleLabel = user?.role === "ADMIN"
    ? "Administrator"
    : user?.role || "Pratinjau lokal";

  return (
    <aside className="admin-sidebar">
      <Link className="admin-sidebar__brand" to="/admin" aria-label="Metro Frozen, Overview">
        <span className="admin-sidebar__brand-icon">
          <Icon name="store" size={18} />
        </span>
        <span className="admin-sidebar__brand-copy">
          <strong>Metro Frozen</strong>
          <span>ADMIN SURABAYA</span>
        </span>
      </Link>

      <div className="admin-sidebar__workspace">
        <Icon name="pin" size={16} />
        <span><small>Area Operasional</small><strong>Surabaya</strong></span>
      </div>

      <div className="admin-sidebar__section-label">RUANG KERJA</div>
      <nav className="admin-sidebar__nav" aria-label="Navigasi Admin">
        {navigationItems.map((item) => (
          <NavLink
            className={({ isActive }) =>
              `admin-sidebar__nav-item${isActive ? " is-active" : ""}`
            }
            to={item.to}
            end={item.end}
            key={item.label}
          >
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="admin-sidebar__account">
        <span className="admin-sidebar__avatar" aria-hidden="true">{initialsFor(displayName)}</span>
        <span className="admin-sidebar__account-copy" title={user?.email || displayName}>
          <strong>{displayName}</strong>
          <small>{roleLabel}</small>
        </span>
        <button className="admin-sidebar__logout" type="button" onClick={onLogout} aria-label="Keluar">
          <Icon name="logout" size={17} />
        </button>
      </div>
    </aside>
  );
}

export default function AdminDashboard({ user, onLogout }) {
  const { pathname } = useLocation();
  const currentRoute = routeLabels.find((route) => pathname.startsWith(route.prefix));

  return (
    <div className="admin-dashboard">
      <Sidebar user={user} onLogout={onLogout} />

      <div className="admin-dashboard__workspace">
        <header className="admin-topbar">
          <div className="admin-breadcrumb" aria-label="Lokasi halaman">
            <Link to="/admin">Admin</Link>
            <span aria-hidden="true">/</span>
            <span>{currentRoute?.label || "Overview"}</span>
          </div>
        </header>

        <Outlet />
      </div>
    </div>
  );
}
