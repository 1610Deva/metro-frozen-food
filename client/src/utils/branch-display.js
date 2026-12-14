export function isDemoBranch(branch) {
  return branch.code.startsWith("DEMO-");
}

export function branchName(branch) {
  return branch.name.replace(/\s*\[DEMO\]\s*$/i, "");
}

export function branchLabel(branch) {
  return isDemoBranch(branch) ? `${branchName(branch)} (Demo)` : branchName(branch);
}

export function compareBranches(first, second) {
  return (
    Number(isDemoBranch(first)) - Number(isDemoBranch(second)) ||
    branchName(first).localeCompare(branchName(second), "id-ID")
  );
}
