// Data stok dan cabang simulasi UI. Belum tersambung ke inventori/API.
export const branches = [
  { id: "gubeng", name: "Gubeng", stocks: { "nugget-ayam": 15, "sosis-ayam": 20, "bakso-sapi": 12, "seafood-mix": 8, "kentang-goreng": 16 } },
  { id: "kenjeran", name: "Kenjeran", stocks: { "nugget-ayam": 3, "sosis-ayam": 9, "bakso-sapi": 2, "seafood-mix": 0, "kentang-goreng": 5 } },
  { id: "sukolilo", name: "Sukolilo", stocks: { "nugget-ayam": 0, "sosis-ayam": 0, "bakso-sapi": 0, "seafood-mix": 0, "kentang-goreng": 0 } },
  { id: "rungkut", name: "Rungkut", stocks: { "nugget-ayam": 11, "sosis-ayam": 12, "bakso-sapi": 5, "seafood-mix": 6, "kentang-goreng": 8 } },
  { id: "wonokromo", name: "Wonokromo", stocks: { "nugget-ayam": 8, "sosis-ayam": 4, "bakso-sapi": 13, "seafood-mix": 4, "kentang-goreng": 7 } },
];

export function getBranchStock(productId, branchId) {
  return branches.find((branch) => branch.id === branchId)?.stocks[productId] ?? 0;
}

export function getStockStatus(stock) {
  if (stock === 0) return { key: "out", label: "Stok habis" };
  if (stock <= 5) return { key: "low", label: "Stok terbatas" };
  return { key: "available", label: "Stok tersedia" };
}
