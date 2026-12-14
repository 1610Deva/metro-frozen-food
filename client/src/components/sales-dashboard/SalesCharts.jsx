import {
  Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const colors = ["#204876", "#f5c92b", "#13877e", "#708bd6", "#d67a42", "#9aacbc"];
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const rupiah = value => "Rp" + value.toLocaleString("id-ID");
const month = period => new Date(period + "-01").toLocaleDateString("id-ID", {
  month: "short", year: "2-digit", timeZone: "UTC",
});

function Panel({ title, children }) {
  return (
    <section className="min-w-0 rounded-2xl bg-white p-5 text-xs shadow-sm">
      <h2 className="mb-5 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function VolumeChart({ data, name, color }) {
  const height = Math.max(130, data.length * 32);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ right: 15 }}>
        <CartesianGrid horizontal={false} stroke="#edf1f6" />
        <XAxis type="number" tickFormatter={compact.format} allowDecimals={false} />
        <YAxis type="category" dataKey={name} width={116} interval={0} tickLine={false}
          tickFormatter={v => v.length > 14 ? v.slice(0, 13) + "…" : v} />
        <Tooltip formatter={value => [value.toLocaleString("id-ID"), "Unit terjual"]} />
        <Bar dataKey="quantity" fill={color} radius={[0, 5, 5, 0]} maxBarSize={18} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function SalesCharts({ monthly, products, topByVolume, revenueShares }) {
  const slices = revenueShares.map((row, i) => ({ ...row, fill: colors[i] }));
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Tren omzet bulanan">
        <ResponsiveContainer width="100%" height={250}>
          <LineChart data={monthly} margin={{ top: 8, right: 18 }}>
            <CartesianGrid vertical={false} stroke="#edf1f6" />
            <XAxis dataKey="period" tickFormatter={month} tickLine={false} minTickGap={16} />
            <YAxis width={62} tickFormatter={compact.format} axisLine={false} tickLine={false} />
            <Tooltip labelFormatter={month} formatter={(value, _, item) => {
              const { quantity, growthPercent } = item.payload;
              const growth = growthPercent == null ? "N/A" : growthPercent.toLocaleString("id-ID", { maximumFractionDigits: 2 }) + "%";
              return [<span key="sales">{rupiah(value)}<br />{quantity.toLocaleString("id-ID")} unit · Perubahan {growth}</span>, "Omzet"];
            }} />
            <Line dataKey="revenue" stroke={colors[0]} strokeWidth={3} dot={{ r: 4, fill: "white" }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
        {monthly.some(m => m.revenue === null) && <p>Data tidak tersedia untuk {monthly.filter(m => m.revenue === null).map(m => month(m.period)).join(", ")}.</p>}
      </Panel>
      <Panel title="Kontribusi omzet per kategori">
        {slices[0]?.sharePercent == null ? <p>Persentase tidak tersedia karena omzet nol.</p> : (
          <div className="flex flex-wrap items-center justify-center gap-4">
            <PieChart width={210} height={230}>
              <Pie data={slices} dataKey="revenue" nameKey="category" innerRadius={60} outerRadius={98} isAnimationActive={false} />
              <Tooltip formatter={rupiah} />
            </PieChart>
            <ul className="min-w-44 flex-1 space-y-3">
              {slices.map(({ category, fill, sharePercent }) => (
                <li key={category} className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: fill }} />
                  {category}
                  <b className="ml-auto">{sharePercent.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</b>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
      <Panel title="10 produk terlaris · unit">
        <VolumeChart data={products} name="productName" color={colors[0]} />
      </Panel>
      <Panel title="10 kategori terlaris · unit">
        <VolumeChart data={topByVolume} name="category" color={colors[2]} />
      </Panel>
    </div>
  );
}
