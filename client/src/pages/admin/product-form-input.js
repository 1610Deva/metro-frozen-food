const intFields = ["weightGram", "lowStockThreshold", "servingsPerPack", "cartonQty"];
const textFields = ["description", "brand", "recipeType", "pricePostedAt"];

export function buildProductInput(form, item) {
  const input = Object.fromEntries([...form].map(([key, value]) => [key, value.trim()]));
  for (const key of textFields) input[key] = input[key] || null;
  for (const key of intFields) input[key] = input[key] === "" ? null : Number(input[key]);
  input.isActive = input.isActive === "true";
  input.isLauk = input.isLauk === "" ? null : input.isLauk === "true";
  input.aliases = input.aliases.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);

  const body = item ? Object.fromEntries(Object.entries(input).filter(([key, value]) => {
    if (key === "aliases") return form.get(key) !== item.aliases.join("\n");
    if (String(item[key] ?? "") === form.get(key)) return false;
    return JSON.stringify(value) !== JSON.stringify(item[key]);
  })) : input;
  const errors = {};
  if (!input.name) errors.name = "Nama produk wajib diisi.";
  if (!input.sku) errors.sku = "SKU wajib diisi.";
  if (!input.categoryId) errors.categoryId = "Pilih kategori produk.";
  if (body.aliases && (body.aliases.length > 50 || body.aliases.some((alias) => alias.length > 150))) {
    errors.aliases = "Gunakan hingga 50 alias, maksimal 150 karakter per alias.";
  }
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === "string" && value.includes("\0")) errors[key] = "Karakter ini tidak valid.";
  }
  return { body, errors };
}
