import { api } from "../lib/api";

function readOrder(response) {
  const order = response?.data?.order;
  if (!order?.id || !order.orderCode || !order.branch?.id ||
    !Array.isArray(order.items) || typeof order.totalAmount !== "string") {
    throw new Error("Server belum mengonfirmasi hasil pesanan.");
  }
  return order;
}

export async function postOrder(body, account, signal) {
  const response = await api("/orders", {
    method: "POST", body, signal, headers: { "X-Checkout-Account": account },
  });
  return readOrder(response);
}

export async function getOrderById(orderId, account, signal) {
  const response = await api("/orders/" + encodeURIComponent(orderId), {
    signal, headers: { "X-Checkout-Account": account },
  });
  const order = readOrder(response);
  if (order.id !== orderId.toLowerCase()) throw new Error("Detail pesanan tidak sesuai.");
  return order;
}

export async function recoverOrder(checkoutKey, account, signal) {
  const response = await api("/orders/by-checkout-key/" + encodeURIComponent(checkoutKey), {
    signal, headers: { "X-Checkout-Account": account },
  });
  return readOrder(response);
}

export async function getOrders(params, account, signal) {
  const { data } = await api("/orders", { params, signal, headers: { "X-Checkout-Account": account } });
  return data;
}

export async function getOrderHistory(id, account, signal) {
  const { data } = await api("/orders/" + encodeURIComponent(id) + "/history", {
    signal, headers: { "X-Checkout-Account": account },
  });
  return data.history;
}
