import { useState } from "react";

const control = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";

function MultiSelect({ label, options, selected = [], onChange }) {
  const [search, setSearch] = useState("");
  return (
    <details className="relative min-w-0" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
    }}>
      <summary className={control + " cursor-pointer truncate"}>{label} · {selected.length || "Semua"}</summary>
      <div className="absolute z-20 mt-1 max-h-64 w-full min-w-44 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
        <input aria-label={"Cari " + label} className={control} placeholder="Cari…" value={search} onChange={e => setSearch(e.target.value)} />
        <button type="button" className="my-2 text-xs font-bold text-blue-700" onClick={() => onChange([])}>Semua {label.toLowerCase()}</button>
        {options.filter(([, name]) => name.toLowerCase().includes(search.toLowerCase())).map(([value, name]) => (
          <label key={value} className="flex cursor-pointer gap-2 py-1.5 text-sm">
            <input type="checkbox" checked={selected.includes(value)} onChange={e =>
              onChange(e.target.checked ? [...selected, value] : selected.filter(v => v !== value))
            } />
            {name}
          </label>
        ))}
      </div>
    </details>
  );
}

function options(rows, key, name = key) {
  return [...new Map(rows.map(row => [row[key], row[name]]))].sort((a, b) => a[1].localeCompare(b[1], "id"));
}

export default function SalesFilters({ rows, filters, onChange }) {
  const periods = [...new Set(rows.map(row => row.period))].sort();
  const from = filters.from ?? periods[0];
  const to = filters.to ?? periods.at(-1);
  const byCategory = rows.filter(row => !filters.categories?.length || filters.categories.includes(row.category));
  const byType = byCategory.filter(row => !filters.productTypes?.length || filters.productTypes.includes(row.productType));

  return (
    <div className="grid items-center gap-2 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2 xl:grid-cols-6">
      {["from", "to"].map(key => (
        <select key={key} aria-label={key === "from" ? "Bulan awal" : "Bulan akhir"} className={control}
          value={key === "from" ? from : to} onChange={e => onChange({ ...filters, [key]: e.target.value })}>
          {periods.map(p => (
            <option key={p} value={p} disabled={key === "from" ? p > to : p < from}>
              {key === "from" ? "Dari" : "Hingga"} {p}
            </option>
          ))}
        </select>
      ))}
      <MultiSelect label="Kategori" options={options(rows, "category")} selected={filters.categories}
        onChange={categories => onChange({ from, to, categories })} />
      <MultiSelect label="Jenis" options={options(byCategory, "productType")} selected={filters.productTypes}
        onChange={productTypes => onChange({ ...filters, productTypes, productKeys: [] })} />
      <MultiSelect label="Produk" options={options(byType, "productKey", "productName")} selected={filters.productKeys}
        onChange={productKeys => onChange({ ...filters, productKeys })} />
      <button type="button" className="-order-1 py-2 text-sm font-bold hover:underline xl:order-last" onClick={() => onChange({})}>Reset filter</button>
    </div>
  );
}
