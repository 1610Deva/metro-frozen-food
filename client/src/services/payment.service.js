import { api } from "../lib/api";

const resource = id => "/orders/" + encodeURIComponent(id) + "/payment";

export async function getPaymentProof(id, account, signal) {
  const blob = await api(resource(id) + "/proof", {
    signal, responseType: "blob",
    headers: { "X-Checkout-Account": account, Accept: "image/jpeg" },
  });
  if (blob.type !== "image/jpeg") throw new Error("Format bukti pembayaran tidak valid.");
  return blob;
}
export async function getPayment(id, account, signal) {
  const result = await api(resource(id), { signal, headers: { "X-Checkout-Account": account } });
  return result.data;
}

export async function savePayment(id, account, method, file, signal, onUploadProgress) {
  const bank = method === "BANK_TRANSFER";
  const result = await api(resource(id), { method: "POST", signal, timeout: 60000,
    headers: { "X-Checkout-Account": account, "Content-Type": bank ? file.type : "application/json" },
    body: bank ? file : { method }, onUploadProgress });
  if (!result?.data?.payment?.status) throw new Error("Periksa kembali status pembayaran.");
  return result.data.payment;
}
