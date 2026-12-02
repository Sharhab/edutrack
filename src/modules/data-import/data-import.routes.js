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
    const extension = file.originalname.toLowerCase().split(".").pop();
    const allowed = ["csv", "xlsx", "docx"].includes(extension);
    callback(allowed ? null : new Error("Upload a CSV, XLSX or DOCX file. Legacy XLS files are not supported yet."), allowed);
  },
});

router.use(protect);
router.use(authorize("school_admin"));
router.post("/students/preview", upload.single("file"), asyncHandler(previewSmartStudentImport));
router.post("/students/execute", asyncHandler(executeSmartStudentImportHandler));

export default router;
