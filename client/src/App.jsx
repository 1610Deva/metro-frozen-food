import { useEffect } from "react";
import { useLocation, useParams, Navigate, Route, Routes } from "react-router";
import { CartProvider } from "./context/CartProvider";
import HomePage from "./pages/HomePage";
import CatalogPlaceholder from "./pages/CatalogPlaceholder";
import ProductDetailPage from "./pages/ProductDetailPage";
import "./App.css";

function ScrollToHash() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 50);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [location.pathname, location.hash]);
  return null;
}

function ProductDetailRoute() {
  const { productId } = useParams();
  return <ProductDetailPage key={productId} />;
}

export default function App() {
  return (
    <CartProvider>
      <ScrollToHash />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalog" element={<CatalogPlaceholder />} />
        <Route path="/products/:productId" element={<ProductDetailRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </CartProvider>
  );
}
