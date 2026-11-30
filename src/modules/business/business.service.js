import { Business } from "./business.model.js";
import { ApiError } from "../../utils/apiError.js";

function makeSlug(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export async function createBusiness(payload, schoolId, userId) {
  const baseSlug = makeSlug(payload.name);
  let slug = baseSlug;
  let suffix = 1;

  while (await Business.exists({ schoolId, slug })) {
    suffix += 1;
    slug = `${baseSlug}-${suffix}`;
  }

  return Business.create({
    ...payload,
    schoolId,
    createdBy: userId,
    slug,
    currency: payload.currency.toUpperCase(),
  });
}

export async function listBusinesses(schoolId) {
  return Business.find({ schoolId, status: { $ne: "archived" } })
    .sort({ createdAt: -1 })
    .lean();
}

export async function getBusiness(businessId, schoolId) {
  const business = await Business.findOne({
    _id: businessId,
    schoolId,
    status: { $ne: "archived" },
  }).lean();

  if (!business) throw new ApiError(404, "Business not found");
  return business;
}

export async function updateBusiness(businessId, payload, schoolId) {
  const business = await Business.findOneAndUpdate(
    { _id: businessId, schoolId, status: { $ne: "archived" } },
    { $set: { ...payload, ...(payload.currency ? { currency: payload.currency.toUpperCase() } : {}) } },
    { new: true, runValidators: true }
  );

  if (!business) throw new ApiError(404, "Business not found");
  return business;
}
