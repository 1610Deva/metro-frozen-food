import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CartContext } from "./CartContext";
import { BranchCommitContext } from "./BranchContext";
import { useAuth } from "./useAuth";
import { useBranch } from "./useBranch";
import { emptyCart, inventoryAt, isQuantity, isUuid, readCart, readCartProduct, saveCart, stockIssue } from "../utils/cart-data";
import { reconcileOrderCart, sameOrderCart } from "../utils/order-attempt";
import { priceMinorUnits } from "../utils/currency";
import { cartOwnerFor } from "../lib/roles";

const success = { ok: true };
const failure = (message, issues = []) => ({ ok: false, message, issues });
const interrupted = failure("Perubahan dibatalkan. Silakan coba lagi.");
const loginRequired = failure("Masuk dengan akun pelanggan untuk mengelola keranjang.");
const rejectCartEdit = () => Promise.resolve(loginRequired);
const readOnlyCart = {
  canManageCart: false,
  cartItems: [],
  cartCount: "0",
  branchId: null,
  cartBranch: null,
  branchCompatibility: "empty",
  validationStatus: "empty",
  pending: null,
  isRefreshing: false,
  estimatedSubtotal: null,
  retryCart: () => {},
  addItem: rejectCartEdit,
  updateQuantity: rejectCartEdit,
  removeItem: rejectCartEdit,
  clearCart: rejectCartEdit,
  lockOrderCart: () => null,
  reconcileOrder: () => loginRequired,
};

export function CartProvider({ children }) {
  const { user, loading, sessionKey, isCurrentSession } = useAuth();
  const confirmBranch = useContext(BranchCommitContext);
  const ownerId = loading ? null : cartOwnerFor(user);
  if (!ownerId) {
    function switchBranch(branchId, { signal } = {}) {
      if (signal?.aborted || !isCurrentSession(sessionKey)) return Promise.resolve(interrupted);
      return Promise.resolve(
        confirmBranch(branchId) ? success : failure("Cabang belum dapat diverifikasi."),
      );
    }
    return (
      <CartContext.Provider value={{ ...readOnlyCart, switchBranch }}>
        {children}
      </CartContext.Provider>
    );
  }
  return (
    <CartSession key={sessionKey} ownerId={ownerId} sessionKey={sessionKey}>
      {children}
    </CartSession>
  );
}

