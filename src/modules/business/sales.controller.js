import { createSaleSchema } from "./sale.validation.js";
import { createSale, getSale, listSales } from "./sales.service.js";

export async function createSaleHandler(req, res) {
  const payload = createSaleSchema.parse(req.body);
  const data = await createSale(payload, req.business, req.user._id);
  return res.status(data.duplicateRequest ? 200 : 201).json({
    success: true,
    message: data.duplicateRequest ? "Existing sale returned for this request" : "Sale completed successfully",
    data,
  });
}

export async function listSalesHandler(req, res) {
  const data = await listSales(req.business, req.query.limit);
  return res.json({ success: true, data });
}

export async function getSaleHandler(req, res) {
  const data = await getSale(req.params.saleId, req.business);
  return res.json({ success: true, data });
}
