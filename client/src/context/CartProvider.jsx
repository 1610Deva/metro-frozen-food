import { useEffect, useMemo, useState } from "react";
import { CartContext } from "./CartContext";
import { products } from "../data/products";
import { branches, getBranchStock } from "../data/branches";

const STORAGE_KEY = "metro-food-demo-cart";
const BRANCH_KEY = "metro-food-demo-branch";

function readBranch() {
  try {
    const stored = localStorage.getItem(BRANCH_KEY);
    return branches.some((branch) => branch.id === stored) ? stored : "gubeng";
  } catch {
    return "gubeng";
  }
}

function readCart(branchId) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(
      Object.entries(saved)
        .filter(([id, quantity]) => products.some((product) => product.id === id) && Number.isInteger(quantity) && quantity > 0)
        .map(([id, quantity]) => [id, Math.min(quantity, getBranchStock(id, branchId))])
        .filter(([, quantity]) => quantity > 0),
    );
  } catch {
    return {};
  }
}

export function CartProvider({ children }) {
  const [branchId, setBranchId] = useState(readBranch);
  const [items, setItems] = useState(() => readCart(readBranch()));
  const [isCartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      localStorage.setItem(BRANCH_KEY, branchId);
    } catch {
      // Browser bisa menolak penyimpanan lokal; fitur tetap berjalan di memori.
    }
  }, [items, branchId]);

  const selectBranch = (nextBranchId) => {
    if (!branches.some((branch) => branch.id === nextBranchId) || nextBranchId === branchId) return;
    // Keranjang demo selalu mengikuti satu cabang. Kurangi jumlah yang melebihi stok cabang baru.
    setItems((current) => Object.fromEntries(
      Object.entries(current)
        .map(([id, quantity]) => [id, Math.min(quantity, getBranchStock(id, nextBranchId))])
        .filter(([, quantity]) => quantity > 0),
    ));
    setBranchId(nextBranchId);
  };

  const addItem = (id, quantity = 1) => {
    if (!products.some((entry) => entry.id === id) || !Number.isInteger(quantity) || quantity <= 0) return;
    setItems((current) => {
      const nextQuantity = Math.min((current[id] ?? 0) + quantity, getBranchStock(id, branchId));
      return nextQuantity > 0 ? { ...current, [id]: nextQuantity } : current;
    });
  };

  const updateQuantity = (id, quantity) => {
    if (!products.some((entry) => entry.id === id) || !Number.isFinite(quantity)) return;
    setItems((current) => {
      const next = { ...current };
      if (quantity <= 0) delete next[id];
      else next[id] = Math.min(Math.floor(quantity), getBranchStock(id, branchId));
      if (next[id] === 0) delete next[id];
      return next;
    });
  };

  const clearCart = () => setItems({});
  const cartItems = useMemo(
    () => products.filter((product) => items[product.id]).map((product) => ({ ...product, quantity: items[product.id], stock: getBranchStock(product.id, branchId) })),
    [items, branchId],
  );
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cartItems.reduce((total, item) => total + item.price * item.quantity, 0);

  return (
    <CartContext.Provider value={{ cartItems, cartCount, cartTotal, isCartOpen, setCartOpen, addItem, updateQuantity, clearCart, branchId, selectBranch }}>
      {children}
    </CartContext.Provider>
  );
}
