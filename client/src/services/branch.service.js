import { api } from "../lib/api";

export async function getRecommendationAreas(signal) {
  const response = await api("/ai/areas", { signal });
  return response.data;
}

export async function recommendBranch(body, signal) {
  const response = await api("/ai/branches/recommend", { method: "POST", body, signal });
  return response.data;
}

export async function getBranches({ signal } = {}) {
  const response = await api("/branches", {
    signal,
  });

  return response.data;
}

export async function getBranchById(id, { signal } = {}) {
  const response = await api(`/branches/${encodeURIComponent(id)}`, { signal });

  return response.data;
}

export async function getBranchInventory(
  id,
  { page = 1, limit = 12, signal } = {},
) {
  const response = await api(`/branches/${encodeURIComponent(id)}/products`, {
    params: {
      page,
      limit,
    },
    signal,
  });

  return {
    data: response.data,
    meta: response.meta,
  };
}
