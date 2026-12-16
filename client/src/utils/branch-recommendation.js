export function referencePoint(selected, geolocation) {
  if (selected) return Promise.resolve(selected);
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error("Lokasi perangkat tidak tersedia. Pilih area atau cabang secara manual."));
    if (!geolocation) return failed();
    geolocation.getCurrentPosition(({ coords }) => resolve(coords), failed, { timeout: 10000 });
  });
}

export function recommendationRequest(cartItems, method, { latitude, longitude }) {
  return {
    latitude, longitude, method: method.toLowerCase(),
    items: cartItems.map(({ productId, quantity }) => ({ product_id: productId, quantity })),
  };
}

// Match the active web catalog by ID, never by name or proximity.
export function recommendedBranch(result, branches) {
  if (!result.branches.some(row => branches.some(branch => branch.id === row.id))) {
    throw new Error("Data cabang belum sesuai dengan katalog toko. Silakan pilih cabang secara manual.");
  }
  if (!result.recommended) return null;
  const branch = branches.find(item => item.id === result.recommended.id);
  if (!branch) throw new Error("Cabang rekomendasi sudah tidak tersedia. Silakan pilih cabang secara manual.");
  return branch;
}
