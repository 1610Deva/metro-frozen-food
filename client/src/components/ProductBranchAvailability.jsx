import { useEffect, useState } from "react";
import { getProductAvailability } from "../services/product.service";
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
};

function isDemoBranch(branch) {
  return branch.code.startsWith("DEMO-");
}

export default function ProductBranchAvailability({ productId, productName }) {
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

        const sortedBranches = [...data.branches].sort(
          (a, b) =>
            Number(isDemoBranch(a.branch)) - Number(isDemoBranch(b.branch)) ||
            a.branch.name.localeCompare(b.branch.name, "id-ID"),
        );

        setAvailability(sortedBranches);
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

  const availableBranches = availability.filter(
    (item) => item.isAvailable,
  ).length;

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
            title="Stok cabang gagal dimuat"
            message={error}
            actionLabel="Coba lagi"
            onAction={retry}
          />
        ) : availability.length === 0 ? (
          <DataState
            status="empty"
            variant="compact"
            title="Belum ada cabang tersedia"
            message="Informasi stok cabang belum tersedia."
          />
        ) : (
          <>
            <p className="detail-branch-summary" role="status">
              Tersedia di <strong>{availableBranches}</strong> dari{" "}
              {availability.length} cabang
            </p>

            <ul className="detail-branch-grid">
              {availability.map((item) => {
                const { branch, stockQuantity, stockStatus } = item;

                const stock = STOCK_STATUS[stockStatus] ?? {
                  label: "Status tidak diketahui",
                  className: "stock-unconfigured",
                };

                const isDemo = isDemoBranch(branch);

                return (
                  <li
                    className="detail-branch-card detail-branch-card--readonly"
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

                    <strong>
                      {branch.name.replace(/\s*\[DEMO\]\s*$/i, "")}
                    </strong>

                    <p className="detail-branch-address">
                      {isDemo ? "Cabang simulasi" : branch.address}
                    </p>

                    <div className="detail-branch-inventory">
                      <span className="detail-branch-quantity">
                        {stockQuantity === null
                          ? "—"
                          : `${stockQuantity.toLocaleString("id-ID")} unit`}
                      </span>

                      <span
                        className={`detail-branch-stock ${stock.className}`}
                      >
                        <i aria-hidden="true" />
                        {stock.label}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {availableBranches === 0 && (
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
    </section>
  );
}
