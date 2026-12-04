import { z } from "zod";
import { processMobileOperation } from "./mobile-sync.service.js";

const syncOperationSchema = z.object({
  operationId: z.string().trim().min(8).max(160),
  feature: z.literal("attendance-register"),
  operation: z.literal("save-class-register"),
  payload: z.object({
    classId: z.string().min(1),
    sessionId: z.string().min(1),
    termId: z.string().min(1),
    attendance: z.array(z.object({
      studentId: z.string().min(1),
      status: z.enum(["present", "absent", "late"]),
    })).min(1).max(1000),
  }),
});

export async function syncMobileOperationHandler(req, res, next) {
  try {
    const input = syncOperationSchema.parse(req.body);
    const data = await processMobileOperation(req.user, input);
    return res.status(200).json({
      success: true,
      message: "Offline operation synchronized",
      data,
    });
  } catch (error) {
    return next(error);
  }
}
