import { api } from "../lib/api";
import { getMockSales } from "../data/mockSales";

// Set VITE_SALES_SOURCE=api setelah endpoint admin tersedia.
export const isMockSales = import.meta.env.VITE_SALES_SOURCE !== "api";

export async function getSales({ signal } = {}) {
  const response = isMockSales ? getMockSales() : await api("/admin/sales", { signal });
  if (!Array.isArray(response?.data)) throw new Error("Format data penjualan tidak valid.");

  return response.data.map(row => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.period) ||
        !row.productKey || !row.productName || !row.category ||
        !Number.isInteger(row.quantity) || row.quantity < 1 ||
        !Number.isFinite(row.revenue) || row.revenue < 0) {
      throw new Error("Data penjualan tidak lengkap atau tidak valid.");
    }
    return { ...row, productType: row.productType || "Belum ditentukan" };
  });
}
