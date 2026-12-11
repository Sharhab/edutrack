import bcrypt from "bcryptjs";
import { User } from "../users/user.model.js";
import { ApiError } from "../../utils/apiError.js";

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export async function setStaffAttendancePin({ user: authenticatedUser, currentPassword, pin }) {
  const account = await User.findOne({
    _id: authenticatedUser._id,
    schoolId: authenticatedUser.schoolId,
    role: "teacher",
    isActive: true,
  }).select("+passwordHash +staffAttendancePinHash +staffAttendancePinFailedAttempts +staffAttendancePinLockedUntil");

  if (!account) throw new ApiError(404, "Staff account not found");
  if (!(await bcrypt.compare(currentPassword, account.passwordHash))) {
    throw new ApiError(401, "Current account password is incorrect");
  }

  account.staffAttendancePinHash = await bcrypt.hash(pin, 12);
  account.staffAttendancePinFailedAttempts = 0;
  account.staffAttendancePinLockedUntil = null;
  await account.save();

  return { configured: true };
}

export async function verifyStaffAttendancePin(authenticatedUser, pin) {
  const account = await User.findOne({
    _id: authenticatedUser._id,
    schoolId: authenticatedUser.schoolId,
    role: "teacher",
    isActive: true,
  }).select("+staffAttendancePinHash +staffAttendancePinFailedAttempts +staffAttendancePinLockedUntil");

  if (!account?.staffAttendancePinHash) {
    throw new ApiError(403, "Set up your staff attendance PIN before clocking in or out");
  }

  const now = new Date();
  if (account.staffAttendancePinLockedUntil && account.staffAttendancePinLockedUntil > now) {
    const minutes = Math.ceil((account.staffAttendancePinLockedUntil - now) / 60000);
    throw new ApiError(429, `Attendance PIN is locked. Try again in about ${minutes} minute(s).`);
  }

  const valid = await bcrypt.compare(pin, account.staffAttendancePinHash);
  if (!valid) {
    account.staffAttendancePinFailedAttempts = (account.staffAttendancePinFailedAttempts || 0) + 1;
    if (account.staffAttendancePinFailedAttempts >= MAX_ATTEMPTS) {
      account.staffAttendancePinFailedAttempts = 0;
      account.staffAttendancePinLockedUntil = new Date(now.getTime() + LOCK_DURATION_MS);
    }
    await account.save();
    throw new ApiError(401, "Staff attendance PIN is incorrect");
  }

  if (account.staffAttendancePinFailedAttempts || account.staffAttendancePinLockedUntil) {
    account.staffAttendancePinFailedAttempts = 0;
    account.staffAttendancePinLockedUntil = null;
    await account.save();
  }
}

export async function getStaffAttendancePinStatus(authenticatedUser) {
  const account = await User.findOne({
    _id: authenticatedUser._id,
    schoolId: authenticatedUser.schoolId,
    role: "teacher",
    isActive: true,
  }).select("+staffAttendancePinHash");
  if (!account) throw new ApiError(404, "Staff account not found");
  return { configured: Boolean(account.staffAttendancePinHash) };
}
