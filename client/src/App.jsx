import { useEffect } from "react";
import { useLocation, useParams, Navigate, Route, Routes } from "react-router";
import { BranchProvider } from "./context/BranchProvider";
import { CartProvider } from "./context/CartProvider";
import ProtectedRoute, { GuestRoute } from "./components/ProtectedRoute";
import ShoppingAssistant from "./components/ShoppingAssistant";
import { useAuth } from "./context/useAuth";
import HomePage from "./pages/HomePage";
import CatalogPage from "./pages/CatalogPage";
import CartPage from "./pages/CartPage";
import CheckoutPage, { CheckoutDraftScope } from "./pages/CheckoutPage";
import OrderPaymentPage from "./pages/OrderPaymentPage";
import OrderHistoryPage from "./pages/OrderHistoryPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage";
import AdminBranchesPage from "./pages/admin/AdminBranchesPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import AdminProductsPage from "./pages/admin/AdminProductsPage";
import AdminProductForm from "./pages/admin/AdminProductForm";
import { AdminAnalyticsPage } from "./pages/admin/AdminViews";
import AdminBatchPage from "./pages/admin/AdminBatchPage";
import AdminDeliveryRoutePage from "./pages/admin/AdminDeliveryRoutePage";
import AdminOrdersPage from "./pages/admin/AdminOrdersPage";
import AdminOrderDetailPage from "./pages/admin/AdminOrderDetailPage";
import AdminInventoryPage from "./pages/admin/AdminInventoryPage";
import AdminStockMovementsPage from "./pages/admin/AdminStockMovementsPage";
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

function AdminHome() {
  const { user, logout, sessionKey } = useAuth();
  return <AdminDashboard key={sessionKey} user={user} onLogout={logout} />;
}

function AdminInventoryRoute() {
  const { branchSlug } = useParams();
  return <AdminInventoryPage key={branchSlug || "all-products"} />;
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
            <Route element={<CheckoutDraftScope />}>
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
            </Route>
            <Route path="/orders/:orderId/payment" element={<OrderPaymentPage />} />
            <Route path="/orders/:orderId/confirmation" element={<OrderConfirmationPage />} />
            <Route path="/orders" element={<OrderHistoryPage />} />
            <Route path="/orders/:orderId" element={<OrderDetailPage />} />
          </Route>

          <Route element={<GuestRoute />}>
            <Route path="/masuk" element={<LoginPage />} />
            <Route path="/daftar" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
            <Route path="/admin" element={<AdminHome />}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="orders/:orderId" element={<AdminOrderDetailPage />} />
              <Route path="batches" element={<AdminBatchPage />} />
              <Route path="delivery-route" element={<AdminDeliveryRoutePage />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
              <Route path="inventory" element={<AdminInventoryRoute />} />
              <Route path="inventory/movements" element={<AdminStockMovementsPage />} />
              <Route path="inventory/:branchSlug" element={<AdminInventoryRoute />} />
              <Route path="branches" element={<AdminBranchesPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="products" element={<AdminProductsPage />} />
              <Route path="products/new" element={<AdminProductForm key="new-product" />} />
              <Route path="products/:id/edit" element={<AdminProductForm key="edit-product" />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ShoppingAssistant />
      </CartProvider>
    </BranchProvider>
  );
}
