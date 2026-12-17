import { checkoutSchema, formatCheckoutErrors } from "./checkout.validation.js";
import { validateCheckout } from "./checkout.service.js";
import { buildShippingQuote } from "./shipping-quote.service.js";
import { checkDestinationDistrict, destinationDistricts } from "../../config/destination-districts.js";

export function districtListRequest(req, res) {
  const { districts } = destinationDistricts();
  if (!districts) return res.status(503).json({ success: false, message: "Daftar kecamatan belum tersedia." });
  return res.json({ success: true, data: { districts } });
}

async function checkoutRequest(req, res, includeQuote) {
  if (req.is("application/json") === false) {
    return res.status(415).json({ success: false, message: "Gunakan Content-Type application/json." });
  }
  const result = checkoutSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: "Periksa data pesanan.",
      errors: { fields: formatCheckoutErrors(result.error) },
    });
  }

  const district = checkDestinationDistrict(result.data);
  if (district.unavailable) {
    return res.status(503).json({ success: false, message: "Daftar kecamatan belum tersedia." });
  }
  if (district.fields) {
    return res.status(400).json({ success: false, message: "Periksa data pesanan.", errors: { fields: district.fields } });
  }

  const validated = await validateCheckout(result.data);
  const { snapshot, issues, unavailable } = includeQuote && validated.snapshot
    ? buildShippingQuote(result.data, validated.snapshot)
    : validated;
  if (issues) {
    return res.status(409).json({
      success: false,
      message: "Pesanan belum dapat divalidasi. Periksa keranjang.",
      errors: { issues },
    });
  }
  if (unavailable) {
    return res.status(503).json({
      success: false,
      message: "Tarif pengiriman belum tersedia. Pilih Ambil di Toko atau coba lagi setelah tarif tersedia.",
      errors: { shippingPolicy: unavailable },
    });
  }
  return res.json({ success: true, data: snapshot });
}

export function validateCheckoutRequest(req, res) {
  return checkoutRequest(req, res, false);
}

export function quoteCheckoutRequest(req, res) {
  return checkoutRequest(req, res, true);
}
