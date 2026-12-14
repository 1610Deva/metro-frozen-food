import { useContext } from "react";
import { BranchContext } from "./BranchContext";

export function useBranch() {
  const context = useContext(BranchContext);
  if (!context) throw new Error("useBranch harus digunakan di dalam BranchProvider");
  return context;
}
