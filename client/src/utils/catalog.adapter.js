const categoryVisuals = {
  "olahan siap masak": {
    className: "category-nugget",
    description: "Pilihan lauk praktis sehari-hari.",
  },

  "olahan seafood": {
    className: "category-seafood",
    description: "Pilihan olahan boga bahari.",
  },

  "dimsum & siomay": {
    className: "category-bakso",
    description: "Camilan untuk berbagai suasana.",
  },

  "camilan siap masak": {
    className: "category-sosis",
    description: "Praktis untuk dinikmati bersama.",
  },

  "kentang & sayuran": {
    className: "category-bakso",
    description: "Pelengkap hidangan sehari-hari.",
  },

  "camilan kemasan": {
    className: "category-other",
    description: "Pilihan camilan favorit.",
  },

  buah: {
    className: "category-other",
    description: "Jelajahi pilihan produk buah.",
  },
};

const defaultCategoryVisual = {
  className: "category-other",
  description: "Jelajahi pilihan produk lainnya.",
};

export function adaptCategory(category) {
  const normalizedName = category.name.trim().toLocaleLowerCase("id-ID");

  const visual = categoryVisuals[normalizedName] ?? defaultCategoryVisual;

  return {
    ...category,
    ...visual,
  };
}
