import { useLayoutEffect, useRef, useState } from "react";
import { validateCheckout } from "../services/checkout.service";
import { useAuth } from "./useAuth";

export function useCheckoutValidation(draftKey) {
  const { sessionKey, isCurrentSession, verifySession } = useAuth();
  const [result, setResult] = useState({ key: draftKey, status: "idle" });
  const request = useRef(null);

  const validation = result.key === draftKey ? result : { key: draftKey, status: "idle" };
  if (validation !== result) setResult(validation);

  useLayoutEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, [draftKey]);

  function cancelValidation() {
    request.current?.abort();
    request.current = null;
  }

  async function checkOrder(body, fields) {
    if (request.current || !isCurrentSession(sessionKey)) return;
    if (Object.keys(fields).length) {
      setResult({ key: draftKey, status: "error", fields, message: "Periksa kolom yang ditandai." });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    const isCurrent = () => request.current === controller &&
      !controller.signal.aborted && isCurrentSession(sessionKey);
    setResult({ key: draftKey, status: "pending" });
    try {
      const snapshot = await validateCheckout(body, controller.signal);
      if (isCurrent()) setResult({ key: draftKey, status: "success", snapshot, acknowledged: false });
    } catch (error) {
      if (!isCurrent()) return;
      if (error.status === 401 || error.status === 403) {
        // Let the existing auth lifecycle decide whether to clear or replace the session.
        void verifySession(sessionKey).catch(() => {});
      }
      setResult({
        key: draftKey,
        status: "error",
        message: error.status === 503
          ? "Layanan sedang tidak tersedia. Data yang Anda isi masih ada. Coba lagi beberapa saat."
          : error.message || "Pesanan belum dapat diperiksa.",
        fields: error.errors?.fields,
        issues: error.errors?.issues,
      });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function acknowledge(acknowledged) {
    setResult((current) => current.key === draftKey && current.status === "success"
      ? { ...current, acknowledged }
      : current);
  }

  return { validation, checkOrder, cancelValidation, acknowledge };
}
