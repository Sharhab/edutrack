import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../utils/apiError.js";
import { BusinessProduct } from "./product.model.js";
import { InventoryBalance, StockMovement } from "./inventory.model.js";
import { BusinessSale } from "./sale.model.js";

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export async function createSale(payload, business, userId) {
  const existing = await BusinessSale.findOne({
    schoolId: business.schoolId,
    businessId: business._id,
    idempotencyKey: payload.idempotencyKey,
  }).lean();
  if (existing) return { ...existing, duplicateRequest: true };

  const ids = [...new Set(payload.items.map((item) => item.productId))];
  if (ids.length !== payload.items.length) {
    throw new ApiError(400, "A product can only appear once in the cart; combine its quantities");
  }
  if (ids.some((id) => !mongoose.isValidObjectId(id))) {
    throw new ApiError(400, "One or more product IDs are invalid");
  }

  const session = await mongoose.startSession();
  let sale;
  try {
    await session.withTransaction(async () => {
      const products = await BusinessProduct.find({
        _id: { $in: ids },
        schoolId: business.schoolId,
        businessId: business._id,
        isActive: true,
      }).session(session);
      if (products.length !== ids.length) {
        throw new ApiError(400, "One or more products are unavailable in this business");
      }

      const productMap = new Map(products.map((product) => [String(product._id), product]));
      const saleItems = payload.items.map((line) => {
        const product = productMap.get(line.productId);
        return {
          productId: product._id,
          name: product.name,
          sku: product.sku || "",
          quantity: line.quantity,
          unitPrice: product.sellingPrice,
          unitCost: product.costPrice,
          lineTotal: roundMoney(product.sellingPrice * line.quantity),
          trackInventory: product.trackInventory,
          allowNegativeStock: product.allowNegativeStock,
        };
      });

      const subtotal = roundMoney(saleItems.reduce((sum, item) => sum + item.lineTotal, 0));
      const discount = roundMoney(payload.discount || 0);
      if (discount > subtotal) throw new ApiError(400, "Discount cannot exceed the sale subtotal");
      const total = roundMoney(subtotal - discount);
      const amountPaid = roundMoney(payload.payments.reduce((sum, payment) => sum + payment.amount, 0));
      if (amountPaid > total) throw new ApiError(400, "Payment amount cannot exceed the sale total");

      for (const item of saleItems) {
        if (!item.trackInventory) continue;
        const filter = {
          schoolId: business.schoolId,
          businessId: business._id,
          productId: item.productId,
        };
        await InventoryBalance.updateOne(filter, {
          $setOnInsert: { ...filter, quantity: 0 },
        }, { upsert: true, session });

        const stockFilter = item.allowNegativeStock
          ? filter
          : { ...filter, quantity: { $gte: item.quantity } };
        const stockResult = await InventoryBalance.updateOne(
          stockFilter,
          { $inc: { quantity: -item.quantity } },
          { session }
        );
        if (stockResult.modifiedCount !== 1) {
          throw new ApiError(400, `Insufficient stock for ${item.name}`);
        }
        const balance = await InventoryBalance.findOne(filter).session(session);
        await StockMovement.create([{
          ...filter,
          type: "sale",
          quantity: item.quantity,
          balanceAfter: balance.quantity,
          note: "POS sale",
          reference: payload.idempotencyKey,
          createdBy: userId,
        }], { session });
      }

      const paymentStatus = amountPaid >= total ? "paid" : amountPaid > 0 ? "partial" : "unpaid";
      const receiptNumber = `RCP-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const saleData = {
        schoolId: business.schoolId,
        businessId: business._id,
        receiptNumber,
        idempotencyKey: payload.idempotencyKey,
        items: saleItems.map(({ trackInventory, allowNegativeStock, ...item }) => item),
        subtotal,
        discount,
        total,
        amountPaid,
        balanceDue: roundMoney(total - amountPaid),
        paymentStatus,
        payments: payload.payments,
        customer: {
          name: payload.customer.name || "",
          phone: payload.customer.phone || "",
          studentId: payload.customer.studentId || null,
          parentId: payload.customer.parentId || null,
        },
        note: payload.note,
        createdBy: userId,
      };
      const [created] = await BusinessSale.create([saleData], { session });
      sale = created.toObject();
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await BusinessSale.findOne({
        schoolId: business.schoolId,
        businessId: business._id,
        idempotencyKey: payload.idempotencyKey,
      }).lean();
      if (duplicate) return { ...duplicate, duplicateRequest: true };
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return sale;
}

export async function listSales(business, limit = 50) {
  return BusinessSale.find({
    schoolId: business.schoolId,
    businessId: business._id,
  }).sort({ createdAt: -1 }).limit(Math.min(Math.max(Number(limit) || 50, 1), 100)).lean();
}

export async function getSale(saleId, business) {
  if (!mongoose.isValidObjectId(saleId)) throw new ApiError(400, "Invalid sale ID");
  const sale = await BusinessSale.findOne({
    _id: saleId,
    schoolId: business.schoolId,
    businessId: business._id,
  }).lean();
  if (!sale) throw new ApiError(404, "Sale not found");
  return sale;
}
