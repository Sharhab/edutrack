import slugify from "slugify";
import { School } from "../schools/school.model.js";
import { User } from "../users/user.model.js";
import { GroupMembership } from "./group-membership.model.js";
import { bootstrapSchoolData } from "../onboarding/bootstrap.service.js";
import { hashPassword } from "../../utils/hash.js";
import { ApiError } from "../../utils/apiError.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { ClassModel } from "../classes/class.model.js";
import { SubjectModel } from "../subjects/subject.model.js";

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

async function cleanupCreatedBranch({ schoolId, userId, membershipId }) {
  if (membershipId) await GroupMembership.deleteOne({ _id: membershipId });
  if (userId) await User.deleteOne({ _id: userId });
  if (schoolId) {
    await Promise.all([
      Session.deleteMany({ schoolId }),
      Term.deleteMany({ schoolId }),
      ClassModel.deleteMany({ schoolId }),
      SubjectModel.deleteMany({ schoolId }),
    ]);
    await School.deleteOne({ _id: schoolId });
  }
}

export async function createGroupBranch(req, res, next) {
  let school = null;
  let admin = null;
  let membership = null;

  try {
    if (!["owner", "group_admin"].includes(req.groupMembership?.role)) {
      throw new ApiError(403, "Only the group owner or a group administrator can create branches.");
    }

    const body = req.body || {};
    const name = String(body.name || "").trim();
    const email = normalizeEmail(body.email);
    const adminEmail = normalizeEmail(body.adminEmail);
    const adminFirstName = String(body.adminFirstName || "").trim();
    const adminLastName = String(body.adminLastName || "").trim();
    const adminPassword = body.adminPassword;

    if (name.length < 2 || name.length > 160) {
      throw new ApiError(400, "Branch name must be between 2 and 160 characters.");
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, "A valid branch email is required.");
    }
    if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      throw new ApiError(400, "A valid branch administrator email is required.");
    }
    if (!adminFirstName || !adminLastName) {
      throw new ApiError(400, "Branch administrator first and last names are required.");
    }
    if (typeof adminPassword !== "string" || adminPassword.length < 8) {
      throw new ApiError(400, "Branch administrator password must be at least 8 characters.");
    }

    const slug = slugify(String(body.slug || name), { lower: true, strict: true, trim: true });
    if (slug.length < 3 || slug.length > 60) {
      throw new ApiError(400, "Branch portal identifier must be between 3 and 60 characters.");
    }

    const [slugExists, schoolEmailExists, adminExists] = await Promise.all([
      School.exists({ slug }),
      School.exists({ email }),
      User.exists({ email: adminEmail }),
    ]);
    if (slugExists) throw new ApiError(409, "That branch portal identifier is already in use.");
    if (schoolEmailExists) throw new ApiError(409, "A school with this email already exists.");
    if (adminExists) throw new ApiError(409, "A user with this administrator email already exists.");

    const branding = req.schoolGroup.sharedBranding || {};
    school = await School.create({
      groupId: req.schoolGroup._id,
      name,
      slug,
      email,
      phone: String(body.phone || "").trim(),
      address: String(body.address || "").trim(),
      principalName: String(body.principalName || "").trim(),
      declaredStudentCount: Math.max(0, Number.isSafeInteger(Number(body.declaredStudentCount)) ? Number(body.declaredStudentCount) : 0),
      logo: branding.logo || "",
      motto: branding.motto || "",
      themeColor: branding.themeColor || "#06b6d4",
      brandColors: branding.brandColors || {},
      billingStatus: "pending_payment",
      subscriptionStatus: "pending",
      onboardingStatus: "pending",
      subscriptionStartedAt: null,
      subscriptionExpiresAt: null,
      trialStartAt: null,
      trialEndsAt: null,
      isActive: true,
    });

    const passwordHash = await hashPassword(adminPassword);
    admin = await User.create({
      schoolId: school._id,
      role: "school_admin",
      firstName: adminFirstName,
      lastName: adminLastName,
      email: adminEmail,
      passwordHash,
      mustChangePassword: Boolean(body.mustChangePassword),
      isActive: true,
    });

    membership = await GroupMembership.create({
      groupId: req.schoolGroup._id,
      userId: admin._id,
      role: "branch_admin",
      branchIds: [school._id],
      isActive: true,
      createdBy: req.user._id,
    });

    await bootstrapSchoolData(school._id);

    return res.status(201).json({
      success: true,
      message: "Branch and administrator created. You can access empty branches without payment; group billing starts when active students are enrolled.",
      data: {
        branch: {
          id: school._id,
          name: school.name,
          slug: school.slug,
          email: school.email,
          phone: school.phone,
          address: school.address,
          principalName: school.principalName,
          declaredStudentCount: school.declaredStudentCount,
        },
        administrator: {
          id: admin._id,
          firstName: admin.firstName,
          lastName: admin.lastName,
          email: admin.email,
          role: admin.role,
        },
        billing: { mode: "group", status: "empty_branch_access", paymentRequired: false },
      },
    });
  } catch (error) {
    try {
      await cleanupCreatedBranch({
        schoolId: school?._id,
        userId: admin?._id,
        membershipId: membership?._id,
      });
    } catch (cleanupError) {
      console.error("Group branch rollback failed:", cleanupError);
    }
    if (error?.code === 11000) {
      return next(new ApiError(409, "A branch or administrator with these details already exists."));
    }
    return next(error);
  }
}
