import { api } from "../lib/api";

const binding = account => ({ "X-Checkout-Account": account });

export async function askAssistant(body, account, signal) {
  const response = await api("/ai/chat", {
    method: "POST",
    body, headers: binding(account),
    signal,
    timeout: 36000,
  });
  return response.data;
}

export async function readAssistant(path, params, account, signal) {
  const response = await api("/ai/chat/" + path, { params, headers: binding(account), signal });
  return response.data;
}
