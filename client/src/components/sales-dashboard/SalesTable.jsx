import { useState } from "react";

const columns = {
  productName: "Produk", category: "Kategori", quantity: "Unit terjual",
  averagePrice: "Harga rata-rata", revenue: "Omzet",
};

export default function SalesTable({ products }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "revenue", direction: -1 });
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);
  const results = products.filter(p => p.productName.toLowerCase().includes(search.trim().toLowerCase()));
  results.sort((a, b) => {
    const x = a[sort.key], y = b[sort.key];
    return sort.direction * (typeof x === "string" ? x.localeCompare(y, "id") : x - y);
  });
  const pages = Math.ceil(results.length / size);

  return (
    <section className="rounded-2xl bg-white p-5 text-sm shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold">Detail penjualan</h2>
        <input type="search" placeholder="Cari produk…" aria-label="Cari produk dalam tabel"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 sm:w-60"
          value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left tabular-nums">
          <thead className="bg-slate-50">
            <tr>{Object.entries(columns).map(([key, label], i) => (
              <th key={key} className={`whitespace-nowrap p-3 ${i >= 2 ? "text-right" : ""}`}
                aria-sort={sort.key !== key ? "none" : sort.direction === 1 ? "ascending" : "descending"}>
                <button type="button" onClick={() => {
                  setSort({ key, direction: sort.key === key ? -sort.direction : 1 });
                  setPage(0);
                }}>{label} {sort.key === key ? sort.direction === 1 ? "↑" : "↓" : "↕"}</button>
              </th>
            ))}</tr>
          </thead>
          <tbody>{results.slice(page * size, (page + 1) * size).map(p => (
            <tr key={p.productKey} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="p-3 font-medium">{p.productName}</td>
              <td className="p-3">{p.category}</td>
              <td className="p-3 text-right">{p.quantity.toLocaleString("id-ID")}</td>
              <td className="p-3 text-right">Rp{Math.round(p.averagePrice).toLocaleString("id-ID")}</td>
              <td className="p-3 text-right">Rp{p.revenue.toLocaleString("id-ID")}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {!pages ? <p className="py-4">Produk tidak ditemukan.</p> : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <select aria-label="Baris per halaman" value={size} onChange={e => { setSize(Number(e.target.value)); setPage(0); }}>
            {[10, 25, 50].map(n => <option key={n} value={n}>{n} baris</option>)}
          </select>
          <div className="flex items-center gap-3">
            <button type="button" disabled={!page} className="disabled:opacity-40" onClick={() => setPage(page - 1)}>Sebelumnya</button>
            {page + 1} / {pages}
            <button type="button" disabled={page + 1 >= pages} className="disabled:opacity-40" onClick={() => setPage(page + 1)}>Berikutnya</button>
          </div>
        </div>
      )}
    </section>
  );
}
