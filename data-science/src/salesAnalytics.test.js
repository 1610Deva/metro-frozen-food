import test from "node:test";
import assert from "node:assert/strict";
import {
  validateSalesData, normalizeSalesData, filterSalesData, calculateSalesMetrics,
  getMonthlySales, getProductPerformance, getCategoryPerformance,
} from "./salesAnalytics.js";

const master = [
  { KunciBarang: "nugget a", Barang: "Nugget A", Kategori: "Nugget", "Jenis Produk": "Ayam" },
  { KunciBarang: "sosis b", Barang: "Sosis B", Kategori: "Sosis", "Jenis Produk": "Sapi" },
];

function sale(month, name, quantity, price, discount = 0) {
  return {
    "Tab sumber": month, Barang: name, Kuantitas: quantity,
    "Harga (Rp)": price, "Diskon (Rp)": discount, "Total (Rp)": quantity * price - discount,
  };
}

const source = [
  sale("Desember2025", " NUGGET  A ", 2, 10000),
  sale("Jan 2026", "Sosis B", 5, 6000),
  sale("Februari 2026", "Nugget A", 1, 15000, 2000),
];
const { rows } = normalizeSalesData(source, master);
const all = filterSalesData(rows);

test("nama dan kategori mengikuti master, duplikat ditandai tanpa dihapus", () => {
  const result = normalizeSalesData([source[0], source[0]], master);
  assert.deepEqual(result.duplicateRows, [6]);
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows[0], {
    period: "2025-12", productKey: "nugget a", productName: "Nugget A",
    category: "Nugget", productType: "Ayam", quantity: 2, revenue: 20000,
  });
});

test("menolak angka, total, bulan, dan referensi produk yang salah", () => {
  for (const Kuantitas of [0, -1, 1.5, "2", undefined]) {
    assert.throws(() => validateSalesData([{ ...source[0], Kuantitas }]), /kuantitas/);
  }
  assert.throws(() => validateSalesData([{ ...source[0], "Total (Rp)": 1 }]), /total tidak sesuai/);
  assert.throws(() => normalizeSalesData([sale("X2026", "Nugget A", 1, 1)], master), /bulan/);
  assert.throws(() => normalizeSalesData(source, [master[0]]), /tidak ada/);
  assert.throws(() => normalizeSalesData(source, [...master, master[0]]), /duplikat/);
});

test("KPI memakai omzet setelah diskon dan menghitung produk unik", () => {
  assert.deepEqual(calculateSalesMetrics(all), {
    revenue: 63000, quantity: 8, uniqueProducts: 2, averageMonthlyRevenue: 21000,
  });
});

test("filter periode inklusif dan pilihan kategori, jenis, serta produk bisa digabung", () => {
  const range = { from: "2026-01", to: "2026-02", categories: ["Nugget", "Sosis"] };
  assert.deepEqual(filterSalesData(rows, range).rows, rows.slice(1));
  assert.deepEqual(filterSalesData(rows, { ...range, productTypes: ["Sapi"] }).rows, [rows[1]]);
  assert.deepEqual(filterSalesData(rows, { ...range, productKeys: ["nugget a"] }).rows, [rows[2]]);
  assert.deepEqual(filterSalesData(rows, { categories: ["Nugget"], productTypes: ["Sapi"] }).rows, []);
  assert.throws(() => filterSalesData(rows, { from: "2026-03", to: "2026-02" }), /Rentang/);
});

test("tren lintas tahun membedakan penjualan nol dan bulan tanpa data", () => {
  assert.equal(getMonthlySales(all)[1].growthPercent, 50);
  const filtered = filterSalesData(rows, { categories: ["Nugget"], to: "2026-03" });
  const monthly = getMonthlySales(filtered);
  assert.deepEqual(monthly.map(m => m.period), ["2025-12", "2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(monthly.map(m => m.revenue), [20000, 0, 13000, null]);
  assert.deepEqual(monthly.map(m => m.growthPercent), [null, -100, null, null]);
  assert.equal(calculateSalesMetrics(filtered).averageMonthlyRevenue, 11000);
});

test("tabel diurutkan menurut omzet, produk terlaris menurut unit, harga rata-rata tertimbang", () => {
  const { products, topProducts } = getProductPerformance(all);
  assert.equal(products[0].productName, "Nugget A");
  assert.equal(products[0].averagePrice, 11000);
  assert.equal(topProducts[0].productName, "Sosis B");
  assert.equal(topProducts[0].quantity, 5);
});

test("grafik membatasi 10 peringkat dan menggabungkan omzet di luar lima kategori teratas", () => {
  const data = { rows: Array.from({ length: 11 }, (_, i) => ({
    productKey: String(i), productName: "Produk " + i, category: "Kategori " + i,
    revenue: (11 - i) * 1000, quantity: i + 1,
  })) };
  const { topByVolume, revenueShares } = getCategoryPerformance(data);
  assert.equal(getProductPerformance(data).topProducts.length, 10);
  assert.equal(topByVolume.length, 10);
  assert.equal(topByVolume[0].quantity, 11);
  assert.equal(revenueShares.length, 6);
  assert.equal(revenueShares.at(-1).category, "Lainnya");
  assert.equal(revenueShares.at(-1).revenue, 21000);
  assert.ok(Math.abs(revenueShares.reduce((sum, c) => sum + c.sharePercent, 0) - 100) < 1e-9);
});

test("data kosong dan omzet nol tidak menghasilkan pembagian dengan nol", () => {
  const empty = filterSalesData([]);
  assert.equal(calculateSalesMetrics(empty).averageMonthlyRevenue, null);
  assert.deepEqual(getMonthlySales(empty), []);
  assert.deepEqual(getProductPerformance(empty).products, []);
  assert.deepEqual(getCategoryPerformance(empty).revenueShares, []);
  const zero = getCategoryPerformance({ rows: [{ ...rows[0], revenue: 0 }] });
  assert.equal(zero.revenueShares[0].sharePercent, null);
});
