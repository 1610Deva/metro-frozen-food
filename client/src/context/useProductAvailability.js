import { useEffect, useState } from "react";
import { loadAvailability } from "../utils/cart-data";

export function useProductAvailability(productId) {
  const [requestVersion, setRequestVersion] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!productId) return undefined;
    const controller = new AbortController();

    async function load() {
      try {
        const availability = await loadAvailability(productId, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ productId, requestVersion, availability, status: "success", error: "" });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ productId, requestVersion, availability: [], status: "error", error: error.message });
        }
      }
    }

    load();
    return () => controller.abort();
  }, [productId, requestVersion]);

  const current = result?.productId === productId && result?.requestVersion === requestVersion
    ? result
    : { availability: [], status: "loading", error: "" };
  return { ...current, retry: () => setRequestVersion((version) => version + 1) };
}
