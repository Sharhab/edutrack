import slugify from "slugify";
import { ApiError } from "../../utils/apiError.js";
import { SchoolGroup } from "./school-group.model.js";
import { GroupMembership } from "./group-membership.model.js";

const allowedBrandKeys = new Set([
  "name",
  "logo",
  "motto",
  "themeColor",
  "brandColors",
]);

function normalizeSharedBranding(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError(400, "Shared branding must be an object.");
  }

  for (const key of Object.keys(input)) {
    if (!allowedBrandKeys.has(key)) {
      throw new ApiError(400, `Unsupported shared branding field: ${key}`);
    }
  }

  const brandColors = input.brandColors || {};
  const allowedColorKeys = new Set([
    "primary", "secondary", "accent", "background", "surface", "text",
  ]);

  if (!brandColors || typeof brandColors !== "object" || Array.isArray(brandColors)) {
    throw new ApiError(400, "Brand colors must be an object.");
  }

  for (const key of Object.keys(brandColors)) {
    if (!allowedColorKeys.has(key)) {
      throw new ApiError(400, `Unsupported brand color: ${key}`);
    }
  }

  return {
    name: String(input.name || "").trim(),
    logo: String(input.logo || "").trim(),
    motto: String(input.motto || "").trim(),
    themeColor: String(input.themeColor || "#06b6d4").trim(),
    brandColors: Object.fromEntries(
      [...allowedColorKeys].map((key) => [
        key,
        String(brandColors[key] || "").trim(),
      ])
    ),
  };
}

/**
 * Create an empty group owned by the authenticated school administrator.
 * This deliberately does not attach or migrate the administrator's current
 * school. Existing school tenants and their subscriptions remain untouched.
 */
export async function createSchoolGroup(req, res, next) {
  let createdGroup = null;

  try {
    if (req.user?.role !== "school_admin" || !req.user?._id) {
      return res.status(403).json({
        success: false,
        message: "Only an authenticated school administrator can create a group.",
      });
    }

    const name = String(req.body?.name || "").trim();
    const slug = slugify(String(req.body?.slug || name), {
      lower: true,
      strict: true,
      trim: true,
    });

    if (name.length < 2 || name.length > 160) {
      throw new ApiError(400, "Group name must be between 2 and 160 characters.");
    }

    if (slug.length < 3 || slug.length > 60) {
      throw new ApiError(400, "Group portal identifier must be between 3 and 60 characters.");
    }

    const existingMembership = await GroupMembership.findOne({
      userId: req.user._id,
      isActive: true,
      role: "owner",
    }).select("_id");

    if (existingMembership) {
      throw new ApiError(409, "This account already owns a school group.");
    }

    const sharedBranding = normalizeSharedBranding(req.body?.sharedBranding);

    createdGroup = await SchoolGroup.create({
      name,
      slug,
      ownerUserId: req.user._id,
      sharedBranding,
      status: "active",
      createdBy: req.user._id,
    });

    await GroupMembership.create({
      groupId: createdGroup._id,
      userId: req.user._id,
      role: "owner",
      branchIds: [],
      isActive: true,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "School group created. No existing school has been moved into it.",
      data: {
        id: createdGroup._id,
        name: createdGroup.name,
        slug: createdGroup.slug,
        sharedBranding: createdGroup.sharedBranding,
        status: createdGroup.status,
        role: "owner",
        branches: [],
      },
    });
  } catch (error) {
    if (createdGroup?._id) {
      await Promise.all([
        GroupMembership.deleteOne({ groupId: createdGroup._id }),
        SchoolGroup.deleteOne({ _id: createdGroup._id }),
      ]).catch((cleanupError) => {
        console.error("School group creation cleanup failed:", cleanupError.message);
      });
    }

    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "That group portal identifier is already in use.",
      });
    }

    return next(error);
  }
}
