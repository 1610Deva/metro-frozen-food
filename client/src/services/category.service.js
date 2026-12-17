import { api } from "../lib/api";

export async function getCategories({ signal } = {}) {
  const response = await api("/categories", {
    signal,
  });

  return response.data.filter((category) => !category.isSystem);
}
