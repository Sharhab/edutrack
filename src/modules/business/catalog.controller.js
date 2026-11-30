import { categorySchema, productSchema, updateProductSchema, stockAdjustmentSchema } from "./catalog.validation.js";
import { createCategory, listCategories, createProduct, listProducts, updateProduct, adjustStock, getInventory, listStockMovements } from "./catalog.service.js";

export async function categoriesHandler(req, res) {
  if (req.method === "POST") {
    const data = await createCategory(categorySchema.parse(req.body), req.business);
    return res.status(201).json({ success: true, message: "Category created", data });
  }
  const data = await listCategories(req.business);
  return res.json({ success: true, data });
}
export async function productsHandler(req, res) {
  if (req.method === "POST") {
    const data = await createProduct(productSchema.parse(req.body), req.business);
    return res.status(201).json({ success: true, message: "Product created", data });
  }
  const data = await listProducts(req.business);
  return res.json({ success: true, data });
}
export async function updateProductHandler(req, res) {
  const data = await updateProduct(req.params.productId, updateProductSchema.parse(req.body), req.business);
  return res.json({ success: true, message: "Product updated", data });
}
export async function inventoryHandler(req, res) {
  const data = await getInventory(req.business);
  return res.json({ success: true, data });
}
export async function stockAdjustmentHandler(req, res) {
  const data = await adjustStock(stockAdjustmentSchema.parse(req.body), req.business, req.user._id);
  return res.status(201).json({ success: true, message: "Stock updated", data });
}
export async function stockMovementsHandler(req, res) {
  const data = await listStockMovements(req.business, req.query.productId);
  return res.json({ success: true, data });
}
