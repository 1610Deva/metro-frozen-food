import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

// SYNTHETIC INVENTORY. Never execute against a live operational database.
const codes = ['MTR-001', 'DEMO-001', 'DEMO-002', 'DEMO-003', 'DEMO-004'];
const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const allowed = new Set(['--apply', '--confirm-demo-db']);

function buildPlan(skus) {
  return codes.flatMap((code, b) => skus.map((sku, i) => {
    const bucket = (i + 2 * b) % 10;
    const quantity = bucket === 9 ? null : bucket >= 7 ? 0 : 1 + ((i * 13 + b * 17) % 60);
    return { code, sku, quantity };
  }));
}
function summarize(rows) {
  return { inStock: rows.filter(r => r.quantity > 0).length,
    outOfStock: rows.filter(r => r.quantity === 0).length,
    notConfigured: rows.filter(r => r.quantity === null).length };
}
async function main() {
  if ([...args].some(a => !allowed.has(a))) throw new Error('Unknown command-line option.');
  const { products } = JSON.parse(await readFile(new URL('./data/metro-demo-products.json', import.meta.url), 'utf8'));
  if (!Array.isArray(products) || products.length !== 50 || products.some(p => typeof p.sku !== 'string' || !p.sku.trim())) throw new Error('Expected the original 50-product demo dataset.');
  const skus = products.map(p => p.sku).sort();
  if (new Set(skus.map(s => s.toLowerCase())).size !== 50) throw new Error('Duplicate SKU in source dataset.');
  const plan = buildPlan(skus);
  console.log('SYNTHETIC INVENTORY PLAN (not actual Metro stock)');
  console.table(codes.map(code => ({ code, ...summarize(plan.filter(r => r.code === code)) })));
  console.log('Target on empty inventory:', summarize(plan));
  if (!apply) { console.log('Dry run: no database reads or writes performed.'); return; }
  if (!args.has('--confirm-demo-db')) throw new Error('Verify DATABASE_URL targets an isolated demo database, then add --confirm-demo-db.');
  await import('dotenv/config');
  if (process.env.NODE_ENV?.toLowerCase() === 'production') throw new Error('Demo inventory prohibited in production.');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.');
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const result = await prisma.$transaction(async tx => {
      const branches = await tx.branch.findMany({ where: { code: { in: codes } }, select: { id: true, code: true, name: true, isActive: true } });
      const catalog = await tx.product.findMany({ where: { sku: { in: skus } }, select: { id: true, sku: true, isActive: true } });
      if (branches.length !== codes.length || branches.some(b => !b.isActive || (b.code.startsWith('DEMO-') && !b.name.includes('[DEMO]')))) throw new Error('Expected five active seeded branches, with [DEMO] labels on simulated branches.');
      if (catalog.length !== skus.length || catalog.some(p => !p.isActive)) throw new Error('Expected all 50 original seeded products to exist and be active.');
      const branchIds = branches.map(b => b.id);
      // This is an initial seed, not a restocking tool for an operating store.
      const [orders, batches] = await Promise.all([
        tx.order.count({ where: { branchId: { in: branchIds } } }),
        tx.deliveryBatch.count({ where: { branchId: { in: branchIds } } }),
      ]);
      if (orders || batches) throw new Error('Existing orders or batches found on target branches. Initial demo seeding is blocked.');
      const branchMap = new Map(branches.map(b => [b.code, b.id]));
      const productMap = new Map(catalog.map(p => [p.sku, p.id]));
      const existing = await tx.branchStock.findMany({ where: { branchId: { in: branchIds }, productId: { in: catalog.map(p => p.id) } }, select: { branchId: true, productId: true, stockQuantity: true } });
      const key = (branchId, productId) => `${branchId}:${productId}`;
      const current = new Map(existing.map(s => [key(s.branchId, s.productId), s.stockQuantity]));
      const newStocks = [], movements = [], projected = [];
      let skippedExisting = 0, preservedOutsidePlan = 0;
      for (const { code, sku, quantity } of plan) {
        const branchId = branchMap.get(code), productId = productMap.get(sku);
        const k = key(branchId, productId);
        if (current.has(k)) {
          skippedExisting++;
          if (quantity === null) preservedOutsidePlan++;
          projected.push({ quantity: current.get(k) });
          continue;
        }
        projected.push({ quantity });
        if (quantity === null) continue;
        const id = randomUUID();
        newStocks.push({ id, branchId, productId, stockQuantity: quantity });
        if (quantity > 0) movements.push({ branchStockId: id, movementType: 'RESTOCK', quantityChange: quantity, stockBefore: 0, stockAfter: quantity, reason: 'DEMO: synthetic initial inventory (not actual Metro stock)' });
      }
      if (newStocks.length) await tx.branchStock.createMany({ data: newStocks });
      if (movements.length) await tx.stockMovement.createMany({ data: movements });
      return { createdStockRecords: newStocks.length, createdMovements: movements.length, skippedExisting, preservedOutsidePlan, actualTargetPairsAfterSeed: summarize(projected) };
    }, { isolationLevel: 'Serializable', maxWait: 10000, timeout: 60000 });
    console.log('Inventory seeding completed:', result);
    console.log('No existing stock quantities were overwritten. No orders or batches created.');
  } finally { await prisma.$disconnect(); }
}
try { await main(); } catch (error) { console.error('Inventory seeding failed:', error.message); process.exitCode = 1; }
