
import express from "express";
import { studentLogin } from "./student-auth.controller.js";
import {
  login,
  refresh,
  listDevices,
  revokeDevice,
  logout,
  me,
  changePassword,
} from "./auth.controller.js";
import { protect } from "../../middlewares/auth.middleware.js";

const router = express.Router();

router.post("/login", login);
router.post("/refresh", refresh);
router.get("/devices", protect, listDevices);
router.delete("/devices/:sessionId", protect, revokeDevice);
router.get("/me", protect, me);
router.post("/logout", protect, logout);
router.post("/change-password", protect, changePassword);
router.post("/student-login", studentLogin);

export default router;
