// Data sintetis bulanan. Refresh membaca ulang data yang sama tanpa menambah transaksi.
const products = [
  ["Nugget Ayam", "Nugget", "Ayam", 32000],
  ["Nugget Ikan", "Nugget", "Ikan", 27500],
  ["Sosis Sapi", "Sosis", "Sapi", 35000],
  ["Sosis Ayam", "Sosis", "Ayam", 22000],
  ["Bakso Sapi", "Bakso", "Sapi", 28000],
  ["Bakso Ikan", "Bakso", "Ikan", 18000],
  ["Dimsum Udang", "Dimsum", "Udang", 31000],
  ["Siomay Ayam", "Dimsum", "Ayam", 24000],
  ["Kentang Goreng", "Camilan", "Kentang", 26000],
  ["Cireng", "Camilan", "Aci", 14000],
  ["Roti Maryam", "Roti", "Gandum", 19000],
  ["Udang Kupas", "Seafood", "Udang", 42000],
];

const volumes = [82, 96, 120, 104, 115, 124, 138, 126, 151, 148, 167, 182];

export function getMockSales() {
  const data = volumes.flatMap((volume, month) =>
    products.map(([productName, category, productType, price], index) => {
      const quantity = Math.round(volume * (1.5 - index * 0.09)) + (month * index) % 17;
      return {
        period: `2026-${String(month + 1).padStart(2, "0")}`,
        productKey: `demo-${index + 1}`,
        productName, category, productType, quantity, revenue: quantity * price,
      };
    })
  );
  return { data };
}
