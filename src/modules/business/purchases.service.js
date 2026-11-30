import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../utils/apiError.js";
import { BusinessSupplier } from "./supplier.model.js";
import { BusinessPurchase } from "./purchase.model.js";
import { BusinessProduct } from "./product.model.js";
import { InventoryBalance, StockMovement } from "./inventory.model.js";

const money = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export async function createSupplier(payload, business) {
  return BusinessSupplier.create({
    ...payload,
    schoolId: business.schoolId,
    businessId: business._id,
  });
}
export async function listSuppliers(business) {
  return BusinessSupplier.find({
    schoolId: business.schoolId,
    businessId: business._id,
    isActive: true,
  }).sort({ name: 1 }).lean();
}
export async function updateSupplier(supplierId, payload, business) {
  if (!mongoose.isValidObjectId(supplierId)) throw new ApiError(400, "Invalid supplier ID");
  const supplier = await BusinessSupplier.findOneAndUpdate(
    { _id: supplierId, schoolId: business.schoolId, businessId: business._id },
    { $set: payload },
    { new: true, runValidators: true }
  );
  if (!supplier) throw new ApiError(404, "Supplier not found");
  return supplier;
}

export async function createPurchase(payload, business, userId) {
  if (payload.supplierId && !mongoose.isValidObjectId(payload.supplierId)) {
    throw new ApiError(400, "Invalid supplier ID");
  }
  if (payload.supplierId) {
    const supplier = await BusinessSupplier.exists({
      _id: payload.supplierId, schoolId: business.schoolId, businessId: business._id, isActive: true,
    });
    if (!supplier) throw new ApiError(400, "Supplier does not belong to this business");
  }

  const ids = [...new Set(payload.items.map((item) => item.productId))];
  if (ids.length !== payload.items.length || ids.some((id) => !mongoose.isValidObjectId(id))) {
    throw new ApiError(400, "Use valid product IDs and combine duplicate product lines");
  }
  const products = await BusinessProduct.find({
    _id: { $in: ids }, schoolId: business.schoolId, businessId: business._id, isActive: true,
  }).lean();
  if (products.length !== ids.length) throw new ApiError(400, "One or more products are unavailable in this business");

  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const items = payload.items.map((line) => {
    const product = productMap.get(line.productId);
    return {
      productId: product._id,
      productName: product.name,
      quantity: line.quantity,
      unitCost: line.unitCost,
      lineTotal: money(line.quantity * line.unitCost),
    };
  });
  const subtotal = money(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const total = money(subtotal + payload.additionalCost);
  if (payload.amountPaid > total) throw new ApiError(400, "Amount paid cannot exceed purchase total");

  const amountPaid = money(payload.amountPaid);
  const purchaseNumber = `PUR-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
  return BusinessPurchase.create({
    schoolId: business.schoolId,
    businessId: business._id,
    supplierId: payload.supplierId || null,
    purchaseNumber,
    items,
    subtotal,
    additionalCost: payload.additionalCost,
    total,
    amountPaid,
    balanceDue: money(total - amountPaid),
    paymentStatus: amountPaid >= total ? "paid" : amountPaid > 0 ? "partial" : "unpaid",
    status: "draft",
    note: payload.note,
    createdBy: userId,
  });
}

export async function receivePurchase(purchaseId, business, userId) {
  if (!mongoose.isValidObjectId(purchaseId)) throw new ApiError(400, "Invalid purchase ID");
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const purchase = await BusinessPurchase.findOne({
        _id: purchaseId,
        schoolId: business.schoolId,
        businessId: business._id,
      }).session(session);
      if (!purchase) throw new ApiError(404, "Purchase not found");
      if (purchase.status !== "draft") throw new ApiError(409, "Only draft purchases can be received");

      for (const item of purchase.items) {
        const product = await BusinessProduct.findOne({
          _id: item.productId,
          schoolId: business.schoolId,
          businessId: business._id,
        }).session(session);
        if (!product) throw new ApiError(409, "A purchased product no longer exists in this business");

        if (product.trackInventory) {
          const filter = {
            schoolId: business.schoolId,
            businessId: business._id,
            productId: item.productId,
          };
          const balance = await InventoryBalance.findOneAndUpdate(
            filter,
            { $inc: { quantity: item.quantity }, $setOnInsert: filter },
            { new: true, upsert: true, runValidators: true, session }
          );
          await StockMovement.create([{
            ...filter,
            type: "purchase",
            quantity: item.quantity,
            balanceAfter: balance.quantity,
            note: `Goods received: ${purchase.purchaseNumber}`,
            reference: purchase.purchaseNumber,
            createdBy: userId,
          }], { session });
          product.costPrice = item.unitCost;
          await product.save({ session });
        }
      }

      purchase.status = "received";
      purchase.receivedAt = new Date();
      purchase.receivedBy = userId;
      await purchase.save({ session });
      result = purchase.toObject();
    });
  } finally {
    await session.endSession();
  }
  return result;
}

export async function listPurchases(business) {
  return BusinessPurchase.find({
    schoolId: business.schoolId,
    businessId: business._id,
  }).populate("supplierId", "name phone").sort({ createdAt: -1 }).limit(100).lean();
}
