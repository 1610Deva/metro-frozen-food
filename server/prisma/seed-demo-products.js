import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

async function main() {
  const { products } = JSON.parse(
    await readFile(new URL("./data/metro-demo-products.json", import.meta.url), "utf8")
  );

  if (!Array.isArray(products) || products.length !== 50) {
    throw new Error("Expected exactly 50 demo products.");
  }

  const skus = new Set();
  for (const product of products) {
    const { sku, name, category, price, weightGram, sourcePrices } = product;

    if (
      typeof sku !== "string" || !sku.trim() || sku.length > 50 ||
      typeof name !== "string" || !name.trim() || name.length > 150 ||
      typeof category !== "string" || !category.trim() || category.length > 100 ||
      !Number.isSafeInteger(price) || price <= 0 || price > 9999999999 ||
      !Array.isArray(sourcePrices) || !sourcePrices.includes(price) ||
      (weightGram !== null &&
        (!Number.isSafeInteger(weightGram) || weightGram <= 0 ||
          weightGram > 2147483647)) ||
      skus.has(sku.toLowerCase())
    ) {
      throw new Error(`Invalid or duplicate product: ${sku}`);
    }
    skus.add(sku.toLowerCase());
  }

  const categories = [...new Set(products.map((product) => product.category))];
  if (categories.length !== 7) {
    throw new Error("Expected exactly 7 categories.");
  }

  console.log(`Validated: ${products.length} products, ${categories.length} categories.`);
  if (!apply) {
    console.log("Dry run: JSON validated. No database reads or writes performed.");
    console.log("Confirm DATABASE_URL points to the intended demo database before --apply.");
    return;
  }

  const result = await prisma.$transaction(async (tx) => {
    let createdCategories = 0;
    let createdProducts = 0;
    let skippedProducts = 0;

    const categoryIds = new Map();
    for (const name of categories) {
      let category = await tx.category.findUnique({ where: { name } });

      if (!category) {
        category = await tx.category.create({ data: { name } });
        createdCategories++;
      }
      categoryIds.set(name, category.id);
    }

    for (const product of products) {
      const { sku, name, category, price, weightGram } = product;

      const existing = await tx.product.findUnique({
        where: { sku },
        select: { id: true, name: true, categoryId: true },
      });

      if (existing) {
        if (existing.name !== name ||
            existing.categoryId !== categoryIds.get(category)) {
          throw new Error(`Existing SKU conflict: ${sku}. Review before importing.`);
        }
        skippedProducts++;
        continue;
      }

      // Do not silently duplicate a product already present under another SKU.
      const collision = await tx.product.findFirst({
        where: {
          OR: [
            { sku: { equals: sku, mode: "insensitive" } },
            { name: { equals: name, mode: "insensitive" } },
          ],
        },
        select: { sku: true },
      });

      if (collision) {
        throw new Error(`Possible duplicate: ${sku} vs ${collision.sku}. Review mapping.`);
      }

      await tx.product.create({
        data: {
          sku,
          name,
          categoryId: categoryIds.get(category),
          price,
          weightGram,
          isActive: true,
        },
      });
      createdProducts++;
    }

    return { createdCategories, createdProducts, skippedProducts };
  }, { maxWait: 10000, timeout: 120000 });

  console.log("Demo catalog seeding completed:", result);
  console.log("No branch, branch stock, user or order records were created or modified.");
}

try {
  await main();
} catch (error) {
  console.error("Demo catalog seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
