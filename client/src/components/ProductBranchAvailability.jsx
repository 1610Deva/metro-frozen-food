import { useEffect, useState } from "react";
import { useBranch } from "../context/useBranch";
import { getProductAvailability } from "../services/product.service";
import { branchLabel, branchName, compareBranches, isDemoBranch } from "../utils/branch-display";
import BranchSelectionDialog from "./BranchSelectionDialog";
import DataState from "./DataState";
import Icon from "./Icon";

const STOCK_STATUS = {
  IN_STOCK: {
    label: "Stok tersedia",
    className: "stock-available",
  },
  OUT_OF_STOCK: {
    label: "Stok habis",
    className: "stock-out",
  },
  NOT_CONFIGURED: {
    label: "Belum dikonfigurasi",
    className: "stock-unconfigured",
  },
  UNKNOWN: {
    label: "Stok belum diketahui",
    className: "stock-unknown",
  },
};

export default function ProductBranchAvailability({ productId, productName }) {
  const { branches, branchStatus, selectedBranch } = useBranch();
  const [dialog, setDialog] = useState(null);
  const [availability, setAvailability] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadAvailability() {
      try {
        const data = await getProductAvailability(productId, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (!Array.isArray(data?.branches)) {
          throw new Error("Informasi stok cabang tidak dapat dibaca.");
        }
        setAvailability([...data.branches].sort((a, b) => compareBranches(a.branch, b.branch)));
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setError(error.message || "Gagal memuat ketersediaan stok.");

        setStatus("error");
      }
    }

    loadAvailability();

    return () => controller.abort();
  }, [productId, requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  const stockByBranch = new Map(availability.map((item) => [item.branch.id, item]));
  const hasActiveList = branchStatus === "success" || branchStatus === "empty";
  const displayedBranches = hasActiveList
    ? branches.map((branch) => ({ ...stockByBranch.get(branch.id), branch }))
    : availability;
  const availableBranches = displayedBranches.filter(
    ({ stockStatus, isAvailable }) => stockStatus === "IN_STOCK" && isAvailable,
  );
  const hasUnknownStock = displayedBranches.some(
    ({ stockStatus }) =>
      stockStatus === "UNKNOWN" || !Object.hasOwn(STOCK_STATUS, stockStatus),
  );
  const alternatives = selectedBranch
    ? availableBranches.filter(({ branch }) => branch.id !== selectedBranch.id)
    : [];

  function openDialog(event, initialBranchId) {
    setDialog({ initialBranchId, trigger: event.currentTarget });
  }

  return (
    <section
      className="detail-branches detail-branches--dynamic"
      aria-labelledby="branch-section-title"
    >
      <p className="eyebrow">Informasi Cabang</p>

      <h2 id="branch-section-title">Ketersediaan Stok Cabang</h2>

      <p className="detail-branches-intro">
        Periksa ketersediaan {productName} pada setiap cabang Metro.
      </p>

      <div className="detail-branch-controls">
        <p className="detail-branch-summary" role="status">
          Cabang pilihan: <strong>{selectedBranch ? branchLabel(selectedBranch) : "Belum dipilih"}</strong>
        </p>
        <button
          type="button"
          className="button button-secondary"
          aria-haspopup="dialog"
          onClick={(event) => openDialog(event)}
        >
          Atur cabang
        </button>
      </div>

      <div className="detail-branch-content">
        {status === "loading" ? (
          <DataState
            status="loading"
            variant="compact"
            count={5}
            title="Memuat ketersediaan stok..."
          />
        ) : status === "error" ? (
          <DataState
            status="error"
            variant="compact"
            title="Stok cabang belum diketahui"
            message={error}
            actionLabel="Coba lagi"
            onAction={retry}
          />
        ) : displayedBranches.length === 0 ? (
          <DataState
            status="empty"
            variant="compact"
            title="Belum ada cabang tersedia"
            message="Informasi stok cabang belum tersedia."
          />
        ) : (
          <>
            {(availableBranches.length > 0 || hasUnknownStock) && (
              <p className="detail-branch-summary" role="status">
                {availableBranches.length > 0 && (
                  <>Stok tersedia di <strong>{availableBranches.length}</strong> cabang.</>
                )}
                {hasUnknownStock && " Ada cabang dengan status stok yang belum diketahui."}
              </p>
            )}

            <ul className="detail-branch-grid">
              {displayedBranches.map(({ branch, stockQuantity, stockStatus }) => {
                const stock = Object.hasOwn(STOCK_STATUS, stockStatus)
                  ? STOCK_STATUS[stockStatus]
                  : STOCK_STATUS.UNKNOWN;
                const isDemo = isDemoBranch(branch);
                const isSelected = branch.id === selectedBranch?.id;

                return (
                  <li
                    className={`detail-branch-card detail-branch-card--inventory${isSelected ? " branch-selected" : ""}`}
                    key={branch.id}
                  >
                    <div className="detail-branch-top">
                      <span className="detail-branch-icon">
                        <Icon name="pin" size={23} />
                      </span>

                      {isDemo && (
                        <span className="detail-branch-demo">Demo</span>
                      )}
                    </div>

                    <strong>{branchName(branch)}</strong>
                    {isSelected && <span className="detail-branch-selected-label">Cabang pilihan</span>}

                    <p className="detail-branch-address">
                      {isDemo ? "Cabang simulasi" : branch.address}
                    </p>

                    <div className="detail-branch-inventory">
                      <span className="detail-branch-quantity">
                        {stock !== STOCK_STATUS.UNKNOWN && Number.isInteger(stockQuantity)
                          ? `${stockQuantity.toLocaleString("id-ID")} unit`
                          : "—"}
                      </span>

                      <span
                        className={`detail-branch-stock ${stock.className}`}
                      >
                        <i aria-hidden="true" />
                        {stock.label}
                      </span>
                    </div>

                    {branchStatus === "success" && (
                      <button
                        type="button"
                        className="button button-secondary detail-branch-choose"
                        aria-haspopup="dialog"
                        aria-label={isSelected ? "Atur pilihan cabang" : `Pilih cabang ${branchLabel(branch)}`}
                        onClick={(event) => openDialog(event, branch.id)}
                      >
                        {isSelected ? "Atur pilihan" : "Pilih cabang"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            {alternatives.length > 0 && (
              <p className="detail-branch-summary">
                Alternatif dengan stok tersedia: {alternatives.map(({ branch }) => branchLabel(branch)).join(", ")}.
              </p>
            )}

            {availableBranches.length === 0 && !hasUnknownStock && (
              <p className="detail-branch-unavailable" role="status">
                Belum ada cabang dengan stok tersedia untuk produk ini.
              </p>
            )}
          </>
        )}
      </div>

      <p className="detail-branch-footnote">
        Data stok masih merupakan simulasi pengembangan. Cabang berlabel Demo
        bukan lokasi toko yang beroperasi.
      </p>

      {dialog && (
        <BranchSelectionDialog {...dialog} onDismiss={() => setDialog(null)} />
      )}
    </section>
  );
}
