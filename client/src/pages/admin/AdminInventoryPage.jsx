import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import Icon from "../../components/Icon";
import { FormField, inputClass } from "../../components/FormField";
import { getBranchInventory, getBranches } from "../../services/branch.service";
import { getProducts } from "../../services/product.service";
import { branchLabel, branchName, compareBranches } from "../../utils/branch-display";
import {
  AdminButton,
  AdminDataTable,
  AdminEmptyState,
  AdminModal,
  AdminPageHeader,
  AdminPanel,
  AdminPanelHeader,
  AdminSkeleton,
  AdminStatus,
} from "./AdminUi";

const apiPageSize = 60;
const uiPageSize = 8;

const integerFormat = new Intl.NumberFormat("id-ID");

function toBranchSlug(name) {
  return branchName({ name })
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function resolveBranch(branches, routeValue) {
  const direct = branches.find(({ id }) => id === routeValue);
  if (direct) return direct;
  const matches = branches.filter(({ name }) => toBranchSlug(name) === routeValue);
  return matches.length === 1 ? matches[0] : null;
}

const inventoryPath = (branch) => `/admin/inventory/${branch.id}`;

async function collectAllPages(fetchPage, signal) {
  const first = await fetchPage(1, apiPageSize, signal);
  const rows = [...first.data];

  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const result = await fetchPage(page, apiPageSize, signal);
    rows.push(...result.data);
  }

  return { data: rows, meta: first.meta };
}

function sumStock(rows) {
  return rows.reduce((total, row) => total + (row.stockQuantity ?? 0), 0);
}

function countEmptyStocks(rows) {
  return rows.filter((row) => row.stockQuantity === 0).length;
}

function MissingData({ title = "Belum ada data", message = "Data belum tersedia.", icon = "inventory" }) {
  return <AdminEmptyState title={title} message={message} icon={icon} />;
}

function InventoryKpi({ icon, label, value, hint, variant = "neutral", loading = false }) {
  return (
    <article className={`admin-inventory-kpi admin-inventory-kpi--${variant}`}>
      <span className="admin-inventory-kpi__icon" aria-hidden="true">
        <Icon name={icon} size={17} />
      </span>
      <div>
        <span className="admin-inventory-kpi__label">{label}</span>
        {loading ? <AdminSkeleton rows={1} label={`Memuat ${label}`} /> : <strong>{value}</strong>}
        <small>{hint}</small>
      </div>
    </article>
  );
}

function InventoryTabs({ branchSlug, defaultBranch }) {
  return (
    <nav className="admin-inventory-tabs" aria-label="Tampilan stok">
      <Link
        className={`admin-inventory-tabs__item${branchSlug ? "" : " is-active"}`}
        to="/admin/inventory"
        aria-current={!branchSlug ? "page" : undefined}
      >
        Semua Produk
      </Link>
      {defaultBranch ? <Link
        className={`admin-inventory-tabs__item${branchSlug ? " is-active" : ""}`}
        to={inventoryPath(defaultBranch)}
        aria-current={branchSlug ? "page" : undefined}
      >
        Stok per Cabang
      </Link> : <span className="admin-inventory-tabs__item" aria-disabled="true">Stok per Cabang</span>}
    </nav>
  );
}

