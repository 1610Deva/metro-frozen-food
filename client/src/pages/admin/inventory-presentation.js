export function stockAction(branch, product, stock) {
  if (!branch?.isActive || !product?.isActive || !stock || stock.branchId !== branch.id) return null;
  if (stock.id === null && stock.status === "NOT_CONFIGURED") return "Atur Stok";
  return typeof stock.id === "string" && stock.quantity !== null ? "Kelola Stok" : null;
}

export function scopedStockTotal(stocks) {
  const configured = stocks.filter(({ quantity }) => quantity !== null);
  return configured.length ? configured.reduce((sum, { quantity }) => sum + quantity, 0) : null;
}
