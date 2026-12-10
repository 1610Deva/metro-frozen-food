import * as categoryService from "./category.service.js";

export async function getCategories(req, res) {
  const categories = await categoryService.getAllCategories();

  return res.status(200).json({
    success: true,
    data: categories,
  });
}
