import { api } from "../lib/api";

export async function validateCheckout(body, signal) {
  const response = await api("/checkout/validate", { method: "POST", body, signal });
  if (response?.data?.validationStatus !== "VALIDATED" || !Array.isArray(response.data.items)) {
    throw new Error("Hasil validasi tidak dapat dibaca. Silakan coba lagi.");
  }
  return response.data;
}
