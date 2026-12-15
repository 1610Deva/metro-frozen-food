import { api } from "../lib/api";

export async function getAdminOverview({ accountId, signal }) {
  const { data } = await api("/admin/overview", {
    signal,
    headers: { "X-Checkout-Account": accountId },
  });
  return data;
}

export async function requestAdminCatalog(path, { accountId, headers, ...options }) {
  const { data } = await api("/admin/" + path, {
    ...options,
    headers: { ...headers, "X-Checkout-Account": accountId },
  });
  return data;
}
