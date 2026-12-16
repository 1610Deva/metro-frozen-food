import { useState } from "react";
import { CatalogField, CatalogPagination, ListFeedback } from "./AdminCatalogUi";
import { BranchFilter, InventoryProduct, InventoryTabs, ProductSearch } from "./AdminInventoryUi";
import { labelBranch, movementLabels, useInventoryFilters } from "./admin-inventory";
import { AdminButton, AdminDataTable, AdminPageHeader, AdminPanel, AdminStatus } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

const defaults = { search: "", page: 1 };
const time = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
const number = new Intl.NumberFormat("id-ID");

export default function AdminStockMovementsPage() {
  const filters = useInventoryFilters(defaults);
  const [branch, setBranch] = useState(null);
  const { query, update } = filters;
  const invalidRange = Boolean(query.from && query.to && query.from > query.to);
  const request = useCatalogRead("inventory/movements", query, { enabled: !invalidRange });
  const { items = [], meta } = request.data ?? {};
  const active = filters.search || query.search || query.branchId || query.movementType || query.from || query.to;

  return <main className="admin-page admin-inventory-workspace">
    <AdminPageHeader title="Riwayat Pergerakan Stok" description="Catatan perubahan stok dengan tanggal dan waktu WIB." />
    <InventoryTabs current="history" />
    <AdminPanel className="admin-inventory-panel">
      <div className="admin-stock-toolbar">
        <ProductSearch filters={filters} />
        <BranchFilter value={query.branchId ?? ""} selected={branch} onChange={(item) => {
          setBranch(item); update({ branchId: item?.id });
        }} />
        <CatalogField name="movementType" label="Jenis pergerakan">{(attrs) =>
          <select {...attrs} value={query.movementType ?? ""} onChange={(event) => update({ movementType: event.target.value || undefined })}>
            <option value="">Semua pergerakan</option>
            {Object.entries(movementLabels).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
          </select>}
        </CatalogField>
        <CatalogField name="from" type="date" label="Dari tanggal" value={query.from ?? ""}
          onChange={(event) => update({ from: event.target.value || undefined })} />
        <CatalogField name="to" type="date" label="Sampai tanggal" value={query.to ?? ""} min={query.from}
          error={invalidRange ? "Tanggal akhir tidak boleh mendahului tanggal awal." : undefined}
          onChange={(event) => update({ to: event.target.value || undefined })} />
        {active && <AdminButton onClick={() => { filters.reset(); setBranch(null); }}>Reset Filter</AdminButton>}
      </div>
      <p className="admin-inventory-scope">Nama produk dan cabang mengikuti katalog. Stok awal dapat berasal dari simulasi.</p>
      {!invalidRange && <ListFeedback request={request} empty={items.length === 0}>
        <AdminDataTable className="admin-inventory-history" label="Riwayat pergerakan stok" columns={["TANGGAL & WAKTU", "PRODUK / SKU", "CABANG",
          "JENIS PERGERAKAN", "PERUBAHAN", "STOK SEBELUM", "STOK SESUDAH", "ALASAN", "PELAKSANA"]}>
          {items.map((item) => <tr key={item.id}>
            <td><time dateTime={item.createdAt}>{time.format(new Date(item.createdAt))}</time></td>
            <td><InventoryProduct product={item.product} image={false} /></td>
            <td>{labelBranch(item.branch)}</td>
            <td><AdminStatus variant={item.movementType === "RESTOCK" ? "success" : item.movementType === "ADJUSTMENT" ? "warning" : "neutral"}>
              {movementLabels[item.movementType]}</AdminStatus>{item.orderCode && <small className="admin-cell-detail">{item.orderCode}</small>}</td>
            <td><AdminStatus variant={item.quantityChange > 0 ? "success" : "danger"}>
              {item.quantityChange > 0 ? "+" : ""}{number.format(item.quantityChange)}</AdminStatus></td>
            <td className="admin-inventory-number">{number.format(item.stockBefore)}</td><td className="admin-inventory-number">{number.format(item.stockAfter)}</td>
            <td className="admin-inventory-reason">{item.reason?.length > 75 ? <details>
              <summary>Baca alasan</summary><p>{item.reason}</p>
            </details> : (item.reason || "—")}</td><td>{item.actorName || "Sistem / data awal"}</td>
          </tr>)}
        </AdminDataTable>
      </ListFeedback>}
      <CatalogPagination meta={meta} onPage={(page) => update({ page })} />
    </AdminPanel>
  </main>;
}
