const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatRupiah = (amount) => rupiah.format(amount);

export function priceMinorUnits(price) {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) return null;
  const cents = Math.round(price * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}
