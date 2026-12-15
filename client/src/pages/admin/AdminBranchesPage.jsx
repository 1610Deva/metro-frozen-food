import { useEffect, useMemo, useState } from "react";
import Icon from "../../components/Icon";
import { getBranches } from "../../services/branch.service";
import { branchLabel } from "../../utils/branch-display";
import {
  AdminButton,
  AdminDataTable,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanel,
  AdminPanelHeader,
  AdminSkeleton,
  AdminStatus,
} from "./AdminUi";

const branchColumns = ["KODE", "NAMA CABANG", "ALAMAT", "STATUS", "AKSI"];

function BranchMetric({ label, value, hint, variant = "default", loading = false }) {
  return (
    <article className={`admin-branch-metric admin-branch-metric--${variant}`}>
      <span>{label}</span>
      {loading ? <AdminSkeleton rows={1} label={`Memuat ${label}`} /> : <strong>{value}</strong>}
      <small>{hint}</small>
    </article>
  );
}

function BranchRows({ branches }) {
  return branches.map((branch) => (
    <tr key={branch.id}>
      <td><strong className="admin-branch-code">{branch.code}</strong></td>
      <td><strong>{branchLabel(branch)}</strong></td>
      <td>{branch.address || "Alamat belum tersedia"}</td>
      <td>
        <AdminStatus variant="success">Aktif</AdminStatus>
      </td>
      <td>
        {/* BACKEND ACTION — edit menunggu kontrak endpoint dan validasi dari backend. */}
        <button
          className="admin-branch-edit"
          type="button"
          disabled
          title="API untuk mengubah cabang belum tersedia"
          aria-label={`Edit ${branchLabel(branch)}`}
        >
          Edit
        </button>
      </td>
    </tr>
  ));
}

export default function AdminBranchesPage() {
  const [branches, setBranches] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadBranches() {
      try {
        // BACKEND DATA — GET /branches; UI membaca id, code, name, dan address.
        const data = await getBranches({ signal: controller.signal });
        if (!active) return;
        if (
          !Array.isArray(data) ||
          data.some((branch) =>
            typeof branch?.id !== "string" ||
            typeof branch.name !== "string" ||
            typeof branch.code !== "string",
          )
        ) {
          throw new Error("Daftar cabang tidak dapat dibaca.");
        }

        setBranches(data);
        setStatus(data.length ? "ready" : "empty");
      } catch {
        if (!active || controller.signal.aborted) return;

        setError("Daftar cabang aktif gagal dimuat.");
        setStatus("error");
      }
    }

    loadBranches();

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestVersion]);

  const filteredBranches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    if (!term) return branches;

    return branches.filter((branch) =>
      [branch.code, branchLabel(branch), branch.address]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase("id-ID").includes(term)),
    );
  }, [branches, query]);

  function retryBranches() {
    setStatus("loading");
    setError("");
    setRequestVersion((version) => version + 1);
  }

  return (
    <main className="admin-page admin-branches-page">
      <AdminPageHeader
        eyebrow="06 / DASHBOARD ADMIN"
        title="Manajemen Cabang"
        description="Tinjau lokasi dan informasi cabang aktif Metro."
        action={(
          <div className="admin-branch-page__action-wrap">
            {/* BACKEND ACTION — tambah menunggu kontrak endpoint, field request, dan validasi. */}
            <AdminButton
              variant="primary"
              disabled
              title="API untuk menambahkan cabang belum tersedia"
              aria-describedby="admin-branch-action-note"
            >
              <Icon name="plus" size={17} />
              Tambah Cabang
            </AdminButton>
            <span id="admin-branch-action-note">
              Aksi tambah dan edit menunggu API tersedia.
            </span>
          </div>
        )}
      />

      <section className="admin-branch-metrics" aria-label="Ringkasan cabang">
        <BranchMetric
          label="Cabang Aktif"
          loading={status === "loading"}
          value={status === "ready" || status === "empty" ? branches.length : "—"}
          hint="Daftar publik hanya memuat cabang aktif"
          variant="active"
        />
        <BranchMetric
          label="Total Cabang Terkonfigurasi"
          value="—"
          hint="Daftar ini belum mencakup cabang nonaktif"
          variant="inactive"
        />
      </section>

      <AdminPanel className="admin-table-panel admin-branches-panel">
        <AdminPanelHeader
          title="Daftar Cabang"
          description="Cari cabang berdasarkan kode, nama, atau alamat."
          action={(
            <AdminStatus>
              {status === "ready" || status === "empty" ? `${branches.length} cabang aktif` : "Cabang aktif"}
            </AdminStatus>
          )}
        />

        <div className="admin-table-toolbar admin-branches-toolbar">
          <label className="admin-search">
            <span className="admin-search__icon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Cari cabang"
              placeholder="Cari cabang..."
              disabled={status !== "ready"}
            />
          </label>
        </div>

        {/* BACKEND DATA — pemetaan kolom Kode, Nama Cabang, dan Alamat dari GET /branches. */}
        <AdminDataTable columns={branchColumns} className="admin-branch-table" label="Daftar cabang aktif" busy={status === "loading"}>
          {status === "loading" && (
            <tr>
              <td className="admin-table__empty" colSpan={branchColumns.length}>
                <AdminSkeleton label="Memuat daftar cabang" />
              </td>
            </tr>
          )}
          {status === "error" && (
            <tr>
              <td className="admin-table__empty" colSpan={branchColumns.length}>
                <AdminEmptyState
                  title="Daftar cabang gagal dimuat"
                  message={error}
                  icon="warning"
                  action={<AdminButton onClick={retryBranches}>Coba lagi</AdminButton>}
                />
              </td>
            </tr>
          )}
          {status === "empty" && (
            <tr>
              <td className="admin-table__empty" colSpan={branchColumns.length}>
                <AdminEmptyState
                  title="Belum ada cabang aktif"
                  message="Sistem tidak mengembalikan cabang aktif."
                  icon="pin"
                />
              </td>
            </tr>
          )}
          {status === "ready" && filteredBranches.length > 0 && (
            <BranchRows branches={filteredBranches} />
          )}
          {status === "ready" && filteredBranches.length === 0 && (
            <tr>
              <td className="admin-table__empty" colSpan={branchColumns.length}>
                <AdminEmptyState
                  title="Cabang tidak ditemukan"
                  message="Coba kata pencarian lain."
                  icon="search"
                />
              </td>
            </tr>
          )}
        </AdminDataTable>
      </AdminPanel>
    </main>
  );
}
