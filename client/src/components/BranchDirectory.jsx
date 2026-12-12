import { useEffect, useState } from "react";
import { getBranches } from "../services/branch.service";
import Icon from "./Icon";
import DataState from "./DataState";

function isDemoBranch(branch) {
  return branch.code.startsWith("DEMO-");
}

export default function BranchDirectory() {
  const [branches, setBranches] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadBranches() {
      try {
        const data = await getBranches({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const sortedBranches = [...data].sort(
          (a, b) =>
            Number(isDemoBranch(a)) - Number(isDemoBranch(b)) ||
            a.name.localeCompare(b.name, "id-ID"),
        );

        setBranches(sortedBranches);
        setStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setError(error.message || "Gagal memuat daftar cabang.");

        setStatus("error");
      }
    }

    loadBranches();

    return () => controller.abort();
  }, [requestVersion]);

  function retry() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  return (
    <div className="branch-directory">
      <h4>Cabang Metro</h4>

      {status === "loading" ? (
        <DataState
          status="loading"
          variant="compact"
          count={5}
          title="Memuat daftar cabang..."
        />
      ) : status === "error" ? (
        <DataState
          status="error"
          variant="compact"
          title="Cabang gagal dimuat"
          message={error}
          actionLabel="Coba lagi"
          onAction={retry}
        />
      ) : branches.length === 0 ? (
        <DataState
          status="empty"
          variant="compact"
          title="Belum ada cabang tersedia"
          message="Silakan kembali lagi nanti."
        />
      ) : (
        <>
          <ul className="branch-directory-list">
            {branches.map((branch) => {
              const isDemo = isDemoBranch(branch);

              return (
                <li key={branch.id}>
                  <Icon name="store" size={14} />

                  <div>
                    <span>{branch.name.replace(/\s*\[DEMO\]\s*$/i, "")}</span>

                    {isDemo && <small>Cabang simulasi</small>}
                  </div>
                </li>
              );
            })}
          </ul>

          {branches.some(isDemoBranch) && (
            <p className="branch-directory-note">
              Cabang simulasi bukan lokasi toko yang beroperasi.
            </p>
          )}
        </>
      )}
    </div>
  );
}
