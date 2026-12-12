import { api } from "../lib/api";

export async function getProducts({
  search,
  categoryId,
  page = 1,
  limit = 12,
  sort = "name_asc",
  signal,
} = {}) {
  const params = {
    page,
    limit,
    sort,
  };

  if (search?.trim()) {
    params.search = search.trim();
  }

  if (categoryId) {
    params.categoryId = categoryId;
  }

  const response = await api("/products", {
    params,
    signal,
  });

  return {
    data: response.data,
    meta: response.meta,
  };
}

export async function getProductById(id, { signal } = {}) {
  const response = await api(`/products/${encodeURIComponent(id)}`, { signal });

  return response.data;
}

export async function getProductAvailability(id, { signal } = {}) {
  const response = await api(
    `/products/${encodeURIComponent(id)}/availability`,
    { signal },
  );

  return response.data;
}
