import * as productService from "./product.service.js";
import {
  productQuerySchema,
  productIdSchema,
  formatProductErrors,
} from "./product.validation.js";

export async function getProducts(req, res) {
  const parsed = productQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Query parameter tidak valid.",
      errors: formatProductErrors(parsed.error),
    });
  }

  const result = await productService.getAllProducts(parsed.data);

  return res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
}

export async function getProductDetail(req, res) {
  const parsed = productIdSchema.safeParse(req.params);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Parameter tidak valid.",
      errors: formatProductErrors(parsed.error),
    });
  }

  const { id } = parsed.data;

  const product = await productService.getProductById(id);

  if (!product) {
    return res.status(404).json({
      success: false,
      message: "Produk tidak ditemukan.",
    });
  }

  return res.status(200).json({
    success: true,
    data: product,
  });
}

export async function getProductAvailability(req, res) {
  const parsed = productIdSchema.safeParse(req.params);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Parameter tidak valid.",
      errors: formatProductErrors(parsed.error),
    });
  }

  const { id } = parsed.data;

  const availability = await productService.getProductAvailability(id);

  if (!availability) {
    return res.status(404).json({
      success: false,
      message: "Produk tidak ditemukan.",
    });
  }

  return res.status(200).json({
    success: true,
    data: availability,
  });
}
