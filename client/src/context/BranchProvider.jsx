import { useEffect, useState } from "react";
import { getBranches } from "../services/branch.service";
import { compareBranches } from "../utils/branch-display";
import { BranchCommitContext, BranchContext } from "./BranchContext";
import { useAuth } from "./useAuth";

const STORAGE_KEY = "metro-food-selected-branch-v1";
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function readBranchPreference() {
  try {
    const storedId = window.localStorage.getItem(STORAGE_KEY);
    return storedId && UUID_PATTERN.test(storedId) ? storedId.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function BranchProvider({ children }) {
  const { sessionKey } = useAuth();
  const [branchState, setBranchState] = useState(() => ({
    branches: [],
    branchStatus: "loading",
    branchError: "",
    selectionNotice: "",
    preferredBranchId: readBranchPreference(),
  }));
  const [requestVersion, setRequestVersion] = useState(0);

  const {
    branches, branchStatus, branchError, selectionNotice, preferredBranchId,
  } = branchState;
  const selectedBranch = branches.find(({ id }) => id === preferredBranchId) ?? null;

  useEffect(() => {
    const controller = new AbortController();

    async function loadBranches() {
      try {
        const data = await getBranches({ signal: controller.signal });
        if (controller.signal.aborted) return;
        if (
          !Array.isArray(data) ||
          data.some((branch) =>
            typeof branch?.id !== "string" || !UUID_PATTERN.test(branch.id) ||
            typeof branch.name !== "string" || typeof branch.code !== "string",
          )
        ) {
          throw new Error("Daftar cabang tidak dapat dibaca.");
        }

        const activeBranches = [...data].sort(compareBranches);
        setBranchState((current) => {
          const preferenceUnavailable = current.preferredBranchId &&
            !activeBranches.some(({ id }) => id === current.preferredBranchId);

          return {
            branches: activeBranches,
            branchStatus: activeBranches.length ? "success" : "empty",
            branchError: "",
            preferredBranchId: preferenceUnavailable ? null : current.preferredBranchId,
            selectionNotice: preferenceUnavailable
              ? "Cabang pilihan sebelumnya sudah tidak aktif. Silakan pilih cabang lain."
              : current.selectionNotice,
          };
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setBranchState((current) => ({
          ...current,
          branches: [],
          branchStatus: "error",
          branchError: error.message || "Gagal memuat daftar cabang.",
        }));
      }
    }

    loadBranches();
    return () => controller.abort();
  }, [requestVersion]);

  useEffect(() => {
    try {
      const storage = window.localStorage;
      if (branchStatus === "success" || branchStatus === "empty") {
        if (preferredBranchId) storage.setItem(STORAGE_KEY, preferredBranchId);
        else storage.removeItem(STORAGE_KEY);
      } else {
        const storedId = storage.getItem(STORAGE_KEY);
        if (storedId !== null && !UUID_PATTERN.test(storedId)) {
          storage.removeItem(STORAGE_KEY);
        }
      }
    } catch {
      // Pilihan tetap dapat dipakai selama aplikasi terbuka.
    }
  }, [branchStatus, preferredBranchId]);

  function retryBranches() {
    setBranchState((current) => ({
      ...current,
      branches: [],
      branchStatus: "loading",
      branchError: "",
    }));
    setRequestVersion((version) => version + 1);
  }

  function confirmBranch(branchId) {
    if (!branches.some(({ id }) => id === branchId)) return false;

    setBranchState((current) => ({
      ...current,
      preferredBranchId: branchId,
      selectionNotice: "",
    }));
    return true;
  }

  return (
    <BranchCommitContext.Provider value={confirmBranch}>
      <BranchLocationProvider
        key={sessionKey}
        value={{
          branches,
          branchStatus,
          branchError,
          selectedBranch,
          selectionNotice,
          hasUnverifiedPreference: Boolean(preferredBranchId && !selectedBranch),
          retryBranches,
        }}
      >
        {children}
      </BranchLocationProvider>
    </BranchCommitContext.Provider>
  );
}

function BranchLocationProvider({ value, children }) {
  const [customerLocation, setCustomerLocation] = useState({ area: "", coordinates: null });
  return (
    <BranchContext.Provider
      value={{
        ...value,
        customerLocation,
        setCustomerLocation,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
}
