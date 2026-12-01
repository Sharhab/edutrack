import express from "express";
import multer from "multer";
import { protect } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { previewSmartStudentImport, executeSmartStudentImportHandler } from "./data-import.controller.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = file.mimetype === "text/csv" || file.originalname.toLowerCase().endsWith(".csv");
    callback(allowed ? null : new Error("Only CSV files are supported in this first release."), allowed);
  },
});

router.use(protect);
router.use(authorize("school_admin"));
router.post("/students/preview", upload.single("file"), asyncHandler(previewSmartStudentImport));
router.post("/students/execute", asyncHandler(executeSmartStudentImportHandler));

export default router;
