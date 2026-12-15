import { api } from "../lib/api";

export async function getAdminOverview({ accountId, signal }) {
  const { data } = await api("/admin/overview", {
    signal,
    headers: { "X-Checkout-Account": accountId },
  });
  return data;
}
