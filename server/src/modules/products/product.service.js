import prisma from "../../lib/prisma.js";

const sortOptions = {
  name_asc: [{ name: "asc" }, { id: "asc" }],

  name_desc: [{ name: "desc" }, { id: "asc" }],

  price_asc: [{ price: "asc" }, { id: "asc" }],

  price_desc: [{ price: "desc" }, { id: "asc" }],

  newest: [{ createdAt: "desc" }, { id: "asc" }],
};

export const productSelect = {
  id: true,
  sku: true,
  name: true,
  description: true,
  price: true,
  imageUrl: true,
  weightGram: true,
  brand: true,

  category: {
    select: {
      id: true,
      name: true,
    },
  },
};

export async function getAllProducts({
  search,
  categoryId,
  page = 1,
  limit = 12,
  sort = "name_asc",
} = {}) {
  const where = {
    isActive: true,
  };

  // Category filtering
  if (categoryId) {
    where.categoryId = categoryId;
  }

  // Case-insensitive product search
  if (search) {
    const keyword = search.replace(/[\\%_]/g, "\\$&");

    where.OR = [
      {
        name: {
          contains: keyword,
          mode: "insensitive",
        },
      },
      {
        sku: {
          contains: keyword,
          mode: "insensitive",
        },
      },
      {
        brand: {
          contains: keyword,
          mode: "insensitive",
        },
      },
      {
        description: {
          contains: keyword,
          mode: "insensitive",
        },
      },
    ];
  }

  const skip = (page - 1) * limit;

  const [products, total] = await prisma.$transaction(
    [
      prisma.product.findMany({
        where,
        select: productSelect,
        orderBy: sortOptions[sort],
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

  const data = products.map((product) => ({
    ...product,
    price: Number(product.price),
  }));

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

export async function getProductById(id) {
  const product = await prisma.product.findFirst({
    where: {
      id,
      isActive: true,
    },

    select: productSelect,
  });

  if (!product) {
    return null;
  }

  return {
    ...product,
    price: Number(product.price),
  };
}

export async function getProductAvailability(id) {
  const [product, branches] = await prisma.$transaction(
    [
      prisma.product.findFirst({
        where: {
          id,
          isActive: true,
        },
        select: {
          id: true,
        },
      }),

      prisma.branch.findMany({
        where: {
          isActive: true,
        },

        select: {
          id: true,
          code: true,
          name: true,
          address: true,
          latitude: true,
          longitude: true,

          stocks: {
            where: {
              productId: id,
            },
            select: {
              stockQuantity: true,
            },
          },
        },

        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
    ],
    {
      isolationLevel: "RepeatableRead",
    },
  );

  if (!product) {
    return null;
  }

  const availability = branches.map((branch) => {
    const { stocks, ...branchData } = branch;

    const stockQuantity = stocks[0]?.stockQuantity ?? null;

    let stockStatus;

    if (stockQuantity === null) {
      stockStatus = "NOT_CONFIGURED";
    } else if (stockQuantity > 0) {
      stockStatus = "IN_STOCK";
    } else {
      stockStatus = "OUT_OF_STOCK";
    }

    return {
      branch: {
        ...branchData,
        latitude: Number(branchData.latitude),
        longitude: Number(branchData.longitude),
      },

      stockQuantity,
      stockStatus,
      isAvailable: stockStatus === "IN_STOCK",
    };
  });

  return {
    productId: product.id,
    branches: availability,
  };
}
