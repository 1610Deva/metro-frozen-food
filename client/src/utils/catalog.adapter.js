const categoryVisuals = {
  "olahan siap masak": {
    image: "/images/nugget.svg",
    className: "category-nugget",
    description: "Pilihan lauk praktis sehari-hari.",
  },

  "olahan seafood": {
    image: "/images/seafood.svg",
    className: "category-seafood",
    description: "Pilihan olahan boga bahari.",
  },

  "dimsum & siomay": {
    image: null,
    className: "category-bakso",
    description: "Camilan untuk berbagai suasana.",
  },

  "camilan siap masak": {
    image: null,
    className: "category-sosis",
    description: "Praktis untuk dinikmati bersama.",
  },

  "kentang & sayuran": {
    image: "/images/kentang.svg",
    className: "category-bakso",
    description: "Pelengkap hidangan sehari-hari.",
  },

  "camilan kemasan": {
    image: null,
    className: "category-other",
    description: "Pilihan camilan favorit.",
  },

  buah: {
    image: null,
    className: "category-other",
    description: "Jelajahi pilihan produk buah.",
  },
};

const defaultCategoryVisual = {
  image: null,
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
