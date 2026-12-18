import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

// Existing web sessions retain their seven-day lifetime. Mobile sessions
// carry a server-checked session id and use short-lived access tokens.
// Group context tokens are short-lived and re-authorized against DB membership
// on every request by the authentication middleware.
export function generateToken(user, mobileSessionId = null, groupContext = null) {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      schoolId: user.schoolId || null,
      ...(user.role === "student" && user.studentId
        ? { studentId: String(user.studentId) }
        : {}),
      ...(mobileSessionId ? { sid: String(mobileSessionId) } : {}),
      ...(groupContext ? { groupContext } : {}),
    },
    env.JWT_SECRET,
    { expiresIn: groupContext ? "8h" : mobileSessionId ? "15m" : "7d" }
  );
}
