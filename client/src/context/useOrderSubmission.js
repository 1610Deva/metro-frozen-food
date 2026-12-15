import { useLayoutEffect, useRef, useState } from "react";
import { postOrder, recoverOrder } from "../services/order.service";
import {
  acceptedOrderQuote, classifyOrderFailure, clearOrderAttempt, orderDetailsKey, orderQuoteDigest,
  readOrderAttempt, sameOrderCart, saveOrderAttempt,
} from "../utils/order-attempt";
import { isCurrentCheckoutRequest } from "../utils/checkout-quote-state";
import { useAuth } from "./useAuth";

const recoveryStorageError = "Data pemulihan pesanan tidak dapat diakses. Periksa penyimpanan browser atau hubungi pengelola jika data rusak.";
const recoveryBrowserError = "Gunakan browser terbaru melalui HTTPS atau localhost untuk membuat atau memulihkan pesanan.";
const readRecovery = (ownerId) => {
  try {
    return { attempt: readOrderAttempt(ownerId) };
  } catch {
    return { attempt: null, storageError: recoveryStorageError };
  }
};

export function useOrderSubmission(cart, onSuccess, onConflict) {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const ownerId = user?.id;
  const [recovery, setRecovery] = useState(() => readRecovery(ownerId));
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const operation = useRef(null);
  const originalDetails = useRef(null);
  const latest = useRef({ cart, onSuccess, onConflict });

  useLayoutEffect(() => {
    latest.current = { cart, onSuccess, onConflict };
  });
  useLayoutEffect(() => () => {
    operation.current?.controller.abort();
    operation.current = null;
    originalDetails.current = null;
  }, [sessionKey]);

  async function run(work) {
    if (operation.current || user?.role !== "CUSTOMER" || !isCurrentSession(sessionKey)) return;
    if (!navigator.locks?.request || !globalThis.crypto?.subtle || !globalThis.crypto?.randomUUID) {
      setFeedback({ message: recoveryBrowserError });
      return;
    }
    const controller = new AbortController();
    const active = { controller, sessionKey };
    operation.current = active;
    const current = () => isCurrentCheckoutRequest(operation.current, active, isCurrentSession);
    setFeedback(null);
    setBusy(true);
    try {
      const guarded = () => current() && work(controller.signal, current);
      // Keep key selection, submission, recovery, and cart reconciliation serialized across tabs.
      await navigator.locks.request("metro-food-order:" + ownerId, { signal: controller.signal }, guarded);
    } catch {
      if (current()) setFeedback({ message: recoveryStorageError });
    } finally {
      if (operation.current === active) {
        operation.current = null;
        if (isCurrentSession(sessionKey)) setBusy(false);
      }
    }
  }

  function confirm(order, attempt) {
    const verifiedCart = { branchId: order.branch.id, items: order.items };
    const reconciled = sameOrderCart(attempt, verifiedCart)
      ? latest.current.cart.reconcileOrder(attempt)
      : { ok: false, message: "Data pemulihan berbeda dari pesanan server. Periksa keranjang sebelum mengubah isinya." };
    let message = reconciled.message ?? "";
    let confirmationReady = false;
    if (reconciled.ok) {
      try {
        clearOrderAttempt(ownerId, attempt.checkoutKey);
        const pendingAttempt = readOrderAttempt(ownerId);
        confirmationReady = pendingAttempt === null;
        setRecovery({ attempt: pendingAttempt });
      } catch {
        message = recoveryStorageError;
      }
    }
    originalDetails.current = null;
    latest.current.onSuccess();
    setFeedback({ order, message, confirmationReady });
  }

  function handleAuth(error) {
    if (error.status === 401 || error.status === 403) void verifySession(sessionKey).catch(() => {});
  }

  function recover() {
    return run(async (signal, current) => {
      const state = readRecovery(ownerId);
      setRecovery(state);
      const { attempt } = state;
      if (!attempt) return;
      try {
        const order = await recoverOrder(attempt.checkoutKey, ownerId, signal);
        if (current()) confirm(order, attempt);
      } catch (error) {
        if (!current()) return;
        handleAuth(error);
        if (error.status === 404) {
          setRecovery({ attempt, checked: true });
          setFeedback({ message: "Pesanan belum ditemukan dan transaksi mungkin masih berjalan. Periksa lagi, atau ulangi data asli dan kirim dengan kunci yang sama." });
        } else {
          setFeedback({ message: "Status pesanan belum dapat diperiksa. Keranjang tetap tersedia. Coba periksa lagi." });
        }
      }
    });
  }

  function submit(body, snapshot, isStillReviewed) {
    return run(async (signal, current) => {
      if (!isStillReviewed()) return;
      const state = readRecovery(ownerId);
      if (state.storageError) {
        setRecovery(state);
        return;
      }
      const existing = state.attempt;
      const canRetry = recovery.checked && existing?.checkoutKey === recovery.attempt?.checkoutKey;
      if (existing && (!canRetry || !sameOrderCart(existing, body))) {
        setRecovery(state);
        setFeedback({ message: "Periksa status pesanan sebelumnya. Untuk mencoba lagi, gunakan cabang dan isi keranjang yang sama." });
        return;
      }

      const acceptedQuote = acceptedOrderQuote(snapshot);
      const quoteDigest = await orderQuoteDigest(acceptedQuote);
      if (!current() || !isStillReviewed()) return;
      const details = orderDetailsKey(body);
      if (existing && (existing.quoteDigest !== quoteDigest || (originalDetails.current?.checkoutKey === existing.checkoutKey &&
        originalDetails.current.details !== details))) {
        setFeedback({ message: "Gunakan detail dan kuotasi asli untuk kunci ini. Jika tidak dapat dipulihkan, hubungi pengelola dan periksa status pesanan lagi." });
        return;
      }
      const releaseCart = latest.current.cart.lockOrderCart(body);
      if (!releaseCart) {
        setFeedback({ message: "Keranjang atau cabang berubah. Periksa kembali sebelum membuat pesanan." });
        return;
      }

      try {
        const attempt = existing ?? {
          version: 1, checkoutKey: crypto.randomUUID(), branchId: body.branchId, items: body.items, quoteDigest,
        };
        saveOrderAttempt(ownerId, attempt);
        originalDetails.current = { checkoutKey: attempt.checkoutKey, details };
        setRecovery({ attempt });
        let order;
        try {
          order = await postOrder({
            ...body, checkoutKey: attempt.checkoutKey, acceptedQuote,
          }, ownerId, signal);
        } catch (error) {
          if (!current()) return;
          handleAuth(error);
          const outcome = classifyOrderFailure(error, Boolean(existing));
          if (outcome === "definitive-rejection") {
            originalDetails.current = null;
            clearOrderAttempt(ownerId, attempt.checkoutKey);
            setRecovery({ attempt: null });
          }
          const code = error.errors?.code;
          if (error.status === 409 || error.errors?.shippingPolicy) latest.current.onConflict();
          let message = error.message || "Pesanan belum dapat dibuat.";
          if (outcome === "uncertain") {
            message = error.status === 409
              ? message + " Periksa kembali status kunci pesanan sebelum melanjutkan."
              : "Hasil pengiriman pesanan belum dapat dipastikan. Periksa status sebelum mencoba lagi.";
          }
          if (outcome === "intent-conflict") {
            message = "Kunci ini terkait dengan detail pesanan lain. Periksa status pesanan asli atau hubungi pengelola.";
          }
          if (code === "SHIPPING_POLICY_UNAVAILABLE") {
            message = "Tarif pengiriman tidak tersedia. Setelah status pesanan diperiksa, hitung ulang kuotasi.";
          }
          setFeedback({ message, issues: error.errors?.issues });
          return;
        }
        if (!current()) return;
        releaseCart();
        confirm(order, attempt);
      } finally {
        releaseCart();
      }
    });
  }

  return { ...recovery, feedback, busy, recover, submit };
}
