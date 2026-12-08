import mongoose from "mongoose";
import { ApiError } from "../../utils/apiError.js";
import { ProductCategory } from "./product-category.model.js";
import { BusinessProduct } from "./product.model.js";
import { InventoryBalance, StockMovement } from "./inventory.model.js";

export async function createCategory(payload, business) {
  return ProductCategory.create({ ...payload, schoolId: business.schoolId, businessId: business._id });
}
export async function listCategories(business) {
  return ProductCategory.find({ schoolId: business.schoolId, businessId: business._id }).sort({ name: 1 }).lean();
}
export async function createProduct(payload, business) {
  if (payload.categoryId) {
    const category = await ProductCategory.exists({ _id: payload.categoryId, schoolId: business.schoolId, businessId: business._id });
    if (!category) throw new ApiError(400, "Category does not belong to this business");
  }
  const { categoryId, ...rest } = payload;
  return BusinessProduct.create({
    ...rest,
    ...(categoryId ? { categoryId } : {}),
    sku: rest.sku?.trim().toUpperCase() || "",
    schoolId: business.schoolId,
    businessId: business._id,
  });
}
export async function listProducts(business) {
  return BusinessProduct.find({ schoolId: business.schoolId, businessId: business._id, isActive: true })
    .populate("categoryId", "name").sort({ name: 1 }).lean();
}
export async function updateProduct(productId, payload, business) {
  if (payload.categoryId) {
    const category = await ProductCategory.exists({ _id: payload.categoryId, schoolId: business.schoolId, businessId: business._id });
    if (!category) throw new ApiError(400, "Category does not belong to this business");
  }
  const product = await BusinessProduct.findOneAndUpdate(
    { _id: productId, schoolId: business.schoolId, businessId: business._id },
    { $set: { ...payload, ...(payload.sku !== undefined ? { sku: payload.sku.trim().toUpperCase() } : {}) } },
    { new: true, runValidators: true }
  );
  if (!product) throw new ApiError(404, "Product not found");
  return product;
}
export async function adjustStock(payload, business, userId) {
  if (!mongoose.isValidObjectId(payload.productId)) throw new ApiError(400, "Invalid product ID");
  const product = await BusinessProduct.findOne({
    _id: payload.productId, schoolId: business.schoolId, businessId: business._id, isActive: true,
  });
  if (!product) throw new ApiError(404, "Product not found");
  if (!product.trackInventory) throw new ApiError(400, "Inventory tracking is disabled for this product");

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      // Opening stock is a one-time baseline and must be the first movement.
      // Keep this check inside the transaction so concurrent stock operations
      // serialize through the inventory balance write and cannot create two openings.
      if (payload.type === "opening") {
        const priorMovement = await StockMovement.exists({
          schoolId: business.schoolId, businessId: business._id, productId: product._id,
        }).session(session);
        if (priorMovement) {
          throw new ApiError(400, "Opening stock can only be recorded once, before any other stock movement");
        }
      }

      const balance = await InventoryBalance.findOne({
        schoolId: business.schoolId, businessId: business._id, productId: product._id,
      }).session(session);
      const current = balance?.quantity || 0;
      const next = payload.type === "adjustment_out" ? current - payload.quantity : current + payload.quantity;
      if (next < 0) throw new ApiError(400, "Insufficient stock for this adjustment");

      const updated = await InventoryBalance.findOneAndUpdate(
        { schoolId: business.schoolId, businessId: business._id, productId: product._id },
        { $set: { quantity: next }, $setOnInsert: { schoolId: business.schoolId, businessId: business._id, productId: product._id } },
        { new: true, upsert: true, runValidators: true, session }
      );
      const [movement] = await StockMovement.create([{
        schoolId: business.schoolId, businessId: business._id, productId: product._id,
        type: payload.type, quantity: payload.quantity, balanceAfter: updated.quantity,
        note: payload.note, createdBy: userId,
      }], { session });
      result = { balance: updated, movement };
    });
  } finally {
    await session.endSession();
  }
  return result;
}
export async function getInventory(business) {
  return InventoryBalance.find({ schoolId: business.schoolId, businessId: business._id })
    .populate("productId", "name sku unit costPrice sellingPrice")
    .sort({ updatedAt: -1 }).lean();
}
export async function listStockMovements(business, productId) {
  const filter = { schoolId: business.schoolId, businessId: business._id };
  if (productId) filter.productId = productId;
  return StockMovement.find(filter).populate("productId", "name sku").sort({ createdAt: -1 }).limit(200).lean();
}