function CartSession({ ownerId, sessionKey, children }) {
  const { isCurrentSession, verifySession } = useAuth();
  const { branches, branchStatus, selectedBranch } = useBranch();
  const confirmBranch = useContext(BranchCommitContext);
  const [cart, setCart] = useState(() => readCart(ownerId));
  const [records, setRecords] = useState(new Map());
  const [pending, setPending] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [isRefreshing, setRefreshing] = useState(cart.items.length > 0);
  const cartRef = useRef(cart);
  const recordsRef = useRef(records);
  const operation = useRef(null);
  const orderLock = useRef(null);
  const hasUnsavedCart = useRef(false);
  const branchRef = useRef({ branches, selectedBranch, confirmBranch });

  useLayoutEffect(() => {
    branchRef.current = { branches, selectedBranch, confirmBranch };
  }, [branches, selectedBranch, confirmBranch]);

  useEffect(() => {
    if (!ownerId || !isCurrentSession(sessionKey)) return undefined;
    const controller = new AbortController();
    const initialRecords = recordsRef.current;
    const items = cartRef.current.items;

    async function hydrate() {
      const results = await Promise.all(items.map(async ({ productId }) => [
        productId, await readCartProduct(productId, controller.signal),
      ]));
      if (controller.signal.aborted || !isCurrentSession(sessionKey)) return;

      const next = new Map(recordsRef.current);
      for (const [id, record] of results) {
        if (next.get(id) === initialRecords.get(id) &&
          cartRef.current.items.some(({ productId }) => id === productId)) {
          next.set(id, record);
        }
      }
      recordsRef.current = next;
      setRecords(next);
      setRefreshing(false);
    }

    hydrate();
    return () => controller.abort();
  }, [isCurrentSession, ownerId, refreshVersion, sessionKey]);

  useLayoutEffect(() => () => operation.current?.abort(), []);

  function ownsCart() {
    return Boolean(ownerId) && isCurrentSession(sessionKey);
  }

  function commit(next) {
    if (!ownsCart()) return;
    cartRef.current = next;
    // The mounted session captures the storage owner for every committed change.
    hasUnsavedCart.current = !saveCart(ownerId, next);
    setCart(next);
  }

  function mergeRecords(entries) {
    const next = new Map(recordsRef.current);
    for (const [id, record] of entries) next.set(id, record);
    recordsRef.current = next;
    setRecords(next);
  }

  function retryCart() {
    if (!ownsCart() || !cartRef.current.items.length) return;
    setRefreshing(true);
    setRefreshVersion((version) => version + 1);
  }

  async function runMutation(kind, work, externalSignal) {
    if (!ownsCart()) return loginRequired;
    if (orderLock.current) return failure("Tunggu pembuatan pesanan selesai.");
    if (externalSignal?.aborted) return interrupted;
    if (operation.current) return failure("Perubahan keranjang lain sedang diproses.");

    const controller = new AbortController();
    const cancel = () => controller.abort();
    externalSignal?.addEventListener("abort", cancel, { once: true });
    operation.current = controller;
    setPending(kind);
    try {
      return await work(cartRef.current, controller.signal);
    } catch {
      return controller.signal.aborted || !ownsCart()
        ? interrupted
        : failure("Perubahan belum dapat diverifikasi. Coba lagi.");
    } finally {
      externalSignal?.removeEventListener("abort", cancel);
      if (operation.current === controller) {
        operation.current = null;
        if (ownsCart()) setPending(null);
      }
    }
  }

  async function verifyMutation(snapshot, signal) {
    if (!ownsCart() || signal.aborted || snapshot !== cartRef.current) return interrupted;
    try {
      const verified = await verifySession(sessionKey);
      if (!ownsCart() || signal.aborted || snapshot !== cartRef.current) return interrupted;
      return verified ? success : loginRequired;
    } catch {
      return signal.aborted || !ownsCart() ? interrupted : failure("Sesi akun belum dapat diverifikasi. Coba lagi.");
    }
  }

  function issueFor(productId, quantity, record, branchId) {
    const inventory = inventoryAt(record.availability, branchId);
    const reason = stockIssue(record, inventory, quantity);
    const position = cartRef.current.items.findIndex((item) => item.productId === productId);
    const name = record.product?.name ?? recordsRef.current.get(productId)?.product?.name ??
      (position >= 0 ? `Produk ${position + 1}` : "Produk ini");
    return reason ? `${name} · diminta ${quantity} unit · ${reason}.` : "";
  }

  function changeItems(snapshot, productId, quantity, branchId) {
    const items = snapshot.items.filter((item) => item.productId !== productId || quantity > 0)
      .map((item) => item.productId === productId ? { productId, quantity } : item);
    if (quantity > 0 && !items.some((item) => item.productId === productId)) {
      items.push({ productId, quantity });
    }
    commit({ ...snapshot, branchId: items.length ? branchId : null, items });
  }

  function cancelMutation() {
    operation.current?.abort();
    operation.current = null;
    setPending(null);
  }

  function editCart(edit) {
    if (!ownsCart()) return Promise.resolve(loginRequired);
    if (orderLock.current) return Promise.resolve(failure("Tunggu pembuatan pesanan selesai."));
    cancelMutation();
    return runMutation("edit", async (snapshot, signal) => {
      const access = await verifyMutation(snapshot, signal);
      if (!access.ok) return access;
      edit(snapshot);
      return success;
    });
  }

  function removeItem(productId) {
    return editCart((snapshot) => {
      changeItems(snapshot, productId, 0, snapshot.branchId);
      const next = new Map(recordsRef.current);
      next.delete(productId);
      recordsRef.current = next;
      setRecords(next);
    });
  }

  function clearCart() {
    return editCart((snapshot) => {
      commit({ ...snapshot, ...emptyCart() });
      const next = new Map();
      recordsRef.current = next;
      setRecords(next);
    });
  }

  function increase(productId, targetQuantity, signal) {
    if (!isUuid(productId) || !isQuantity(targetQuantity)) {
      return Promise.resolve(failure("Masukkan jumlah berupa bilangan bulat positif."));
    }
    return runMutation("quantity", async (snapshot, requestSignal) => {
      const activeBranchId = branchRef.current.selectedBranch?.id;
      if (!activeBranchId) return failure("Pilih cabang aktif terlebih dahulu.");
      if (snapshot.items.length && snapshot.branchId !== activeBranchId) {
        return failure("Sesuaikan cabang keranjang sebelum menambah produk.");
      }

      const record = await readCartProduct(productId, requestSignal);
      const access = await verifyMutation(snapshot, requestSignal);
      if (!access.ok) return access;
      if (branchRef.current.selectedBranch?.id !== activeBranchId) return interrupted;

      const issue = issueFor(productId, targetQuantity, record, activeBranchId);
      if (snapshot.items.some((item) => item.productId === productId) || !issue) {
        mergeRecords([[productId, record]]);
      }
      if (issue) return failure(issue);
      changeItems(snapshot, productId, targetQuantity, activeBranchId);
      return success;
    }, signal);
  }

  function addItem(productId, quantity, { signal } = {}) {
    if (!ownsCart()) return Promise.resolve(loginRequired);
    if (!isQuantity(quantity)) return Promise.resolve(failure("Masukkan jumlah berupa bilangan bulat positif."));
    const current = cartRef.current.items.find((item) => item.productId === productId)?.quantity ?? 0;
    return increase(productId, current + quantity, signal);
  }

  function updateQuantity(productId, quantity) {
    if (!ownsCart()) return Promise.resolve(loginRequired);
    const snapshot = cartRef.current;
    const line = snapshot.items.find((item) => item.productId === productId);
    if (!line || !isQuantity(quantity)) return Promise.resolve(failure("Jumlah produk tidak valid."));
    if (quantity > line.quantity) return increase(productId, quantity);
    if (quantity < line.quantity) {
      return editCart((current) => changeItems(current, productId, quantity, current.branchId));
    }
    return Promise.resolve(success);
  }

  function switchBranch(branchId, { signal } = {}) {
    return runMutation("branch", async (snapshot, requestSignal) => {
      if (!branchRef.current.branches.some((branch) => branch.id === branchId)) {
        return failure("Pilih cabang yang masih aktif.");
      }
      const alreadyMatched = snapshot.branchId === branchId &&
        branchRef.current.selectedBranch?.id === branchId;
      if (!snapshot.items.length || alreadyMatched) {
        return branchRef.current.confirmBranch(branchId) ? success : failure("Cabang belum dapat diverifikasi.");
      }

      const entries = await Promise.all(snapshot.items.map(async ({ productId, quantity }) => {
        const record = await readCartProduct(productId, requestSignal);
        return { productId, record, issue: issueFor(productId, quantity, record, branchId) };
      }));
      const access = await verifyMutation(snapshot, requestSignal);
      if (!access.ok) return access;

      const issues = entries.filter(({ issue }) => issue).map(({ issue }) => issue);
      if (issues.length) return failure("Cabang tujuan belum dapat memenuhi keranjang. Ubah isi keranjang atau pilih cabang lain.", issues);
      if (!branchRef.current.confirmBranch(branchId)) return failure("Cabang tujuan belum dapat diverifikasi.");

      mergeRecords(entries.map(({ productId, record }) => [productId, record]));
      commit({ ...snapshot, branchId });
      return success;
    }, signal);
  }

  function lockOrderCart(submitted) {
    if (!ownsCart() || operation.current || orderLock.current ||
      submitted.branchId !== branchRef.current.selectedBranch?.id ||
      !sameOrderCart(cartRef.current, submitted) ||
      !sameOrderCart(readCart(ownerId, { requireStorage: true }), submitted)) return null;
    const token = {};
    orderLock.current = token;
    return () => {
      if (orderLock.current === token) orderLock.current = null;
    };
  }

  function reconcileOrder(attempt) {
    if (!ownsCart()) return loginRequired;
    if (operation.current || orderLock.current) {
      return failure("Pesanan sudah dibuat. Periksa status lagi setelah perubahan keranjang selesai.");
    }
    if (hasUnsavedCart.current) {
      return failure("Perubahan keranjang di tab ini belum tersimpan. Simpan kembali perubahan atau periksa keranjang sebelum mencoba lagi.");
    }
    try {
      const stored = readCart(ownerId, { requireStorage: true });
      const { cart: next, alreadyReconciled } = reconcileOrderCart(stored, attempt);
      if (!alreadyReconciled && !saveCart(ownerId, next)) throw new Error("Penyimpanan keranjang gagal.");
      cartRef.current = next;
      setCart(next);
      retryCart();
      if (!alreadyReconciled && !sameOrderCart(stored, attempt) && next.items.length) {
        return { ok: true, message: "Periksa kembali barang yang tersisa setelah perubahan keranjang." };
      }
      return success;
    } catch {
      return failure("Pesanan sudah dibuat. Keranjang belum disesuaikan. Periksa status lagi setelah penyimpanan browser tersedia.");
    }
  }

  const cartBranch = branches.find(({ id }) => id === cart.branchId) ?? null;
  let branchCompatibility = "empty";
  if (cart.items.length) {
    if (!cartBranch) {
      branchCompatibility = branchStatus === "success" || branchStatus === "empty" || !cart.branchId
        ? "unavailable"
        : "unverified";
    } else {
      branchCompatibility = selectedBranch?.id === cart.branchId ? "matched" : "mismatch";
    }
  }

  const cartItems = cart.items.map((line) => {
    const record = records.get(line.productId);
    const inventory = inventoryAt(record?.availability, cart.branchId);
    const unitCents = record?.status !== "inactive" ? priceMinorUnits(record?.product?.price) : null;
    const lineCents = unitCents === null ? null : unitCents * line.quantity;
    return {
      ...line,
      product: record?.product ?? null,
      unitPrice: unitCents === null ? null : unitCents / 100,
      lineCents: Number.isSafeInteger(lineCents) ? lineCents : null,
      inventory,
      issue: stockIssue(record, inventory, line.quantity),
    };
  });
  const subtotalCents = cartItems.every(({ lineCents }) => lineCents !== null)
    ? cartItems.reduce((sum, { lineCents }) => sum + lineCents, 0)
    : null;
  const cartCount = cartItems.reduce((sum, { quantity }) => sum + BigInt(quantity), 0n).toString();
  const validationStatus = !cartItems.length ? "empty" : isRefreshing ? "loading"
    : branchCompatibility !== "matched" || cartItems.some(({ issue }) => issue) ? "attention" : "ready";

  return (
    <CartContext.Provider value={{
      cartItems, cartCount, branchId: cart.branchId, cartBranch, branchCompatibility,
      validationStatus, pending, isRefreshing, retryCart, canManageCart: true,
      estimatedSubtotal: Number.isSafeInteger(subtotalCents) ? subtotalCents / 100 : null,
      addItem, updateQuantity, removeItem, clearCart, switchBranch, lockOrderCart, reconcileOrder,
    }}>
      {children}
    </CartContext.Provider>
  );
}
