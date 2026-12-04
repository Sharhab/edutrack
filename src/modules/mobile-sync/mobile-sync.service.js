import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { ApiError } from "../../utils/apiError.js";
import { MobileSyncOperation } from "./mobile-sync-operation.model.js";
import { submitTeacherAttendance } from "../teacher-portal/teacher-portal.service.js";

function hashPayload(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function isOperationDuplicateKey(error) {
  return error?.code === 11000 &&
    Boolean(
      error?.keyPattern?.schoolId &&
      error?.keyPattern?.userId &&
      error?.keyPattern?.operationId
    );
}

export function createMobileOperationProcessor({
  startSession = () => mongoose.startSession(),
  OperationModel = MobileSyncOperation,
  submitAttendance = submitTeacherAttendance,
} = {}) {
  return async function processMobileOperation(user, input) {
    if (!user?.schoolId || user.role !== "teacher") {
      throw new ApiError(403, "Only authenticated school teachers can sync attendance registers");
    }

    const payloadHash = hashPayload({
      feature: input.feature,
      operation: input.operation,
      payload: input.payload,
    });

    const session = await startSession();
    let result;

    try {
      await session.withTransaction(async () => {
        const [operation] = await OperationModel.create(
          [{
            schoolId: user.schoolId,
            userId: user._id,
            operationId: input.operationId,
            payloadHash,
            feature: input.feature,
            operation: input.operation,
            status: "processing",
          }],
          { session }
        );

        result = await submitAttendance(
          String(user._id),
          input.payload,
          { session }
        );

        operation.status = "completed";
        operation.result = result;
        operation.completedAt = new Date();
        operation.lastError = "";
        await operation.save({ session });
      });

      return {
        operationId: input.operationId,
        status: "synced",
        result,
        duplicate: false,
      };
    } catch (error) {
      if (!isOperationDuplicateKey(error)) throw error;

      const existing = await OperationModel.findOne({
        schoolId: user.schoolId,
        userId: user._id,
        operationId: input.operationId,
      }).select("+payloadHash");

      if (!existing) {
        throw new ApiError(409, "The sync operation is already being processed");
      }

      if (existing.payloadHash !== payloadHash) {
        throw new ApiError(409, "This operation ID was already used with different data");
      }

      if (existing.status === "completed") {
        return {
          operationId: existing.operationId,
          status: "synced",
          result: existing.result,
          duplicate: true,
        };
      }

      throw new ApiError(409, "This sync operation is already being processed");
    } finally {
      await session.endSession();
    }
  };
}

export const processMobileOperation = createMobileOperationProcessor();
