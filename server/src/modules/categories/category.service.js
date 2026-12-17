
import prisma from "../../lib/prisma.js";
import { UNCATEGORIZED_ID } from "./system-category.js";

export async function getAllCategories() {
  const categories = await prisma.category.findMany({
    select: {
      id: true,
      name: true,
    },
    orderBy: {
      name: "asc",
    },
  });

  return categories.map((category) => category.id === UNCATEGORIZED_ID ? { ...category, isSystem: true } : category);
}
