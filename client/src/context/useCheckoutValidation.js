import { useLayoutEffect, useRef, useState } from "react";
import { quoteCheckout } from "../services/checkout.service";
import { isCurrentCheckoutRequest } from "../utils/checkout-quote-state";
import { useAuth } from "./useAuth";

export function useCheckoutValidation(draftKey) {
  const { sessionKey, isCurrentSession, verifySession } = useAuth();
  const [result, setResult] = useState({ key: draftKey, status: "idle" });
  const request = useRef(null);

  const validation = result.key === draftKey ? result : { key: draftKey, status: "idle" };
  if (validation !== result) setResult(validation);

  useLayoutEffect(() => () => {
    request.current?.controller.abort();
    request.current = null;
  }, [draftKey]);

  function cancelValidation() {
    request.current?.controller.abort();
    request.current = null;
  }

  async function checkOrder(body, fields) {
    if (request.current || !isCurrentSession(sessionKey)) return;
    if (Object.keys(fields).length) {
      setResult({ key: draftKey, status: "error", fields, message: "Periksa kolom yang ditandai." });
      return;
    }

    const active = { controller: new AbortController(), sessionKey };
    const previousReviewed = validation.acknowledged ? validation.snapshot : validation.previousReviewed;
    request.current = active;
    const isCurrent = () => isCurrentCheckoutRequest(request.current, active, isCurrentSession);
    setResult({ key: draftKey, status: "pending", previousReviewed });
    try {
      const snapshot = await quoteCheckout(body, active.controller.signal);
      if (isCurrent()) {
        setResult({ key: draftKey, status: "success", snapshot, previousReviewed, acknowledged: false });
      }
    } catch (error) {
      if (!isCurrent()) return;
      if (error.status === 401 || error.status === 403) {
        // Let the existing auth lifecycle decide whether to clear or replace the session.
        void verifySession(sessionKey).catch(() => {});
      }
      setResult({
        key: draftKey,
        status: "error",
        message: quoteErrorMessage(error),
        fields: error.errors?.fields,
        issues: error.errors?.issues,
        previousReviewed,
      });
    } finally {
      if (request.current === active) request.current = null;
    }
  }

  function acknowledge(acknowledged) {
    setResult((current) => current.key === draftKey && current.status === "success"
      ? { ...current, acknowledged }
      : current);
  }

  return { validation, checkOrder, cancelValidation, acknowledge };
}

function quoteErrorMessage(error) {
  if (error.status !== 503) return error.message || "Pesanan belum dapat diperiksa.";
  if (error.errors?.shippingPolicy) {
    return "Tarif pengiriman belum tersedia. Pilih Ambil di Toko atau periksa lagi setelah tarif tersedia.";
  }
  return "Layanan sedang tidak tersedia. Data yang Anda isi masih ada. Coba lagi beberapa saat.";
}
