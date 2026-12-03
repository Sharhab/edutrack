import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

// Existing web sessions retain their seven-day lifetime. Mobile sessions
// carry a server-checked session id and use short-lived access tokens.
export function generateToken(user, mobileSessionId = null) {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      schoolId: user.schoolId || null,
      ...(user.role === "student" && user.studentId
        ? { studentId: String(user.studentId) }
        : {}),
      ...(mobileSessionId ? { sid: String(mobileSessionId) } : {}),
    },
    env.JWT_SECRET,
    { expiresIn: mobileSessionId ? "15m" : "7d" }
  );
}
