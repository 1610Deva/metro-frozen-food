import prisma from "../../lib/prisma.js";
import { productSelect } from "../products/product.service.js";

const branchSelect = {
  id: true,
  code: true,
  name: true,
  address: true,
  latitude: true,
  longitude: true,
};

function serializeBranch(branch) {
  return {
    ...branch,
    latitude: Number(branch.latitude),
    longitude: Number(branch.longitude),
  };
}

export async function getAllBranches() {
  const branches = await prisma.branch.findMany({
    where: {
      isActive: true,
    },

    select: branchSelect,

    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  return branches.map(serializeBranch);
}

export async function getBranchById(id) {
  const branch = await prisma.branch.findFirst({
    where: {
      id,
      isActive: true,
    },

    select: branchSelect,
  });

  if (!branch) {
    return null;
  }

  return serializeBranch(branch);
}

export async function getBranchInventory(id, { page = 1, limit = 12 } = {}) {
  const where = {
    isActive: true,

    stocks: {
      some: {
        branchId: id,
      },
    },
  };

  const skip = (page - 1) * limit;

  const [branch, products, total] = await prisma.$transaction(
    [
      prisma.branch.findFirst({
        where: {
          id,
          isActive: true,
        },

        select: {
          id: true,
        },
      }),

      prisma.product.findMany({
        where,

        select: {
          ...productSelect,

          stocks: {
            where: {
              branchId: id,
            },

            select: {
              stockQuantity: true,
            },
          },
        },

        orderBy: [{ name: "asc" }, { id: "asc" }],

        skip,
        take: limit,
      }),

      prisma.product.count({
        where,
      }),
    ],

    {
      isolationLevel: "RepeatableRead",
    },
  );

  if (!branch) {
    return null;
  }

  const data = products.map((product) => {
    const { stocks, ...productData } = product;

    const stockQuantity = stocks[0].stockQuantity;

    return {
      ...productData,

      price: Number(productData.price),

      stockQuantity,

      stockStatus: stockQuantity > 0 ? "IN_STOCK" : "OUT_OF_STOCK",

      isAvailable: stockQuantity > 0,
    };
  });

  return {
    data,

    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
