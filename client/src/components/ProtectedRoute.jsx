import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../context/useAuth";
import { homeFor, postLoginDestination } from "../lib/roles";


// <ProtectedRoute />                 -> harus login
// <ProtectedRoute roles={["ADMIN"]}/> -> harus login dan role sesuai
export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <p className="p-10 text-center text-slate-500">Memuat...</p>;
  }
  if (!user) {
    return <Navigate to="/masuk" state={{ from: location }} replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={homeFor(user.role)} replace />;
  }
  return <Outlet />;
}

// Untuk /masuk dan /daftar: kalau sudah login, jangan tampilkan lagi.
export function GuestRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <p className="p-10 text-center text-slate-500">Memuat...</p>;
  }
  if (user) return <Navigate to={postLoginDestination(user.role, location.state?.from)} replace />;
  return <Outlet />;
}
