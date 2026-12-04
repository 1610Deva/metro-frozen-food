import { Link, Route, Routes } from "react-router";
import ProtectedRoute, { GuestRoute } from "./components/ProtectedRoute";
import { useAuth } from "./context/useAuth";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";

function AuthStatus() {
  const { user, logout } = useAuth();
  if (!user) {
    return (
      <p className="mt-6 text-sm text-slate-600">
        <Link to="/masuk" className="font-semibold text-blue-600 hover:underline">Masuk</Link>
        {" / "}
        <Link to="/daftar" className="font-semibold text-blue-600 hover:underline">Daftar</Link>
      </p>
    );
  }
  return (
    <p className="mt-6 text-sm text-slate-600">
      Halo, <b>{user.name}</b> ({user.role}){" "}
      <button onClick={logout} className="font-semibold text-blue-600 hover:underline">Keluar</button>
    </p>
  );
}

// Placeholder: diganti dashboard admin oleh Ida.
function AdminHome() {
  const { user, logout } = useAuth();
  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="text-3xl font-bold text-slate-900">Dashboard Admin</h1>
      <p className="mt-4 text-slate-600">Masuk sebagai {user.email}.</p>
      <button onClick={logout} className="mt-6 font-semibold text-blue-600 hover:underline">Keluar</button>
    </div>
  );
}

function Home() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <span className="text-sm font-semibold text-blue-600">
        METRO FROZEN FOOD
      </span>

      <h1 className="mt-4 text-4xl font-bold text-slate-900">
        Frontend Initialization
      </h1>

      <p className="mt-4 text-slate-600">
        React, Tailwind CSS, and React Router are ready.
      </p>

      <AuthStatus />

      <Link
        to="/catalog"
        className="mt-8 inline-block rounded-lg bg-blue-600 px-5 py-3 font-medium text-white hover:bg-blue-700"
      >
        Open Catalog
      </Link>
    </div>
  );
}

function Catalog() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="text-3xl font-bold text-slate-900">Product Catalog</h1>

      <p className="mt-4 text-slate-600">
        Catalog route is working successfully.
      </p>

      <Link to="/" className="mt-6 inline-block text-blue-600 hover:underline">
        Back to Home
      </Link>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/catalog" element={<Catalog />} />

      <Route element={<GuestRoute />}>
        <Route path="/masuk" element={<LoginPage />} />
        <Route path="/daftar" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
        <Route path="/admin" element={<AdminHome />} />
      </Route>
    </Routes>
  );
}

export default App;
