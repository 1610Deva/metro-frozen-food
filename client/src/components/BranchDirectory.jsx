import { useBranch } from "../context/useBranch";
import { branchName, isDemoBranch } from "../utils/branch-display";
import Icon from "./Icon";
import DataState from "./DataState";

function displayName(branch) {
  const name = branchName(branch).trim();
  return name.replace(/^Metro Frozen Food\b\s*[-–—:]?\s*/i, "") || name;
}

export default function BranchDirectory() {
  const { branches, branchStatus, branchError, retryBranches } = useBranch();
  const operating = branches.filter(branch => !isDemoBranch(branch));
  const simulations = branches.filter(isDemoBranch);

  return (
    <div className="branch-directory">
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
          {operating.length > 0 && <div className="branch-directory-operating">
            <h4>Cabang yang beroperasi</h4>
            <ul className="branch-directory-list">
              {operating.map(branch => <li key={branch.id}>
                <Icon name="store" size={16} />
                <span>{displayName(branch)}</span>
              </li>)}
            </ul>
          </div>}
          {simulations.length > 0 && <div>
            <h4>Cabang simulasi</h4>
            <ul className="branch-directory-list branch-directory-list--simulation">
              {simulations.map(branch => <li key={branch.id}>{displayName(branch)}</li>)}
            </ul>
            <p className="branch-directory-note">Cabang simulasi bukan lokasi toko yang beroperasi.</p>
          </div>}
        </>
      )}
    </div>
  );
}
