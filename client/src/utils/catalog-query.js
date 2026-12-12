export const CATALOG_SORT_OPTIONS = [
  { value: "newest", label: "Terbaru" },
  { value: "price_asc", label: "Harga Terendah" },
  { value: "price_desc", label: "Harga Tertinggi" },
  { value: "name_asc", label: "Nama A–Z" },
  { value: "name_desc", label: "Nama Z–A" },
];

const DEFAULT_SORT = "newest";

const VALID_SORTS = new Set(CATALOG_SORT_OPTIONS.map((option) => option.value));

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeFilters({
  search = "",
  categoryId = "",
  sort = DEFAULT_SORT,
} = {}) {
  return {
    search: search.trim().slice(0, 100),
    categoryId: UUID_PATTERN.test(categoryId) ? categoryId.toLowerCase() : "",
    sort: VALID_SORTS.has(sort) ? sort : DEFAULT_SORT,
  };
}

export function readCatalogFilters(params) {
  return normalizeFilters({
    search: params.get("search") ?? "",
    categoryId: params.get("categoryId") ?? "",
    sort: params.get("sort") ?? DEFAULT_SORT,
  });
}

export function buildCatalogParams(filters = {}) {
  const normalized = normalizeFilters(filters);
  const params = new URLSearchParams();

  if (normalized.search) {
    params.set("search", normalized.search);
  }

  if (normalized.categoryId) {
    params.set("categoryId", normalized.categoryId);
  }

  if (normalized.sort !== DEFAULT_SORT) {
    params.set("sort", normalized.sort);
  }

  return params;
}

export function buildCatalogPath(filters = {}) {
  const query = buildCatalogParams(filters).toString();

  return query ? `/catalog?${query}` : "/catalog";
}
