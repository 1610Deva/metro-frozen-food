import { api } from "../lib/api";

export async function getCheckoutDistricts(signal) {
  const response = await api("/checkout/districts", { signal });
  if (!Array.isArray(response?.data?.districts) ||
    response.data.districts.some((district) => typeof district !== "string")) {
    throw new Error("Daftar kecamatan tidak dapat dibaca. Silakan coba lagi.");
  }
  return response.data.districts;
}

export async function quoteCheckout(body, signal) {
  const response = await api("/checkout/quote", { method: "POST", body, signal });
  const data = response?.data;
  if (data?.validationStatus !== "VALIDATED" || !Array.isArray(data.items) ||
    data.quote?.currency !== "IDR" || !Array.isArray(data.quote.conditions) ||
    typeof data.shippingFee !== "string" || typeof data.total !== "string") {
    throw new Error("Kuotasi tidak dapat dibaca. Silakan coba lagi.");
  }
  return data;
}
