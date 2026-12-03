import { createHash } from "node:crypto";
import { ApiError } from "../../utils/apiError.js";
import { MobileSyncOperation } from "./mobile-sync-operation.model.js";
import { submitTeacherAttendance } from "../teacher-portal/teacher-portal.service.js";

function hashPayload(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export async function processMobileOperation(user, input) {
  if (!user?.schoolId || user.role !== "teacher") {
    throw new ApiError(403, "Only authenticated school teachers can sync attendance registers");
  }

  const payloadHash = hashPayload({
    feature: input.feature,
    operation: input.operation,
    payload: input.payload,
  });

  let operation;
  try {
    operation = await MobileSyncOperation.create({
      schoolId: user.schoolId,
      userId: user._id,
      operationId: input.operationId,
      payloadHash,
      feature: input.feature,
      operation: input.operation,
      status: "processing",
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;

    operation = await MobileSyncOperation.findOne({
      schoolId: user.schoolId,
      userId: user._id,
      operationId: input.operationId,
    }).select("+payloadHash");

    if (!operation) {
      throw new ApiError(409, "The sync operation is already being processed");
    }

    if (operation.payloadHash !== payloadHash) {
      throw new ApiError(409, "This operation ID was already used with different data");
    }

    if (operation.status === "completed") {
      return {
        operationId: operation.operationId,
        status: "synced",
        result: operation.result,
        duplicate: true,
      };
    }

    if (operation.status === "processing") {
      throw new ApiError(409, "This sync operation is still processing");
    }

    operation.status = "processing";
    operation.lastError = "";
    await operation.save();
  }

  try {
    const result = await submitTeacherAttendance(String(user._id), input.payload);
    operation.status = "completed";
    operation.result = result;
    operation.completedAt = new Date();
    operation.lastError = "";
    await operation.save();

    return {
      operationId: operation.operationId,
      status: "synced",
      result,
      duplicate: false,
    };
  } catch (error) {
    operation.status = "failed";
    operation.lastError = String(error?.message || "Sync operation failed").slice(0, 1000);
    await operation.save();
    throw error;
  }
}
