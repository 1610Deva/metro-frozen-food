import { useBranch } from "../context/useBranch";
import { branchName, isDemoBranch } from "../utils/branch-display";
import Icon from "./Icon";
import DataState from "./DataState";

export default function BranchDirectory() {
  const { branches, branchStatus, branchError, retryBranches } = useBranch();

  return (
    <div className="branch-directory">
      <h4>Cabang Metro</h4>

      {branchStatus === "loading" ? (
        <DataState
          status="loading"
          variant="compact"
          count={5}
          title="Memuat daftar cabang..."
        />
      ) : branchStatus === "error" ? (
        <DataState
          status="error"
          variant="compact"
          title="Cabang gagal dimuat"
          message={branchError}
          actionLabel="Coba lagi"
          onAction={retryBranches}
        />
      ) : branchStatus === "empty" ? (
        <DataState
          status="empty"
          variant="compact"
          title="Belum ada cabang tersedia"
          actionLabel="Coba lagi"
            onAction={retryBranches}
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
                    <span>{branchName(branch)}</span>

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
