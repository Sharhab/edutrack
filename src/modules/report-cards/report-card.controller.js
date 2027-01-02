import mongoose from "mongoose";

import { ApiError } from "../../utils/apiError.js";
import { ReportCardEntitlement } from "../billing/report-card-entitlement.model.js";
import { School } from "../schools/school.model.js";
import { GroupSubscription } from "../school-groups/group-subscription.model.js";
import { Student } from "../students/student.model.js";

import {
  generateClassReportSheet,
  generateStudentReportCard,
  generateClassReportCardsBundle,
} from "./report-card.service.js";

/* =========================================================
   STUDENT REPORT CARD
========================================================= */

export async function studentReportCardHandler(req, res) {
  const schoolId = req.user?.schoolId?._id || req.user?.schoolId;
  const studentId = req.params.studentId;
  const { sessionId, termId } = req.query;
  const billingSchool = await School.findById(schoolId)
    .select("billingMode groupId")
    .lean();

  let reportCardAccess = { previewAllowed: true, exportAllowed: true };

  if (billingSchool?.billingMode === "report_card_termly" || billingSchool?.groupId) {
    if (!mongoose.Types.ObjectId.isValid(sessionId) || !mongoose.Types.ObjectId.isValid(termId)) {
      throw new ApiError(400, "A valid academic session and term are required.");
    }

    const now = new Date();
    const groupSubscription = billingSchool.groupId
      ? await GroupSubscription.findOne({
          groupId: billingSchool.groupId,
          status: "active",
          startsAt: { $lte: now },
          expiresAt: { $gt: now },
        }).select("_id").lean()
      : null;
    const groupPaid = Boolean(groupSubscription);

    const entitlement = await ReportCardEntitlement.findOne({
      schoolId,
      sessionId,
      termId,
      bulkGenerationUnlocked: true,
    }).lean();

    const paid = groupPaid || Boolean(entitlement);
    const isSchoolAdmin = req.user.role === "school_admin";

    // Only a school administrator may use the single unpaid sample.
    // Student, parent and teacher accounts must wait for confirmed payment.
    if (!paid && !isSchoolAdmin) {
      throw new ApiError(402, "Report cards are locked until the school completes payment.");
    }

    if (!paid && isSchoolAdmin) {
      await ReportCardEntitlement.updateOne(
        { schoolId, sessionId, termId },
        {
          $set: { sampleLimit: 1 },
          $setOnInsert: {
            schoolId,
            sessionId,
            termId,
            sampleStudentIds: [],
            bulkGenerationUnlocked: false,
          },
        },
        { upsert: true }
      );

      let sample = await ReportCardEntitlement.findOne({
        schoolId,
        sessionId,
        termId,
      });
      const alreadySampled = sample?.sampleStudentIds?.some(
        (id) => String(id) === String(studentId)
      );
      let allowed = Boolean(alreadySampled);

      if (!allowed && (sample?.sampleStudentIds?.length || 0) < 1) {
        sample = await ReportCardEntitlement.findOneAndUpdate(
          {
            schoolId,
            sessionId,
            termId,
            $expr: {
              $lt: [
                { $size: { $ifNull: ["$sampleStudentIds", []] } },
                1,
              ],
            },
          },
          { $addToSet: { sampleStudentIds: studentId } },
          { new: true }
        );
        allowed = Boolean(sample?.sampleStudentIds?.some(
          (id) => String(id) === String(studentId)
        ));
      }

      if (!allowed) {
        throw new ApiError(402, "The one admin sample report card has already been used. Complete payment to unlock all students.");
      }
      reportCardAccess = {
        previewAllowed: true,
        exportAllowed: true,
        sample: true,
      };
    }
  }

  const data = await generateStudentReportCard({
    user: req.user,
    studentId,
    sessionId,
    termId,
  });
  res.json({ success: true, reportCard: data.reportCard, reportCardAccess });
}

/* =========================================================
   GET THE FIXED ADMIN SAMPLE STUDENT
========================================================= */

