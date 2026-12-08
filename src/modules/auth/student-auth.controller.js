import { z } from "zod";
import { loginStudent } from "./student-auth.service.js";
import { apiResponse } from "../../utils/apiResponse.js";
import { createMobileSession } from "./mobile-session.service.js";

const studentLoginSchema = z.object({
  // Web login can continue sending a portal slug. Mobile can omit it and
  // resolve an admission number only when it is unique across active schools.
  tenantSlug: z.string().trim().min(1).max(100).optional(),
  admissionNumber: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

export async function studentLogin(req, res) {
  const input = studentLoginSchema.parse(req.body);
  if (!input.tenantSlug && String(req.headers["x-client-type"] || "").toLowerCase() !== "mobile") {
    return res.status(400).json({ success: false, message: "School portal address is required" });
  }
  const data = await loginStudent(input);

  if (String(req.headers["x-client-type"] || "").toLowerCase() === "mobile") {
    const mobileSession = await createMobileSession(data.user, {
      deviceId: req.headers["x-device-id"],
      deviceName: req.headers["x-device-name"],
      platform: req.headers["x-device-platform"],
    });
    data.token = mobileSession.token;
    data.refreshToken = mobileSession.refreshToken;
    data.user = { ...mobileSession.user, admissionNumber: data.user.admissionNumber };
  } else {
    res.cookie("token", data.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 24 * 60 * 60 * 1000,
    });
  }

  return apiResponse(res, 200, "Student login successful", data);
}
