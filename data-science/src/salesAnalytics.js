const months = [
  "januari", "februari", "maret", "april", "mei", "juni",
  "juli", "agustus", "september", "oktober", "november", "desember",
];

function parsePeriod(label, line) {
  const [, name, year] = String(label).trim().toLowerCase().match(/^([a-z]+)\s*(\d{4})$/) ?? [];
  const month = months.findIndex(m => m === name || m.slice(0, 3) === name);
  if (month < 0) throw new Error(`Baris ${line}: bulan tidak valid.`);
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

// Validasi sebelum agregasi. Duplikat perlu ditinjau, bukan dihapus otomatis.
export function validateSalesData(source) {
  const seen = new Set();
  const duplicateRows = [];
  source.forEach((row, index) => {
    const line = index + 5; // Header Data Sumber berada di baris 4.
    const quantity = row.Kuantitas;
    const price = row["Harga (Rp)"];
    const discount = row["Diskon (Rp)"];
    const revenue = row["Total (Rp)"];
    if (![quantity, price, discount, revenue].every(Number.isSafeInteger) ||
        quantity <= 0 || price <= 0 || discount < 0 || revenue < 0) {
      throw new Error(`Baris ${line}: periksa kuantitas, harga, diskon, dan total rupiah.`);
    }
    if (revenue !== quantity * price - discount) {
      throw new Error(`Baris ${line}: total tidak sesuai harga × kuantitas − diskon.`);
    }
    const key = JSON.stringify(row, Object.keys(row).sort());
    if (seen.has(key)) duplicateRows.push(line);
    seen.add(key);
  });
  return duplicateRows;
}

// Masukan berupa baris Excel dengan nama kolom asli. Master menjadi acuan kategori.
export function normalizeSalesData(source, master) {
  const duplicateRows = validateSalesData(source);
  const products = new Map();
  for (const product of master) {
    const key = product.KunciBarang?.trim();
    if (!key || products.has(key) || !product.Barang?.trim() ||
        !product.Kategori?.trim() || !product["Jenis Produk"]?.trim()) {
      throw new Error("Master Product tidak lengkap atau KunciBarang duplikat.");
    }
    products.set(key, product);
  }

  const rows = source.map((row, index) => {
    const line = index + 5;
    const name = row.Barang?.trim();
    if (!name) throw new Error(`Baris ${line}: nama barang kosong.`);
    const productKey = row.KunciBarang?.trim() || name.replace(/\s+/g, " ").toLowerCase();
    const product = products.get(productKey);
    if (!product) throw new Error(`Baris ${line}: produk tidak ada di Master Product.`);
    return {
      period: parsePeriod(row["Tab sumber"], line),
      productKey,
      productName: product.Barang.trim(),
      category: product.Kategori.trim(),
      productType: product["Jenis Produk"].trim(),
      quantity: row.Kuantitas,
      revenue: row["Total (Rp)"],
    };
  });
  return { rows, duplicateRows };
}

// Simpan cakupan bulan sebelum filter produk agar bulan tanpa penjualan tetap dihitung.
export function filterSalesData(rows, filters = {}) {
  const available = new Set(rows.map(row => row.period));
  const sorted = [...available].sort();
  const { from = sorted[0], to = sorted.at(-1), categories, productTypes, productKeys } = filters;
  if (!rows.length) return { rows: [], periods: [] };
  const valid = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
  if (!valid(from) || !valid(to) || from > to) throw new Error("Rentang bulan tidak valid.");

  const periods = [];
  const date = new Date(from + "-01T00:00:00Z");
  const end = new Date(to + "-01T00:00:00Z");
  while (date <= end) {
    const period = date.toISOString().slice(0, 7);
    periods.push({ period, available: available.has(period) });
    date.setUTCMonth(date.getUTCMonth() + 1);
  }
  const matches = (list, value) => !list?.length || list.includes(value);
  const selected = rows.filter(row =>
    row.period >= from && row.period <= to &&
    matches(categories, row.category) && matches(productTypes, row.productType) &&
    matches(productKeys, row.productKey)
  );
  return { rows: selected, periods };
}

function aggregate(rows, key) {
  const totals = new Map();
  for (const row of rows) {
    const value = row[key];
    if (!totals.has(value)) {
      const group = { [key]: value, quantity: 0, revenue: 0 };
      if (key === "productKey") {
        group.productName = row.productName;
        group.category = row.category;
      }
      totals.set(value, group);
    }
    const total = totals.get(value);
    total.quantity += row.quantity;
    total.revenue += row.revenue;
  }
  return totals;
}

export function calculateSalesMetrics({ rows, periods }) {
  const revenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const monthCount = periods.filter(p => p.available).length;
  return {
    revenue,
    quantity: rows.reduce((sum, row) => sum + row.quantity, 0),
    uniqueProducts: new Set(rows.map(row => row.productKey)).size,
    averageMonthlyRevenue: monthCount ? revenue / monthCount : null,
  };
}

export function getMonthlySales({ rows, periods }) {
  const totals = aggregate(rows, "period");
  let previous = null;
  return periods.map(({ period, available }) => {
    const total = totals.get(period);
    const revenue = available ? total?.revenue ?? 0 : null;
    const quantity = available ? total?.quantity ?? 0 : null;
    const growthPercent = previous > 0 && available ? (revenue - previous) / previous * 100 : null;
    previous = revenue;
    return { period, revenue, quantity, growthPercent };
  });
}

export function getProductPerformance({ rows }) {
  const totals = aggregate(rows, "productKey");
  for (const product of totals.values()) {
    product.averagePrice = product.revenue / product.quantity;
  }
  const products = [...totals.values()].sort((a, b) =>
    b.revenue - a.revenue || a.productName.localeCompare(b.productName, "id")
  );
  // Sort stabil mempertahankan urutan omzet dan nama saat kuantitas sama.
  const topProducts = [...products].sort((a, b) => b.quantity - a.quantity).slice(0, 10);
  return { products, topProducts };
}

export function getCategoryPerformance({ rows }) {
  const categories = [...aggregate(rows, "category").values()].sort((a, b) => b.revenue - a.revenue);
  const total = categories.reduce((sum, c) => sum + c.revenue, 0);
  const topByVolume = [...categories].sort((a, b) => b.quantity - a.quantity).slice(0, 10);
  const slices = categories.slice(0, 5);
  if (categories.length > 5) {
    const revenue = categories.slice(5).reduce((sum, c) => sum + c.revenue, 0);
    slices.push({ category: "Lainnya", revenue });
  }
  const revenueShares = slices.map(({ category, revenue }) => ({
    category, revenue, sharePercent: total ? revenue / total * 100 : null,
  }));
  return { categories, topByVolume, revenueShares };
}
