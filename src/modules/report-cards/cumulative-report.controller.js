import mongoose from "mongoose";

import { ApiError } from "../../utils/apiError.js";
import { School } from "../schools/school.model.js";
import { GroupSubscription } from "../school-groups/group-subscription.model.js";
import { ReportCardEntitlement } from "../billing/report-card-entitlement.model.js";

import {
  generateCumulativeStudentReport,
  generateCumulativeClassReport,
} from "./cumulative-report.service.js";

async function assertCumulativeReportPaid(user, sessionId) {
  const schoolId = user?.schoolId?._id || user?.schoolId;
  const school = await School.findById(schoolId).select("billingMode groupId").lean();
  if (school?.billingMode !== "report_card_termly" && !school?.groupId) return;

  const groupPaid = school.groupId
    ? Boolean(await GroupSubscription.findOne({
        groupId: school.groupId,
        status: "active",
        startsAt: { $lte: new Date() },
        expiresAt: { $gt: new Date() },
      }).select("_id").lean())
    : false;

  const termEntitlements = await ReportCardEntitlement.find({
    schoolId,
    sessionId,
    bulkGenerationUnlocked: true,
  }).select("_id").limit(1).lean();

  if (!groupPaid && !termEntitlements.length) {
    throw new ApiError(402, "Cumulative report cards are locked until the school completes payment.");
  }
}

/* =========================================
   STUDENT CUMULATIVE REPORT
========================================= */

export async function cumulativeStudentReportHandler(req, res) {
  const { studentId } = req.params;
  const { sessionId } = req.query;

  if (
    !sessionId ||
    !mongoose.Types.ObjectId.isValid(sessionId)
  ) {
    throw new ApiError(
      400,
      "A valid sessionId query parameter is required"
    );
  }

  await assertCumulativeReportPaid(req.user, sessionId);

  const data = await generateCumulativeStudentReport({
    user: req.user,
    studentId,
    sessionId,
  });

  return res.status(200).json({
    success: true,
    report: data.report,
  });
}

/* =========================================
   CLASS CUMULATIVE REPORT
========================================= */

export async function cumulativeClassReportHandler(req, res) {
  const { classId } = req.params;
  const { sessionId } = req.query;

  if (
    !sessionId ||
    !mongoose.Types.ObjectId.isValid(sessionId)
  ) {
    throw new ApiError(
      400,
      "A valid sessionId query parameter is required"
    );
  }

  await assertCumulativeReportPaid(req.user, sessionId);

  const data = await generateCumulativeClassReport({
    user: req.user,
    classId,
    sessionId,
  });

  return res.status(200).json({
    success: true,
    ...data,
  });
}