function BranchChips({ branches, activeBranch }) {
  return (
    <nav className="admin-branch-list" aria-label="Pilih cabang">
      {branches.map((branch) => {
        const active = activeBranch?.id === branch.id;
        return (
          <Link
            className={`admin-branch-chip${active ? " is-active" : ""}`}
            to={inventoryPath(branch)}
            key={branch.id}
            aria-current={active ? "page" : undefined}
          >
            <Icon name="pin" size={14} />
            <span>{branchLabel(branch)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function StockValue({ value }) {
  if (value === null || value === undefined) {
    return <span className="admin-stock-value is-unavailable">Belum tercatat</span>;
  }

  return (
    <span className={`admin-stock-value${value === 0 ? " is-zero" : ""}`}>
      {integerFormat.format(value)}
    </span>
  );
}

function InventoryAdjustment({ product, branch, onClose }) {
  const [adjustmentType, setAdjustmentType] = useState("Tambah stok");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const amount = Number(quantity);
  const before = Number(product.stockQuantity);
  const delta = Number.isInteger(amount) && amount > 0
    ? adjustmentType === "Tambah stok" ? amount : -amount
    : null;
  const after = delta === null || before + delta < 0 ? null : before + delta;

  return (
    <AdminModal
      eyebrow="SIMULASI RESTOK"
      title="Penyesuaian Stok"
      onClose={onClose}
      footer={(
        <>
          <AdminButton onClick={onClose}>Batal</AdminButton>
          {/* BACKEND ACTION — 	Aksi simpan penyesuaian stok */}
          <AdminButton variant="primary" disabled title="Penyimpanan stok belum tersedia">
            Simpan Penyesuaian <Icon name="arrow" size={14} />
          </AdminButton>
        </>
      )}
    >
      <p className="admin-modal__intro">Simulasikan perubahan stok. Penyimpanan belum tersedia.</p>
      <div className="admin-adjustment-product">
        <span className="admin-adjustment-product__mark" aria-hidden="true">
          {(product.name?.[0] || "P").toUpperCase()}
        </span>
        <div>
          <strong>{product.name}</strong>
          <span>{product.sku} · Cabang {branchLabel(branch)}</span>
        </div>
      </div>

      <div className="admin-adjustment-grid">
        <FormField label="Jenis penyesuaian" htmlFor="adjustment-type" className="admin-adjustment-field">
          <select
            id="adjustment-type"
            className={inputClass}
            value={adjustmentType}
            onChange={(event) => setAdjustmentType(event.target.value)}
          >
            <option>Tambah stok</option>
            <option>Kurangi stok</option>
          </select>
        </FormField>
        <FormField label="Jumlah" htmlFor="adjustment-quantity" className="admin-adjustment-field">
          <div className="admin-adjustment-quantity">
            <input
              id="adjustment-quantity"
              className={inputClass}
              type="number"
              min="1"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
            <span>unit</span>
          </div>
        </FormField>
        <FormField label="Alasan" htmlFor="adjustment-reason" className="admin-adjustment-field admin-adjustment-field--wide">
          <input
            id="adjustment-reason"
            className={inputClass}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Alasan penyesuaian"
          />
        </FormField>
      </div>

      <div className="admin-adjustment-preview">
        <div>
          <span>Stok sebelum → sesudah</span>
          <strong>{integerFormat.format(before)} → {after === null ? "—" : integerFormat.format(after)} unit</strong>
        </div>
        <AdminStatus variant={delta === null ? "neutral" : delta > 0 ? "success" : "warning"}>
          {delta === null ? "—" : `${delta > 0 ? "+" : ""}${integerFormat.format(delta)} unit`}
        </AdminStatus>
      </div>
      <p className="admin-adjustment-note">Ini hanya pratinjau; stok sungguhan tidak berubah.</p>
    </AdminModal>
  );
}

export default function AdminInventoryPage() {
  const { branchSlug } = useParams();
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [branch, setBranch] = useState(null);
  const [branches, setBranches] = useState([]);
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({ totalProducts: null, totalStock: null, emptyStocks: null });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);
  const isBranch = Boolean(branchSlug);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadStockData() {
      try {
        const availableBranches = [...await getBranches({ signal: controller.signal })].sort(compareBranches);
        if (!active) return;
        setBranches(availableBranches);

        if (branchSlug) {
          const activeBranch = resolveBranch(availableBranches, branchSlug);
          if (!activeBranch) {
            setStatus("branch-missing");
            return;
          }

          // BACKEND DATA — stok cabang memakai GET /branches/:id/products.
          const inventory = await collectAllPages(
            (pageNumber, limit, signal) => getBranchInventory(activeBranch.id, {
              page: pageNumber,
              limit,
              signal,
            }),
            controller.signal,
          );
          if (!active) return;

          setBranch(activeBranch);
          setProducts(inventory.data);
          setSummary({
            totalProducts: inventory.meta.total,
            totalStock: sumStock(inventory.data),
            emptyStocks: countEmptyStocks(inventory.data),
          });
          setStatus(inventory.data.length ? "ready" : "empty");
          return;
        }

        // BACKEND DATA — katalog dan stok per cabang
        const [catalog, branchInventory] = await Promise.all([
          collectAllPages(
            (pageNumber, limit, signal) => getProducts({ page: pageNumber, limit, signal }),
            controller.signal,
          ),
          Promise.all(availableBranches.map(async (availableBranch) => {
            const inventory = await collectAllPages(
              (pageNumber, limit, signal) => getBranchInventory(availableBranch.id, {
                page: pageNumber,
                limit,
                signal,
              }),
              controller.signal,
            );
            return { branch: availableBranch, inventory: inventory.data };
          })),
        ]);
        if (!active) return;

        const indexedInventory = branchInventory.map(({ branch, inventory }) => ({
          id: branch.id, quantities: new Map(inventory.map((row) => [row.id, row.stockQuantity])),
        }));
        const combinedProducts = catalog.data.map((product) => {
          const stockByBranch = Object.fromEntries(indexedInventory.map(({ id, quantities }) => [
            id, quantities.get(product.id) ?? null,
          ]));
          const knownStocks = Object.values(stockByBranch).filter((quantity) => quantity !== null);
          return {
            ...product,
            stockByBranch,
            totalStock: knownStocks.length
              ? knownStocks.reduce((total, quantity) => total + quantity, 0)
              : null,
          };
        });
        const recordedStocks = branchInventory.flatMap(({ inventory }) => inventory);

        setProducts(combinedProducts);
        setSummary({
          totalProducts: catalog.meta.total,
          totalStock: branchInventory.length ? sumStock(recordedStocks) : null,
          emptyStocks: branchInventory.length ? countEmptyStocks(recordedStocks) : null,
        });
        setStatus(combinedProducts.length ? "ready" : "empty");
      } catch (loadError) {
        if (!active || controller.signal.aborted) return;
        setError(loadError.status === 404
          ? "Cabang atau inventaris yang diminta sudah tidak tersedia."
          : "Data inventaris tidak dapat dimuat.");
        setStatus("error");
      }
    }

    loadStockData();
    return () => {
      active = false;
      controller.abort();
    };
  }, [branchSlug, requestVersion]);

  const filteredProducts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    if (!term) return products;
    return products.filter((product) =>
      [product.name, product.sku, product.category?.name]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase("id-ID").includes(term)),
    );
  }, [products, query]);

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / uiPageSize));
  const visibleProducts = filteredProducts.slice((page - 1) * uiPageSize, page * uiPageSize);
  const activeBranch = branchSlug ? resolveBranch(branches, branchSlug) : null;
  const pageTitle = "Pengelolaan Stok";
  const pageDescription = isBranch
    ? "Pantau stok tercatat dan simulasikan penyesuaian per cabang."
    : "Bandingkan stok tercatat setiap produk di cabang aktif.";

  function retryInventory() {
    setStatus("loading");
    setError("");
    setSummary({ totalProducts: null, totalStock: null, emptyStocks: null });
    setPage(1);
    setRequestVersion((version) => version + 1);
  }

  function updateSearch(value) {
    setQuery(value);
    setPage(1);
  }

  return (
    <main className="admin-page admin-inventory-page">
      <AdminPageHeader
        eyebrow="05 / DASHBOARD ADMIN"
        title={pageTitle}
        description={pageDescription}
      />

      <InventoryTabs branchSlug={branchSlug} defaultBranch={activeBranch ?? branches[0]} />
      {branches.length > 0 && <BranchChips branches={branches} activeBranch={activeBranch} />}
      <p className="admin-overview-note">Stok di seluruh cabang merupakan simulasi. Produk tanpa catatan stok tidak dihitung sebagai stok habis.</p>

      {isBranch && activeBranch && (
        <section className="admin-branch-overview">
          <div>
            <span className="admin-overview__eyebrow">CABANG</span>
            <strong>{branchLabel(activeBranch)}</strong>
            <p>Inventaris · {summary.totalProducts ?? "—"} SKU</p>
          </div>
          <div className="admin-branch-overview__stats">
            <div><span>STOK TERCATAT</span><strong>{summary.totalStock === null ? "—" : `${integerFormat.format(summary.totalStock)} unit`}</strong></div>
            <div title="Ambang minimum belum tersedia dari API"><span>MENIPIS</span><strong>—</strong></div>
            <div><span>HABIS</span><strong>{summary.emptyStocks === null ? "—" : integerFormat.format(summary.emptyStocks)}</strong></div>
          </div>
        </section>
      )}

      {!isBranch && (
        <section className="admin-inventory-kpis" aria-label="Ringkasan stok semua cabang">
          <InventoryKpi
            icon="box"
            label="Produk aktif"
            loading={status === "loading"}
            value={summary.totalProducts === null ? "—" : integerFormat.format(summary.totalProducts)}
            hint="SKU di katalog"
          />
          <InventoryKpi
            icon="inventory"
            label="Stok tercatat"
            loading={status === "loading"}
            value={summary.totalStock === null ? "—" : integerFormat.format(summary.totalStock)}
            hint="Unit stok tercatat di cabang"
          />
          <InventoryKpi
            icon="warning"
            label="Stok menipis"
            value="—"
            hint="Ambang minimum belum tersedia"
            variant="warning"
          />
          <InventoryKpi
            icon="close"
            label="Stok habis"
            loading={status === "loading"}
            value={summary.emptyStocks === null ? "—" : integerFormat.format(summary.emptyStocks)}
            hint="Produk-cabang dengan stok 0"
            variant="danger"
          />
        </section>
      )}

      <AdminPanel className="admin-table-panel admin-inventory-panel">
        <AdminPanelHeader
          title={isBranch ? (activeBranch ? `Inventaris ${branchLabel(activeBranch)}` : "Inventaris Cabang") : "Stok Semua Produk"}
          description={isBranch
            ? "Daftar produk aktif dengan catatan stok di cabang ini."
            : "Jumlah dalam unit · pilih nama cabang untuk melihat rincian."}
          action={status === "ready" ? <AdminStatus>{summary.totalProducts} SKU</AdminStatus> : undefined}
        />
        <div className="admin-table-toolbar admin-inventory-toolbar">
          <label className="admin-search">
            <span className="admin-search__icon" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => updateSearch(event.target.value)}
              aria-label="Cari produk atau SKU"
              placeholder="Cari produk atau SKU..."
              disabled={status !== "ready"}
            />
          </label>
          {isBranch && <span className="admin-inventory-toolbar__hint">Cari produk atau SKU</span>}
        </div>

        {status === "ready" ? (
          isBranch ? (
            <AdminDataTable columns={["PRODUK / SKU", "KATEGORI", "STOK", "MINIMUM", "STATUS", "TINDAKAN"]}>
              {visibleProducts.length ? visibleProducts.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="admin-product-cell">
                      <span className="admin-product-cell__mark" aria-hidden="true">
                        {(product.name?.[0] || "P").toUpperCase()}
                      </span>
                      <span className="admin-product-cell__copy">
                        <strong>{product.name}</strong>
                        <small>{product.sku || "—"}</small>
                      </span>
                    </div>
                  </td>
                  <td>{product.category?.name || "—"}</td>
                  <td className="admin-number">{integerFormat.format(product.stockQuantity)} unit</td>
                  <td title="Ambang minimum belum tersedia dari API">—</td>
                  <td>
                    <AdminStatus variant={product.stockQuantity === 0 ? "warning" : "success"}>
                      {product.stockQuantity === 0 ? "Habis" : "Tersedia"}
                    </AdminStatus>
                  </td>
                  <td>
                    <button
                      className="admin-table-action"
                      type="button"
                      onClick={() => setSelectedProduct(product)}
                      aria-label={`Pratinjau penyesuaian stok ${product.name}`}
                    >
                      Pratinjau Stok <Icon name="arrow" size={13} />
                    </button>
                  </td>
                </tr>
              )) : (
                <tr><td className="admin-table__empty" colSpan={6}><MissingData title="Produk tidak ditemukan" message="Coba kata pencarian lain." /></td></tr>
              )}
            </AdminDataTable>
          ) : (
            <AdminDataTable columns={[
              "PRODUK / SKU",
              "KATEGORI",
              ...branches.map((stockBranch) => ({
                key: stockBranch.id,
                className: "admin-number",
                content: <Link className="admin-table__branch-link" to={inventoryPath(stockBranch)}>{branchLabel(stockBranch)} ↗</Link>,
              })),
              { key: "total", className: "admin-number", content: "TOTAL TERCATAT" },
            ]}>
              {visibleProducts.length ? visibleProducts.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="admin-product-cell">
                      <span className="admin-product-cell__mark" aria-hidden="true">
                        {(product.name?.[0] || "P").toUpperCase()}
                      </span>
                      <span className="admin-product-cell__copy">
                        <strong>{product.name}</strong>
                        <small>{product.sku || "—"}</small>
                      </span>
                    </div>
                  </td>
                  <td>{product.category?.name || "—"}</td>
                  {branches.map((stockBranch) => (
                    <td key={stockBranch.id} className="admin-number">
                      <StockValue value={product.stockByBranch[stockBranch.id]} />
                    </td>
                  ))}
                  <td className="admin-number">
                    <strong className="admin-stock-total">
                      {product.totalStock === null ? "—" : integerFormat.format(product.totalStock)}
                    </strong>
                  </td>
                </tr>
              )) : (
                <tr><td className="admin-table__empty" colSpan={branches.length + 3}><MissingData title="Produk tidak ditemukan" message="Coba kata pencarian lain." /></td></tr>
              )}
            </AdminDataTable>
          )
        ) : (
          <div className="admin-table-state">
            {status === "loading" ? <AdminSkeleton rows={5} label="Memuat inventaris" /> : (
              <MissingData
                title={status === "branch-missing" ? "Cabang belum tersedia" : status === "error" ? "Data tidak dapat dimuat" : "Belum ada produk"}
                message={status === "error" ? error : status === "branch-missing" ? "Pilih cabang aktif dari daftar di atas." : isBranch ? "Cabang ini belum memiliki catatan stok untuk produk aktif." : "Belum ada produk aktif di katalog."}
                icon={status === "branch-missing" ? "pin" : status === "error" ? "warning" : "inventory"}
              />
            )}
            {(status === "error" || status === "branch-missing") && <AdminButton onClick={retryInventory}>Coba lagi</AdminButton>}
          </div>
        )}

        {status === "ready" && pageCount > 1 && (
          <div className="admin-pagination">
            <span>Menampilkan {(page - 1) * uiPageSize + 1}–{Math.min(page * uiPageSize, filteredProducts.length)} dari {filteredProducts.length} SKU</span>
            <div>
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Halaman sebelumnya">‹</button>
              <button type="button" disabled aria-current="page">{page}</button>
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label="Halaman berikutnya">›</button>
            </div>
          </div>
        )}
        {!isBranch && status === "ready" && (
          <div className="admin-inventory-footnote">
            <span>0 = stok habis. Belum tercatat = catatan stok tidak ditemukan. Ambang minimum belum tersedia.</span>
            <span>{products.length} SKU · {branches.length} cabang</span>
          </div>
        )}
      </AdminPanel>

      {isBranch && (
        <AdminPanel className="admin-inventory-activity">
          <AdminPanelHeader
            title="Riwayat Penyesuaian"
            description="Waktu, alasan, dan pelaku untuk setiap perubahan."
          />
          {/* BACKEND DATA — riwayat penyesuaian stok. */}
          <MissingData title="Riwayat belum tersedia" message="Aktivitas stok akan tampil saat sumber datanya tersedia." icon="clock" />
        </AdminPanel>
      )}

      {selectedProduct && branch && (
        <InventoryAdjustment
          product={selectedProduct}
          branch={branch}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </main>
  );
}
