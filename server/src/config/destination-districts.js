export function destinationDistricts(env = process.env) {
  if (!env.METRO_KECAMATAN_TUJUAN) return { unavailable: "MISSING_CONFIGURATION" };
  let districts;
  try {
    districts = JSON.parse(env.METRO_KECAMATAN_TUJUAN);
  } catch {
    return { unavailable: "INVALID_CONFIGURATION" };
  }
  if (!Array.isArray(districts) || !districts.length ||
    districts.some((district) => typeof district !== "string" || !district.trim() || district !== district.trim() || district.length > 80) ||
    new Set(districts.map((district) => district.toLocaleLowerCase("id-ID"))).size !== districts.length) {
    return { unavailable: "INVALID_CONFIGURATION" };
  }
  return { districts };
}

export function checkDestinationDistrict(input, env = process.env) {
  if (input.fulfillmentMethod === "SELF_PICKUP" || !input.deliveryArea) return {};
  const result = destinationDistricts(env);
  if (result.unavailable) return result;
  return result.districts.includes(input.deliveryArea)
    ? {}
    : { fields: { deliveryArea: "Pilih kecamatan tujuan dari daftar yang tersedia." } };
}
