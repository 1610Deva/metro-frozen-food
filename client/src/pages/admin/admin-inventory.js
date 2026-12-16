import { useEffect, useState } from "react";
import { branchLabel } from "../../utils/branch-display";

export const inventoryPath = "/admin/inventory";
export const stockLabels = {
  NOT_CONFIGURED: "Belum Diatur", OUT_OF_STOCK: "Stok Habis",
  LOW_STOCK: "Stok menipis", IN_STOCK: "Stok tersedia",
};
export const movementLabels = {
  RESTOCK: "Tambah Stok", REDUCTION: "Kurangi Stok", ADJUSTMENT: "Sesuaikan Stok Aktual",
  SALE: "Penjualan", CANCELLATION: "Pembatalan",
};

export function labelBranch(branch) {
  return `${branchLabel(branch)}${branch.isActive ? "" : " (Nonaktif)"}`;
}

export function useInventoryFilters(defaults) {
  const [query, setQuery] = useState(defaults);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      const term = search.trim();
      setQuery((previous) => previous.search === term ? previous : { ...previous, search: term, page: 1 });
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);
  return {
    query, search, setSearch,
    update: (values) => setQuery((previous) => ({ ...previous, page: 1, ...values })),
    reset: () => { setSearch(""); setQuery(defaults); },
  };
}
