import Loading from "../Loading";
import { useEffect, useState } from "react";
import { getSales, isMockSales } from "../../services/sales.service";
import {
  normalizeSalesData, filterSalesData, calculateSalesMetrics,
  getMonthlySales, getProductPerformance, getCategoryPerformance,
} from "../../../../data-science/src/salesAnalytics.js";
import SalesFilters from "./SalesFilters";
import SalesCharts from "./SalesCharts";
import SalesTable from "./SalesTable";

function records(sheet, headerIndex) {
  const headers = sheet[headerIndex];
  if (!headers || sheet.length <= headerIndex + 1) throw new Error("Lembar Excel kosong atau tidak sesuai.");
  return sheet.slice(headerIndex + 1).map(row =>
    Object.fromEntries(headers.map((name, i) => [name, row[i]]))
  );
}

export default function SalesDashboard() {
  const [website, setWebsite] = useState(true);
  const [onlineData, setOnlineData] = useState(null);
  const [excel, setExcel] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const data = website ? onlineData : excel;
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!website) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer;

    async function load() {
      setLoading(true);
      try {
        const rows = await getSales({ signal });
        if (signal.aborted) return;
        const time = new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" });
        setOnlineData({ rows, name: "Terakhir diperbarui " + time + " WIB" });
        setError("");
      } catch (err) {
        if (!signal.aborted) setError(err.message);
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          timer = setTimeout(load, 30000);
        }
      }
    }

    timer = setTimeout(load, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [website, refresh]);

  async function upload(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    setLoading(true);
    setError("");
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error("Pilih file .xlsx.");
      const { readSheet } = await import("read-excel-file/browser");
      const source = await readSheet(file, "Data Sumber");
      const master = await readSheet(file, "Master Product");
      const result = normalizeSalesData(records(source, 3), records(master, 0));
      setExcel({ ...result, name: file.name });
      setFilters({});
    } catch (err) {
      const message = /^(Baris |Master Product|Lembar Excel|Pilih file)/.test(err.message)
        ? err.message : "Periksa format .xlsx serta lembar Data Sumber dan Master Product.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  const selection = filterSalesData(data?.rows ?? [], filters);
  const metrics = calculateSalesMetrics(selection);
  const { products, topProducts } = getProductPerformance(selection);
  const cards = [
    ["Total omzet", "Rp", metrics.revenue],
    ["Unit terjual", "", metrics.quantity],
    ["Produk unik", "", metrics.uniqueProducts],
    ["Rerata omzet bulanan", "Rp", metrics.averageMonthlyRevenue],
  ];

  return (
    <section className="min-w-0 bg-slate-50 px-4 py-7 text-navy-900 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-bold tracking-widest text-slate-500">METRO / ANALITIK</p>
            <h1 className="text-2xl font-extrabold">Dashboard Penjualan</h1>
            {data && <p className="mt-1 truncate text-xs text-slate-600">{data.name}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select aria-label="Sumber data" className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"
              value={website ? "web" : "excel"} disabled={!website && loading}
              onChange={e => {
                setWebsite(e.target.value === "web");
                setFilters({});
                setLoading(false);
                setError("");
              }}>
              <option value="web">Penjualan Website{isMockSales ? " (contoh)" : ""}</option>
              <option value="excel">Penjualan Historis (Excel)</option>
            </select>
            {website ? (
              <button type="button" disabled={loading} onClick={() => setRefresh(n => n + 1)}
                className="rounded-xl bg-gold-400 px-5 py-3 text-sm font-bold hover:bg-gold-300">
                {loading ? <Loading variant="inline" message="Memperbarui…" /> : "Perbarui"}
              </button>
            ) : (
              <label className="cursor-pointer rounded-xl bg-gold-400 px-5 py-3 text-sm font-bold hover:bg-gold-300 focus-within:ring-2">
                {loading ? <Loading variant="inline" message="Membaca file…" /> : data ? "Ganti file Excel" : "Unggah Excel"}
                <input type="file" accept=".xlsx" disabled={loading} onChange={upload} className="sr-only" />
              </label>
            )}
          </div>
        </header>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
          {error} {data && "Data sebelumnya masih ditampilkan."}
        </p>}
        {website && !data?.rows.length ? (
          data || error ? <p role="status">{data ? "Belum ada penjualan website." : "Coba perbarui kembali."}</p>
            : <Loading variant="section" message="Memuat penjualan…" />
        ) : !data ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center">
            <h2 className="text-lg font-bold">Mulai dengan laporan penjualan</h2>
            <p className="mt-2 text-sm text-slate-500">File diproses di browser dan perlu dipilih kembali setelah halaman dimuat ulang.</p>
          </div>
        ) : (
          <>
            {data.duplicateRows?.length > 0 && (
              <p className="rounded-xl border-l-4 border-gold-400 bg-amber-50 p-3 text-sm">
                {data.duplicateRows.length} baris duplikat masih dihitung. Periksa baris {data.duplicateRows.slice(0, 5).join(", ")}.
              </p>
            )}
            <SalesFilters rows={data.rows} filters={filters} onChange={setFilters} />
            {!selection.rows.length ? <p role="status">Tidak ada data sesuai filter.</p> : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {cards.map(([label, prefix, value], i) => (
                    <div key={label} className={`rounded-2xl p-5 shadow-sm ${i ? "bg-white" : "bg-navy-900 text-white"}`}>
                      <p className="text-sm font-medium opacity-80">{label}</p>
                      <p className="mt-2 text-xl font-extrabold tabular-nums">{prefix}{Math.round(value).toLocaleString("id-ID")}</p>
                    </div>
                  ))}
                </div>
                <SalesCharts monthly={getMonthlySales(selection)} products={topProducts} {...getCategoryPerformance(selection)} />
                <SalesTable key={JSON.stringify(filters) + (website ? "web" : data.name)} products={products} />
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
