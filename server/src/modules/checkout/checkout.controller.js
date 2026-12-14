import { checkoutSchema, formatCheckoutErrors } from "./checkout.validation.js";
import { validateCheckout } from "./checkout.service.js";

export async function validateCheckoutRequest(req, res) {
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

  const { snapshot, issues } = await validateCheckout(result.data);
  if (issues) {
    return res.status(409).json({
      success: false,
      message: "Pesanan belum dapat divalidasi. Periksa keranjang.",
      errors: { issues },
    });
  }
  return res.json({ success: true, data: snapshot });
}
