import { supplierSchema, updateSupplierSchema, createPurchaseSchema } from "./purchases.validation.js";
import { createSupplier, listSuppliers, updateSupplier, createPurchase, receivePurchase, listPurchases } from "./purchases.service.js";

export async function suppliersHandler(req, res) {
  if (req.method === "POST") {
    const data = await createSupplier(supplierSchema.parse(req.body), req.business);
    return res.status(201).json({ success: true, message: "Supplier created", data });
  }
  const data = await listSuppliers(req.business);
  return res.json({ success: true, data });
}
export async function updateSupplierHandler(req, res) {
  const data = await updateSupplier(req.params.supplierId, updateSupplierSchema.parse(req.body), req.business);
  return res.json({ success: true, message: "Supplier updated", data });
}
export async function purchasesHandler(req, res) {
  if (req.method === "POST") {
    const data = await createPurchase(createPurchaseSchema.parse(req.body), req.business, req.user._id);
    return res.status(201).json({ success: true, message: "Purchase recorded as draft", data });
  }
  const data = await listPurchases(req.business);
  return res.json({ success: true, data });
}
export async function receivePurchaseHandler(req, res) {
  const data = await receivePurchase(req.params.purchaseId, req.business, req.user._id);
  return res.json({ success: true, message: "Purchase received and inventory updated", data });
}
