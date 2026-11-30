import {
  createBusinessSchema,
  updateBusinessSchema,
} from "./business.validation.js";
import {
  createBusiness,
  getBusiness,
  listBusinesses,
  updateBusiness,
} from "./business.service.js";

export async function createBusinessHandler(req, res) {
  const payload = createBusinessSchema.parse(req.body);
  const data = await createBusiness(payload, req.tenant.schoolId, req.user._id);
  return res.status(201).json({ success: true, message: "Business created successfully", data });
}

export async function listBusinessesHandler(req, res) {
  const data = await listBusinesses(req.tenant.schoolId);
  return res.json({ success: true, message: "Businesses fetched successfully", data });
}

export async function getBusinessHandler(req, res) {
  const data = await getBusiness(req.params.businessId, req.tenant.schoolId);
  return res.json({ success: true, message: "Business fetched successfully", data });
}

export async function updateBusinessHandler(req, res) {
  const payload = updateBusinessSchema.parse(req.body);
  const data = await updateBusiness(req.params.businessId, payload, req.tenant.schoolId);
  return res.json({ success: true, message: "Business updated successfully", data });
}
