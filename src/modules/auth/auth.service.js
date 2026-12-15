import bcrypt from "bcryptjs";

import { User } from "../users/user.model.js";
import { Teacher } from "../teachers/teacher.model.js";
import { School } from "../schools/school.model.js";

import { SchoolAdminLogin } from "../school-monitoring/school-admin-login.model.js";
import { generateToken } from "../../utils/generateToken.js";
import { ApiError } from "../../utils/apiError.js";

const INVALID_CREDENTIALS = "Invalid login details";

/**
 * Find active teacher accounts by Employee ID across schools.
 * Employee IDs are school-scoped, so the password must disambiguate matches.
 */
async function findTeacherUsersByEmployeeId(employeeId) {
  const teachers = await Teacher.find({
    employeeId: employeeId.trim(),
    isActive: true,
    status: "active",
  }).select("userId schoolId").limit(20);

  if (!teachers.length) return [];

  const activeSchools = await School.find({
    _id: { $in: teachers.map((teacher) => teacher.schoolId) },
    isActive: true,
  }).select("_id");

  const activeSchoolIds = new Set(activeSchools.map((school) => String(school._id)));
  const candidates = teachers.filter((teacher) => activeSchoolIds.has(String(teacher.schoolId)));

  return User.find({
    _id: { $in: candidates.map((teacher) => teacher.userId) },
    schoolId: { $in: candidates.map((teacher) => teacher.schoolId) },
    role: "teacher",
    isActive: true,
  });
}

/**
 * LOGIN
 * Supports email for existing roles and teacher Employee ID without a portal slug.
 */
export async function loginUser({ identifier, email, password }) {
  const loginIdentifier = String(identifier || email || "").trim();

  if (!loginIdentifier || !password) {
    throw new ApiError(400, "Login identifier and password are required");
  }

  let user = null;
  let passwordVerified = false;

  if (loginIdentifier.includes("@")) {
    user = await User.findOne({ email: loginIdentifier.toLowerCase() });
  } else {
    const candidates = await findTeacherUsersByEmployeeId(loginIdentifier);
    const validCandidates = [];
    for (const candidate of candidates) {
      if (candidate.passwordHash && await bcrypt.compare(password, candidate.passwordHash)) {
        validCandidates.push(candidate);
      }
    }
    if (validCandidates.length > 1) {
      throw new ApiError(409, "More than one teacher account matches these credentials. Please sign in with your registered email or contact your school administrator.");
    }
    user = validCandidates[0] ?? null;
    passwordVerified = Boolean(user);
  }

  if (!user) throw new ApiError(401, INVALID_CREDENTIALS);
  if (!user.isActive) throw new ApiError(403, "Account disabled");

  if (!passwordVerified) {
    if (!user.passwordHash) throw new ApiError(401, INVALID_CREDENTIALS);
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) throw new ApiError(401, INVALID_CREDENTIALS);
  }

  user.lastLogin = new Date();
  await user.save();

  if (user.role === "school_admin" && user.schoolId) {
    try {
      await SchoolAdminLogin.create({
        schoolId: user.schoolId,
        userId: user._id,
        loggedInAt: user.lastLogin,
      });
    } catch (error) {
      console.error("School admin login tracking failed:", error.message);
    }
  }

  const token = generateToken(user);
  return {
    token,
    user: {
      _id: user._id,
      id: user._id,
      schoolId: user.schoolId,
      firstName: user.firstName,
      lastName: user.lastName,
      name: `${user.firstName || ""} ${user.lastName || ""}`.trim(),
      email: user.email,
      role: user.role,
      mustChangePassword: user.role === "teacher" ? false : Boolean(user.mustChangePassword),
    },
  };
}

/**
 * CHANGE PASSWORD
 */
export async function changeUserPassword({
  authenticatedUser,
  currentPassword,
  newPassword,
}) {
  const allowedRoles = [
    "school_admin",
    "teacher",
    "student",
    "parent",
    "super_admin",
  ];

  if (!allowedRoles.includes(authenticatedUser.role)) {
    throw new ApiError(403, "Your account is not allowed to change its password here");
  }

  if (authenticatedUser.role !== "super_admin" && !authenticatedUser.schoolId) {
    throw new ApiError(403, "School account context is missing");
  }

  const userQuery = { _id: authenticatedUser._id, role: authenticatedUser.role };
  if (authenticatedUser.schoolId) userQuery.schoolId = authenticatedUser.schoolId;

  const user = await User.findOne(userQuery);
  if (!user) throw new ApiError(404, "Account not found");
  if (!user.isActive) throw new ApiError(403, "Account disabled");
  if (!user.passwordHash) throw new ApiError(400, "Password is not configured for this account");

  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isCurrentPasswordValid) throw new ApiError(400, "Current password is incorrect");

  const isSamePassword = await bcrypt.compare(newPassword, user.passwordHash);
  if (isSamePassword) throw new ApiError(400, "New password must be different from the current password");

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  await user.save();

  return { success: true };
}

/**
 * LOGOUT
 */
export async function logoutUser() {
  return { success: true };
}