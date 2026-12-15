import { useEffect } from "react";
import { useLocation, useParams, Navigate, Route, Routes } from "react-router";
import { BranchProvider } from "./context/BranchProvider";
import { CartProvider } from "./context/CartProvider";
import ProtectedRoute, { GuestRoute } from "./components/ProtectedRoute";
import { useAuth } from "./context/useAuth";
import HomePage from "./pages/HomePage";
import CatalogPage from "./pages/CatalogPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrderPaymentPage from "./pages/OrderPaymentPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import "./App.css";

function ScrollToHash() {
  const location = useLocation();
  const hashNavigationKey = location.hash ? location.key : undefined;
  useEffect(() => {
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const timer = window.setTimeout(
        () =>
          document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
        50,
      );
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [location.pathname, location.hash, hashNavigationKey]);
  return null;
}

function ProductDetailRoute() {
  const { productId } = useParams();
  return <ProductDetailPage key={productId} />;
}

function CatalogAlias() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/catalog", search, hash }} replace />;
}

// Placeholder: diganti dashboard admin oleh Ida.
function AdminHome() {
  const { user, logout } = useAuth();
  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="text-3xl font-bold text-slate-900">Dashboard Admin</h1>
      <p className="mt-4 text-slate-600">Masuk sebagai {user.email}.</p>
      <button
        onClick={logout}
        className="mt-6 font-semibold text-blue-600 hover:underline"
      >
        Keluar
      </button>
    </div>
  );
}

export default function App() {
  return (
    <BranchProvider>
      <CartProvider>
        <ScrollToHash />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/products" element={<CatalogAlias />} />
          <Route path="/products/:productId" element={<ProductDetailRoute />} />
          <Route element={<ProtectedRoute roles={["CUSTOMER"]} />}>
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders/:orderId/payment" element={<OrderPaymentPage />} />
            <Route path="/orders/:orderId/confirmation" element={<OrderConfirmationPage />} />
          </Route>

          <Route element={<GuestRoute />}>
            <Route path="/masuk" element={<LoginPage />} />
            <Route path="/daftar" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
            <Route path="/admin" element={<AdminHome />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CartProvider>
    </BranchProvider>
  );
}
