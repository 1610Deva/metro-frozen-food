import { readFile } from "node:fs/promises";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const dummyOnly = args.has("--dummy-only");
const allowed = new Set(["--apply", "--dummy-only", "--confirm-demo-db"]);

function validateBranch(branch, demo) {
  const { code, name, address, latitude, longitude } = branch;
  if (typeof code !== "string" || !code.trim() || code.length > 30 ||
      typeof name !== "string" || !name.trim() || name.length > 150 ||
      typeof address !== "string" || !address.trim() ||
      typeof latitude !== "number" || !Number.isFinite(latitude) ||
      latitude < -90 || latitude > 90 ||
      typeof longitude !== "number" || !Number.isFinite(longitude) ||
      longitude < -180 || longitude > 180 ||
      (demo && (!code.startsWith("DEMO-") || !name.includes("[DEMO]"))) ||
      (!demo && code.startsWith("DEMO-"))) {
    throw new Error(`Invalid branch data: ${code}. Check required fields and coordinates.`);
  }
}

async function main() {
  if ([...args].some((arg) => !allowed.has(arg))) {
    throw new Error("Unknown command-line option.");
  }
  const { mainBranch, demoBranches } = JSON.parse(await readFile(
    new URL("./data/metro-demo-branches.json", import.meta.url), "utf8"
  ));
  if (!Array.isArray(demoBranches) || demoBranches.length !== 4) {
    throw new Error("Expected exactly four demo branches.");
  }
  const branches = dummyOnly ? demoBranches : [mainBranch, ...demoBranches];
  const codes = new Set();
  for (const branch of branches) {
    validateBranch(branch, branch !== mainBranch);
    const key = branch.code.toLowerCase();
    if (codes.has(key)) throw new Error(`Duplicate branch code: ${branch.code}`);
    codes.add(key);
  }
  console.log(`Validated: ${branches.length} branches (${demoBranches.length} simulated).`);
  if (!apply) {
    console.log("Dry run: no database reads or writes performed.");
    return;
  }
  if (!args.has("--confirm-demo-db")) {
    throw new Error("Verify DATABASE_URL targets an isolated development/demo database, then add --confirm-demo-db.");
  }
  await import("dotenv/config");
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo branch seeding is prohibited when NODE_ENV=production.");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing.");
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const result = await prisma.$transaction(async (tx) => {
      let created = 0;
      let skipped = 0;
      for (const branch of branches) {
        const { code, name, address, latitude, longitude } = branch;
        const existing = await tx.branch.findUnique({ where: { code } });
        if (existing) {
          if (existing.name !== name || existing.address !== address ||
              Number(existing.latitude) !== latitude || Number(existing.longitude) !== longitude) {
            throw new Error(`Branch code conflict or edited data: ${code}. Review manually; no overwrite performed.`);
          }
          skipped++;
          continue;
        }
        const collision = await tx.branch.findFirst({
          where: { OR: [
            { code: { equals: code, mode: "insensitive" } },
            { name: { equals: name, mode: "insensitive" } },
            { address: { equals: address, mode: "insensitive" } }
          ] }, select: { code: true }
        });
        if (collision) throw new Error(`Possible duplicate branch: ${code} vs ${collision.code}. Review manually.`);
        await tx.branch.create({ data: { code, name, address, latitude, longitude, isActive: true } });
        created++;
      }
      return { created, skipped };
    }, { maxWait: 10000, timeout: 60000 });
    console.log("Branch seeding completed:", result);
    console.log("No products, inventory, orders or batches created or modified.");
  } finally {
    await prisma.$disconnect();
  }
}

try {
  await main();
} catch (error) {
  console.error("Branch seeding failed:", error.message);
  process.exitCode = 1;
}
