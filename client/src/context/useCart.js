import { useContext } from "react";
import { CartContext } from "./CartContext";

/**
 * Cart state exposes cartItems, cartCount (a decimal string), branchId,
 * cartBranch, branchCompatibility, validationStatus and estimatedSubtotal.
 * canManageCart indicates a confirmed customer context. isRefreshing and
 * pending describe validation in progress. retryCart()
 * refreshes API data for the cart page.
 * addItem(id, quantity, { signal }?), updateQuantity(id, quantity), and
 * switchBranch(id, { signal }?) resolve to { ok, message?, issues? }.
 * removeItem(id) and clearCart() cancel pending mutations and also resolve
 * to { ok, message?, issues? } after checking the customer session.
 */
export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart harus digunakan di dalam CartProvider");
  return context;
}