export async function adminReportCardSampleHandler(req, res) {
  const schoolId = req.user?.schoolId?._id || req.user?.schoolId;
  const { sessionId, termId } = req.query;

  if (req.user?.role !== "school_admin") {
    throw new ApiError(403, "Only school administrators can access the free sample.");
  }
  if (!mongoose.Types.ObjectId.isValid(sessionId) || !mongoose.Types.ObjectId.isValid(termId)) {
    throw new ApiError(400, "A valid academic session and term are required.");
  }

  const entitlement = await ReportCardEntitlement.findOne({ schoolId, sessionId, termId })
    .select("sampleStudentIds bulkGenerationUnlocked").lean();
  const sampleStudentId = entitlement?.bulkGenerationUnlocked ? null : entitlement?.sampleStudentIds?.[0] || null;
  const sampleStudent = sampleStudentId ? await Student.findOne({ _id: sampleStudentId, schoolId }).select("_id classId").lean() : null;

  res.status(200).json({
    success: true,
    sampleStudentId: sampleStudent ? String(sampleStudent._id) : null,
    sampleClassId: sampleStudent?.classId ? String(sampleStudent.classId) : null,
    sampleUsed: Boolean(sampleStudentId),
    paid: Boolean(entitlement?.bulkGenerationUnlocked),
  });
}

/* =========================================================
   CLASS REPORT SHEET
========================================================= */

export async function classReportSheetHandler(req, res) {
  const data = await generateClassReportSheet({
    user: req.user,

    classId: req.params.classId,

    sessionId: req.query.sessionId,

    termId: req.query.termId,
  });

  res.json({
    success: true,

    classReport: data.classReport,
  });
}

/* =========================================================
   CLASS REPORT CARD BUNDLE
========================================================= */

export async function generateClassReportCardsBundleController(
  req,
  res
) {
  const { classId } = req.params;

  const { sessionId, termId } = req.query;

  /* =======================================================
     VALIDATE CLASS ID
  ======================================================= */

  if (
    !classId ||
    classId === "bundle" ||
    !mongoose.Types.ObjectId.isValid(classId)
  ) {
    throw new ApiError(
      400,
      "Invalid class ID"
    );
  }

  /* =======================================================
     VALIDATE SESSION ID
  ======================================================= */

  if (
    !sessionId ||
    !mongoose.Types.ObjectId.isValid(sessionId)
  ) {
    throw new ApiError(
      400,
      "Invalid session ID"
    );
  }

  /* =======================================================
     VALIDATE TERM ID
  ======================================================= */

  if (
    !termId ||
    !mongoose.Types.ObjectId.isValid(termId)
  ) {
    throw new ApiError(
      400,
      "Invalid term ID"
    );
  }

  /* =======================================================
     GENERATE BUNDLE
  ======================================================= */

  const data =
    await generateClassReportCardsBundle({
      user: req.user,

      classId,

      sessionId,

      termId,
    });

  /* =======================================================
     NORMALIZE RESPONSE FOR FRONTEND
     
     FRONTEND EXPECTS:

     reports: [
       {
         reportCard: {
           student: {},
           session: {},
           term: {},
           results: [],
           summary: {},
           attendance: {}
         }
       }
     ]

     The service may return:

     reports: [
       {
         student: {},
         session: {},
         term: {},
         results: [],
         summary: {},
         attendance: {}
       }
     ]

     So we wrap every report here.
  ======================================================= */

  const normalizedReports = Array.isArray(data?.reports)
    ? data.reports.map((report) => {
        /*
         * If the service already returns:
         *
         * { reportCard: {...} }
         *
         * don't wrap it again.
         */
        if (
          report &&
          typeof report === "object" &&
          "reportCard" in report
        ) {
          return report;
        }

        /*
         * Otherwise wrap the StudentReportCard.
         */
        return {
          reportCard: report,
        };
      })
    : [];

  /* =======================================================
     FINAL RESPONSE
  ======================================================= */

  res.status(200).json({
    success: true,

    class: data?.class,

    sessionId: data?.sessionId || sessionId,

    termId: data?.termId || termId,

    totalStudents:
      data?.totalStudents ?? normalizedReports.length,

    totalClassStudents: data?.totalClassStudents ?? data?.totalStudents ?? normalizedReports.length,

    bundleAccess: data?.bundleAccess ?? {
      billingEnabled: false,
      unlocked: true,
      isSampleBundle: false,
    },

    generatedAt:
      data?.generatedAt || new Date(),

    reports: normalizedReports,
  });
}
