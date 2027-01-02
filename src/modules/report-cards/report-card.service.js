// modules/report-card/report-card.service.js
import mongoose from "mongoose";
import {
  calculateAverage,
  calculateClassAverageStatistics,
  buildClassRankingCandidates,
  isValidScore,
  rankStudentsByTotal,
  sortReportCardsByTotalDescending,
} from "./report-card-calculations.js";
import { Student } from "../students/student.model.js";
import { School } from "../schools/school.model.js";
import { Result } from "../results/result.model.js";
import { Attendance } from "../attendance/attendance.model.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { ClassModel } from "../classes/class.model.js";
import { SubjectModel } from "../subjects/subject.model.js";
import { Teacher } from "../teachers/teacher.model.js";
import { getSchoolGradeBands } from "../results/grading-scale.service.js";
import { ensureParentOwnsStudent } from "../parents/parent.guard.js";
import { ApiError } from "../../utils/apiError.js";
import { TraitAssessment } from "../trait-assessments/trait-assessment.model.js";
import {
  PSYCHOMOTOR_TRAITS,
  AFFECTIVE_TRAITS,
} from "../trait-assessments/trait-assessment.constants.js";
import { ReportCardEntitlement } from "../billing/report-card-entitlement.model.js";
import { GroupSubscription } from "../school-groups/group-subscription.model.js";
/* =========================================================
   HELPERS
========================================================= */

async function assertTeacherCanAccessClass(user, classId) {
  if (user.role !== "teacher") return;

  const teacher = await Teacher.findOne({
    schoolId: user.schoolId,
    userId: user._id,
    isActive: true,
    status: "active",
  }).select("classIds assignments.classId classTeacherOf").lean();

  const allowedClassIds = new Set([
    ...(teacher?.classIds || []).map(String),
    ...(teacher?.assignments || []).map((assignment) => String(assignment.classId)),
    ...(teacher?.classTeacherOf ? [String(teacher.classTeacherOf)] : []),
  ]);

  if (!allowedClassIds.has(String(classId))) {
    throw new ApiError(403, "You are not assigned to this class");
  }
}



function ordinal(n) {
  if (!n) return "";

  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;

  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function hasEnteredMarks(result) {
  const legacyMarks = [
    result.ca1,
    result.ca2,
    result.assignment,
    result.exam,
  ];

  const dynamicScores = result.scores instanceof Map
    ? [...result.scores.values()]
    : result.scores && typeof result.scores === "object"
      ? Object.values(result.scores)
      : [];

  return [...legacyMarks, ...dynamicScores].some(isValidScore);
}

function getRecordedScore(result) {
  if (!hasEnteredMarks(result)) {
    return null;
  }

  const total = Number(result.total);

  return Number.isFinite(total) ? total : null;
}

const DEFAULT_REPORT_CARD_GRADE_BANDS = [
  { grade: "F", minScore: 0, maxScore: 39, remark: "Fail" },
  { grade: "E", minScore: 40, maxScore: 44, remark: "Pass" },
  { grade: "D", minScore: 45, maxScore: 49, remark: "Fair" },
  { grade: "C", minScore: 50, maxScore: 59, remark: "Good" },
  { grade: "B", minScore: 60, maxScore: 69, remark: "Very Good" },
  { grade: "A", minScore: 70, maxScore: 100, remark: "Excellent" },
];

function getGradeForScore(score, gradeBands = []) {
  if (score === null || score === undefined || !Number.isFinite(Number(score))) {
    return { grade: "", remark: "" };
  }

  // Use the school's effective scale whenever configured. Preserve the
  // established EduTrack default bands for schools that have not saved one.
  const effectiveBands = Array.isArray(gradeBands) && gradeBands.length
    ? gradeBands
    : DEFAULT_REPORT_CARD_GRADE_BANDS;

  const value = Number(score);
  const sortedBands = [...effectiveBands].sort((a, b) => a.minScore - b.minScore);
  const matchingBand = sortedBands.find(
    (band) => value >= band.minScore && value <= band.maxScore
  );

  return matchingBand
    ? { grade: matchingBand.grade, remark: matchingBand.remark }
    : { grade: "", remark: "" };
}


/* =========================================================
   ACADEMIC PERIOD VALIDATION
   A term must belong to the selected session and school.
========================================================= */
async function getValidatedAcademicPeriod({
  schoolId,
  sessionId,
  termId,
}) {
  const session = await Session.findOne({
    _id: sessionId,
    schoolId,
  });

  if (!session) {
    throw new ApiError(404, "Session not found");
  }

  const term = await Term.findOne({
    _id: termId,
    schoolId,
    sessionId: session._id,
  });

  if (!term) {
    throw new ApiError(
      400,
      "Term not found or does not belong to the selected session"
    );
  }

   
  // Prefer the next term by configured order. Some older school records
  // may have duplicate/default order values, so fall back to calendar dates.
  let nextTerm = await Term.findOne({
    schoolId,
    sessionId: session._id,
    order: { $gt: term.order },
  }).sort({
    order: 1,
    startDate: 1,
    createdAt: 1,
  });

  if (!nextTerm) {
    const currentTermBoundary = term.endDate || term.startDate;
    if (currentTermBoundary) {
      nextTerm = await Term.findOne({
        schoolId,
        sessionId: session._id,
        startDate: { $gt: currentTermBoundary },
      }).sort({
        startDate: 1,
        order: 1,
        createdAt: 1,
      });
    }
  }

  // If this is the final term, resolve the first term in the next
  // configured academic session.
  if (!nextTerm) {
    const sessionBoundary = session.endDate || session.startDate;
    if (sessionBoundary) {
      const nextSession = await Session.findOne({
        schoolId,
        startDate: { $gt: sessionBoundary },
      }).sort({
        startDate: 1,
        createdAt: 1,
      });

      if (nextSession) {
        nextTerm = await Term.findOne({
          schoolId,
          sessionId: nextSession._id,
        }).sort({
          order: 1,
          startDate: 1,
          createdAt: 1,
        });
      }
    }
  }

  return { session, term, nextTerm };
 
}

/* =========================================================
   PERFORMANCE COMMENTS
   Data-driven comments for report cards
========================================================= */

const performanceComments = {
  Excellent: {
    teacher: [
      "The student has demonstrated excellent academic performance this term. Continued dedication, discipline, and active participation are highly commendable.",
      "An outstanding academic performance this term. The student has shown strong understanding, consistency, and commitment to learning.",
      "The student has performed excellently across the term and demonstrated a commendable attitude towards learning. Continued hard work is encouraged.",
    ],

    principal: [
      "An excellent academic performance. The student's commitment and achievement are commendable. We encourage continued excellence.",
      "The student has demonstrated outstanding academic achievement this term. Sustained effort and discipline should be maintained.",
      "A highly commendable performance this term. The student is encouraged to maintain this excellent standard in future terms.",
    ],
  },

  "Very Good": {
    teacher: [
      "The student has demonstrated very good academic performance and a strong understanding of the subjects studied. Continued effort will lead to even greater achievement.",
      "A very good performance this term. The student has shown consistency and good commitment to academic activities.",
      "The student has made very good academic progress this term. Continued revision and active participation are encouraged.",
    ],

    principal: [
      "A very good academic performance this term. The student is encouraged to remain consistent and continue working towards higher achievement.",
      "The student has demonstrated very good progress and commitment to learning. Continued diligence is encouraged.",
      "A commendable performance. With continued dedication, the student can achieve an even higher level of academic success.",
    ],
  },

  Good: {
    teacher: [
      "The student has demonstrated good academic progress this term. Greater consistency in revision and classroom participation will support further improvement.",
      "A good performance this term. The student is encouraged to remain focused and put additional effort into areas that require improvement.",
      "The student has made good progress academically. Continued practice and regular revision will help strengthen overall performance.",
    ],

    principal: [
      "The student has achieved a good academic performance this term. Continued commitment and focused study are encouraged.",
      "A good performance has been recorded this term. Greater consistency will help the student achieve stronger results.",
      "The student's progress is encouraging. Continued effort and attention to weaker areas should lead to further improvement.",
    ],
  },

  Fair: {
    teacher: [
      "The student has achieved a fair level of performance this term. More regular revision, concentration, and classroom participation are encouraged.",
      "The student has made satisfactory progress but requires greater consistency in academic work to improve future results.",
      "A fair performance this term. The student should devote more time to revision and seek assistance where necessary.",
    ],

    principal: [
      "The student has demonstrated satisfactory progress but has room for improvement. Greater commitment to academic work is encouraged.",
      "A fair performance has been recorded. With increased dedication and regular study, stronger results can be achieved.",
      "The student's performance is satisfactory. More consistent effort and academic support should help improve future achievement.",
    ],
  },

  Pass: {
    teacher: [
      "The student has achieved a basic pass this term. More consistent study, concentration, and participation are required for better performance.",
      "The student has attained a passing level but needs to increase effort and develop stronger study habits.",
      "The student has made enough progress to achieve a pass. Greater dedication and regular revision are strongly encouraged.",
    ],

    principal: [
      "The student has achieved a basic pass. Increased commitment and consistent academic effort are required for improved future results.",
      "A passing performance has been recorded. The student is encouraged to work harder and seek support in challenging areas.",
      "The student has made satisfactory progress towards the required standard. Greater diligence is necessary for further improvement.",
    ],
  },

  "Needs Improvement": {
    teacher: [
      "The student needs significant improvement in academic performance. More regular study, classroom participation, and support are strongly encouraged.",
      "The student should devote more time to academic work and develop consistent study habits to improve future performance.",
      "The current performance requires improvement. Regular revision, active participation, and additional academic support are recommended.",
    ],

    principal: [
      "The student's academic performance requires improvement. Greater commitment, regular study, and appropriate support are strongly encouraged.",
      "The student needs to demonstrate greater dedication to academic work. With consistent effort and support, improvement is achievable.",
      "Further academic improvement is required. The student is encouraged to work closely with teachers and maintain consistent study habits.",
    ],
  },
};

/* =========================================================
   PERFORMANCE LEVEL
========================================================= */
function getPerformanceLevel(averageScore, gradeBands = []) {
  if (Array.isArray(gradeBands) && gradeBands.length > 0) {
    const sortedBands = [...gradeBands].sort(
      (a, b) => a.minScore - b.minScore
    );

    const matchingBand = sortedBands.find(
      (band, index) =>
        averageScore >= band.minScore &&
        (
          averageScore < band.maxScore ||
          (
            index === sortedBands.length - 1 &&
            averageScore <= band.maxScore
          )
        )
    );

    if (matchingBand) {
      const remark = String(matchingBand.remark || "")
        .trim()
        .toLowerCase();

      const supportedLevels = {
        excellent: "Excellent",
        "very good": "Very Good",
        good: "Good",
        fair: "Fair",
        pass: "Pass",
        "needs improvement": "Needs Improvement",
        fail: "Needs Improvement",
      };

      if (supportedLevels[remark]) {
        return supportedLevels[remark];
      }
    }
  }

  // Preserve existing comments for unconfigured scales
  // and custom remarks that do not match a comment category.
  if (averageScore >= 80) return "Excellent";
  if (averageScore >= 70) return "Very Good";
  if (averageScore >= 60) return "Good";
  if (averageScore >= 50) return "Fair";
  if (averageScore >= 40) return "Pass";

  return "Needs Improvement";
}

/* =========================================================
   COMMENT HELPERS
========================================================= */

function pickComment(comments, seed = 0) {
  if (!Array.isArray(comments) || !comments.length) {
    return "";
  }

  return comments[Math.abs(seed) % comments.length];
}

function getSubjectPerformanceCategory(score, gradeBands = []) {
  if (!Array.isArray(gradeBands) || gradeBands.length === 0) {
    if (score >= 80) return "strong";
    if (score < 50) return "weak";
    return "average";
  }

  const sortedBands = [...gradeBands].sort(
    (a, b) => a.minScore - b.minScore
  );

  const matchingBand = sortedBands.find(
    (band, index) =>
      score >= band.minScore &&
      (
        score < band.maxScore ||
        (
          index === sortedBands.length - 1 &&
          score <= band.maxScore
        )
      )
  );

  if (!matchingBand) return "average";

  const remark = String(matchingBand.remark || "")
    .trim()
    .toLowerCase();

  if (
    ["excellent", "outstanding", "very good", "good", "credit"].includes(remark)
  ) {
    return "strong";
  }

  if (
    ["fail", "needs improvement", "poor", "needs support"].includes(remark)
  ) {
    return "weak";
  }

  return "average";
}
/* =========================================================
   BUILD PERFORMANCE COMMENT
========================================================= */
function buildReportCardComments({
  averageScore = 0,
  results = [],
  attendance = {},
  studentId = "",
  gradeBands = [],
}) {
  const performanceLevel =
    getPerformanceLevel(averageScore, gradeBands);

  if (!results.length) {
    return {
      performanceLevel: "Not Available",
      classTeacher:
        "Academic performance is not yet available.",
      principal:
        "A report comment will be provided when results are available.",
    };
  }

  const comments =
    performanceComments[performanceLevel];

  const seed = String(studentId)
    .split("")
    .reduce(
      (sum, char) => sum + char.charCodeAt(0),
      0
    );

  let teacherComment = pickComment(
    comments.teacher,
    seed
  );

  let principalComment = pickComment(
    comments.principal,
    seed + 1
  );

  /* =====================================================
     SUBJECT PERFORMANCE
  ===================================================== */

  const strongSubjects = results
  .filter(
    (result) =>
      getSubjectPerformanceCategory(
        Number(result.total || 0),
        gradeBands
      ) === "strong"
  )
  .map((result) => result.subjectId?.name)
  .filter(Boolean);

const weakSubjects = results
  .filter(
    (result) =>
      getSubjectPerformanceCategory(
        Number(result.total || 0),
        gradeBands
      ) === "weak"
  )
  .map((result) => result.subjectId?.name)
  .filter(Boolean);

  /* =====================================================
     ATTENDANCE
  ===================================================== */

  const attendancePercentage =
    Number(attendance?.percentage || 0);

  /*
   * Good attendance
   */
  if (attendancePercentage >= 90) {
    teacherComment +=
      " Attendance has also been very good.";

    principalComment +=
      " The student's regular attendance is also commendable.";
  }

  /*
   * Low attendance
   */
  else if (
    attendancePercentage > 0 &&
    attendancePercentage < 75
  ) {
    teacherComment +=
      " Improved attendance and regular participation are encouraged.";

    principalComment +=
      " Improved attendance will be important for sustained academic progress.";
  }

  /* =====================================================
     STRONG SUBJECTS
  ===================================================== */

  if (
    strongSubjects.length > 0 &&
    averageScore >= 60
  ) {
    const subjects =
      strongSubjects
        .slice(0, 2)
        .join(" and ");

    teacherComment +=
      ` Strong performance was recorded in ${subjects}.`;
  }

  /* =====================================================
     WEAK SUBJECTS
  ===================================================== */

  if (weakSubjects.length > 0) {
    const subjects =
      weakSubjects
        .slice(0, 2)
        .join(" and ");

    teacherComment +=
      ` More attention is needed in ${subjects}.`;

    principalComment +=
      ` The student should give additional attention to ${subjects}.`;
  }

  return {
    performanceLevel,
    classTeacher: teacherComment,
    principal: principalComment,
  };
}

/* =========================================================
   ATTENDANCE SUMMARY
========================================================= */

function buildAttendanceSummary(records = []) {
  const present = records.filter(
    (x) => x.status === "present"
  ).length;

  const absent = records.filter(
    (x) => x.status === "absent"
  ).length;

  const late = records.filter(
    (x) => x.status === "late"
  ).length;

  const total = records.length;

  const percentage =
    total > 0
      ? Math.round((present / total) * 100)
      : 0;

  return {
    total,
    present,
    absent,
    late,
    percentage,
  };
}

/* =========================================================
   RANKING
========================================================= */

function computePosition(
  sortedStudents,
  targetStudentId
) {
  const index = sortedStudents.findIndex(
    (s) =>
      String(s.studentId) ===
      String(targetStudentId)
  );

  return index >= 0 ? index + 1 : null;
}

/* =========================================================
   GET STUDENT ATTENDANCE
========================================================= */

/**
 * IMPORTANT
 *
 * Attendance is stored with:
 *
 * schoolId
 * studentId
 * classId
 * sessionId
 * termId
 * date
 * status
 *
 * Therefore report cards should use the same
 * academic references instead of relying on
 * Term.startDate / Term.endDate.
 */
async function getReportCardAttendance({
  schoolId,
  studentId,
  classId,
  sessionId,
  termId,
}) {
  /* -------------------------------------------------------
     EXACT ATTENDANCE QUERY
  ------------------------------------------------------- */

  const attendanceRecords =
    await Attendance.find({
      schoolId,
      studentId,
      classId,
      sessionId,
      termId,
    })
      .select(
        "_id studentId classId sessionId termId date status"
      )
      .sort({
        date: 1,
        createdAt: 1,
      })
      .lean();

  /* -------------------------------------------------------
     IF FOUND
  ------------------------------------------------------- */

  if (attendanceRecords.length > 0) {
    const summary =
      buildAttendanceSummary(
        attendanceRecords
      );

    return summary;
  }

  return {
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    percentage: 0,
  };
}

/* =========================================================
   STUDENT REPORT CARD
========================================================= */
export async function generateStudentReportCard({
  user,
  studentId,
  sessionId,
  termId,
}) {
  if (user.role === "parent") {
    await ensureParentOwnsStudent(user, studentId);
  }

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw new ApiError(400, "Invalid student ID");
  }

  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    throw new ApiError(400, "Invalid session ID");
  }

  if (!mongoose.Types.ObjectId.isValid(termId)) {
    throw new ApiError(400, "Invalid term ID");
  }

  const schoolId = new mongoose.Types.ObjectId(user.schoolId);
  const studentObjectId = new mongoose.Types.ObjectId(studentId);
  const sessionObjectId = new mongoose.Types.ObjectId(sessionId);
  const termObjectId = new mongoose.Types.ObjectId(termId);

  const student = await Student.findOne({
    _id: studentObjectId,
    schoolId,
  }).populate("classId", "name level");

  if (!student) {
    throw new ApiError(404, "Student not found");
  }

  if (user.role === "student" && String(user.studentId) !== String(student._id)) {
    throw new ApiError(404, "Student not found");
  }

  if (!student.classId) {
    throw new ApiError(
      400,
      "Student is not assigned to a class"
    );
  }

  await assertTeacherCanAccessClass(user, student.classId._id);
  const gradeBands = await getSchoolGradeBands(schoolId, { classId: student.classId._id });

  const { session, term, nextTerm } =
    await getValidatedAcademicPeriod({
      schoolId,
      sessionId: sessionObjectId,
      termId: termObjectId,
    });

  const classSubjects = await SubjectModel.find({
    schoolId,
    classIds: student.classId._id,
    isActive: true,
  }).select("_id name code").sort({ name: 1 }).lean();

  const classSubjectIds = new Set(classSubjects.map((subject) => String(subject._id)));

  const results = await Result.find({
    schoolId,
    studentId: studentObjectId,
    classId: student.classId._id,
    subjectId: { $in: [...classSubjectIds] },
    sessionId: sessionObjectId,
    termId: termObjectId,
  })
    .populate("subjectId", "name code")
    .sort({ createdAt: 1 });

  const attendance = await getReportCardAttendance({
    schoolId,
    studentId: studentObjectId,
    classId: student.classId._id,
    sessionId: sessionObjectId,
    termId: termObjectId,
  });

    const traitRecord = await TraitAssessment.findOne({
    schoolId,
    studentId: studentObjectId,
    classId: student.classId._id,
    sessionId: sessionObjectId,
    termId: termObjectId,
  }).lean();

  // Always return the canonical trait rows. Missing ratings stay blank;
  // recorded school ratings replace only their matching default rows.
  const mergeTraitRatings = (definitions, savedRatings = []) => {
    const savedByKey = new Map(savedRatings.map((item) => [item.traitKey, item]));
    return definitions.map((definition) => {
      const saved = savedByKey.get(definition.key);
      return {
        traitKey: definition.key,
        traitName: definition.name,
        rating: Number.isInteger(saved?.rating) ? saved.rating : null,
      };
    });
  };

  const traitAssessment = {
    psychomotor: mergeTraitRatings(PSYCHOMOTOR_TRAITS, traitRecord?.psychomotor || []),
    affective: mergeTraitRatings(AFFECTIVE_TRAITS, traitRecord?.affective || []),
    teacherComment: traitRecord?.teacherComment || "",
  };
  
  // Only subjects with a valid final total count toward the
  // student's average, subject count, and class ranking.
  // A partial CA/assignment mark without a valid total must not
  // inflate the subject count or make the student's average appear
  // to cover more subjects than were actually included.
  const recordedResults = results.filter(
    (result) => getRecordedScore(result) !== null
  );

  const recordedScores = recordedResults.map(getRecordedScore);
  const scoreSummary = calculateAverage(recordedScores);

  const totalScore = scoreSummary.total;
  const averageScore = scoreSummary.average;

  const comments = buildReportCardComments({
    averageScore: averageScore ?? 0,
    results: recordedResults,
    attendance,
    studentId: studentObjectId,
    gradeBands,
  });

  const school = await School.findById(schoolId)
    .select("settings.reportCardComments settings.reportCardPositionDisplay")
    .lean();
  const customComments = school?.settings?.reportCardComments || {};
  if (String(customComments.teacher || "").trim()) {
    comments.classTeacher = String(customComments.teacher).trim();
  }
  if (String(customComments.principal || "").trim()) {
    comments.principal = String(customComments.principal).trim();
  }

  const classmates = await Student.find({
    schoolId,
    classId: student.classId._id,
    status: "active",
  }).select("_id");

  const classmateIds = classmates.map(
    (classmate) => classmate._id
  );

  const classResults = await Result.find({
    schoolId,
    classId: student.classId._id,
    subjectId: { $in: [...classSubjectIds] },
    studentId: { $in: classmateIds },
    sessionId: sessionObjectId,
    termId: termObjectId,
  }).select("studentId subjectId total ca1 ca2 assignment exam scores");

  const rankingResults = classResults
    .map((result) => ({
      studentId: result.studentId,
      subjectId: result.subjectId,
      total: getRecordedScore(result),
    }))
    .filter((result) => result.total !== null);

  const candidates = buildClassRankingCandidates({
    students: classmates,
    results: rankingResults,
    subjectIds: [...classSubjectIds],
  });

  const ranked = rankStudentsByTotal(candidates);

  const studentRank = ranked.find(
    (item) =>
      String(item.studentId) === String(studentObjectId)
  );

  const rawPosition = studentRank?.position ?? null;
  const positionDisplay = school?.settings?.reportCardPositionDisplay || "all";
  const positionLimit = positionDisplay === "top5" ? 5 : positionDisplay === "top10" ? 10 : null;
  const showPosition = positionDisplay !== "none" &&
    rawPosition !== null &&
    (positionLimit === null || rawPosition <= positionLimit);
  const position = showPosition ? rawPosition : null;
  const positionLabel = showPosition
    ? (studentRank?.positionLabel || "Not ranked")
    : (averageScore !== null && averageScore !== undefined ? `Average: ${averageScore}` : "Average: —");

  const classStatistics = calculateClassAverageStatistics(candidates);

  return {
    reportCard: {
      student: {
        _id: student._id,
        admissionNumber: student.admissionNumber,
        firstName: student.firstName,
        middleName: student.middleName || "",
        lastName: student.lastName,
        gender: student.gender,
        photo: student.photo || "",
        className: student.classId?.name || "",
        classLevel: student.classId?.level || "",
      },

      session: {
        _id: session._id,
        name: session.name,
      },

      term: {
        _id: term._id,
        name: term.name,
        startDate: term.startDate || null,
        endDate: term.endDate || null,
        nextTermResumptionDate: nextTerm?.startDate || null,
      },

      gradingScale: (gradeBands?.length ? gradeBands : DEFAULT_REPORT_CARD_GRADE_BANDS).map((band) => ({
        grade: band.grade,
        minScore: band.minScore,
        maxScore: band.maxScore,
        remark: band.remark,
      })),

      results: classSubjects.map((subject) => {
        const result = results.find(
          (item) => String(item.subjectId?._id || item.subjectId) === String(subject._id)
        );

        if (!result) {
          return {
            subjectName: subject.name || "",
            subjectCode: subject.code || "",
            ca1: null,
            ca2: null,
            assignment: null,
            exam: null,
            total: null,
            grade: "",
            remark: "",
          };
        }

        const total = getRecordedScore(result);
        const grade = getGradeForScore(total, gradeBands);

        return {
          subjectName: subject.name || result.subjectId?.name || "",
          subjectCode: subject.code || result.subjectId?.code || "",
          ca1: isValidScore(result.ca1) ? Number(result.ca1) : null,
          ca2: isValidScore(result.ca2) ? Number(result.ca2) : null,
          assignment: isValidScore(result.assignment) ? Number(result.assignment) : null,
          exam: isValidScore(result.exam) ? Number(result.exam) : null,
          total,
          grade: grade.grade,
          remark: grade.remark,
        };
      }),

      summary: {
        subjectsCount: scoreSummary.count,
        subjectsOffered: classSubjects.length,
        totalScore,
        averageScore,
        position,
        positionLabel,
        positionDisplay,
        classAverage: classStatistics.classAverage,
        highestInClass: classStatistics.highestAverage,
        lowestInClass: classStatistics.lowestAverage,
        rankedStudents: classStatistics.eligibleStudents,
      },

      attendance,
      comments,
    },
  };
}


/* =========================================================
   CLASS REPORT SHEET
========================================================= */

export async function generateClassReportSheet({
  user,
  classId,
  sessionId,
  termId,
}) {
  if (!["school_admin", "teacher"].includes(user.role)) {
    throw new ApiError(403, "Unauthorized access");
  }

  if (
    !mongoose.Types.ObjectId.isValid(classId) ||
    !mongoose.Types.ObjectId.isValid(sessionId) ||
    !mongoose.Types.ObjectId.isValid(termId)
  ) {
    throw new ApiError(400, "Invalid class/session/term ID");
  }

  const schoolId = new mongoose.Types.ObjectId(user.schoolId);
  const classObjectId = new mongoose.Types.ObjectId(classId);
  const sessionObjectId = new mongoose.Types.ObjectId(sessionId);
  const termObjectId = new mongoose.Types.ObjectId(termId);
  const school = await School.findById(schoolId).select("settings.reportCardPositionDisplay").lean();
  const positionDisplay = school?.settings?.reportCardPositionDisplay || "all";
  const positionLimit = positionDisplay === "top5" ? 5 : positionDisplay === "top10" ? 10 : null;

  const classDoc = await ClassModel.findOne({
    _id: classObjectId,
    schoolId,
  });

  if (!classDoc) {
    throw new ApiError(404, "Class not found");
  }
  const gradeBands = await getSchoolGradeBands(schoolId, { classId: classObjectId });

  await assertTeacherCanAccessClass(user, classObjectId);

  const { session, term } = await getValidatedAcademicPeriod({
    schoolId,
    sessionId: sessionObjectId,
    termId: termObjectId,
  });

  const students = await Student.find({
    schoolId,
    classId: classObjectId,
    status: "active",
  }).select("_id firstName middleName lastName admissionNumber");

  const studentIds = students.map((student) => student._id);

  const classSubjects = await SubjectModel.find({
    schoolId,
    classIds: classObjectId,
    isActive: true,
  }).select("_id name code").sort({ name: 1 }).lean();

  const classSubjectIds = new Set(classSubjects.map((subject) => String(subject._id)));

  const results = studentIds.length && classSubjectIds.size
    ? await Result.find({
        schoolId,
        classId: classObjectId,
        subjectId: { $in: [...classSubjectIds] },
        sessionId: sessionObjectId,
        termId: termObjectId,
        studentId: { $in: studentIds },
      })
        .populate("subjectId", "name code")
        .sort({ createdAt: 1 })
    : [];

  const rows = new Map();

  for (const student of students) {
    rows.set(String(student._id), {
      studentId: student._id,
      admissionNumber: student.admissionNumber || "",
      firstName: student.firstName || "",
      middleName: student.middleName || "",
      lastName: student.lastName || "",
      subjects: [],
      totalScore: 0,
      subjectCount: 0,
      averageScore: null,
      position: null,
      positionLabel: "Not ranked",
    });
  }

  for (const result of results) {
    const row = rows.get(String(result.studentId));

    if (!row) {
      continue;
    }

    const recorded = hasEnteredMarks(result);
    const score = recorded ? getRecordedScore(result) : null;
    // Generate class-sheet grade and remark from the effective school/class
    // grading bands, exactly as the individual report-card endpoint does.
    // Stored Result.grade/remark can be stale or absent after a scale change.
    const gradeResult = getGradeForScore(score, gradeBands);

    row.subjects.push({
      subjectName: result.subjectId?.name || "",
      subjectCode: result.subjectId?.code || "",
      ca1: isValidScore(result.ca1) ? Number(result.ca1) : null,
      ca2: isValidScore(result.ca2) ? Number(result.ca2) : null,
      assignment: isValidScore(result.assignment)
        ? Number(result.assignment)
        : null,
      exam: isValidScore(result.exam) ? Number(result.exam) : null,
      total: score,
      grade: gradeResult.grade,
      remark: gradeResult.remark,
    });

    if (score !== null) {
      row.totalScore += score;
      row.subjectCount += 1;
    }
  }

  const rankingResults = results
    .map((result) => ({
      studentId: result.studentId,
      subjectId: result.subjectId?._id || result.subjectId,
      total: getRecordedScore(result),
    }))
    .filter((result) => result.total !== null);

  const candidates = buildClassRankingCandidates({
    students,
    results: rankingResults,
    subjectIds: [...classSubjectIds],
  });

  const ranked = rankStudentsByTotal(candidates);
  const rankedById = new Map(
    ranked.map((item) => [String(item.studentId), item])
  );

  const finalStudents = Array.from(rows.values()).map((row) => {
    const ranking = rankedById.get(String(row.studentId));

    return {
      ...row,
      averageScore: ranking?.averageScore ?? null,
      position: positionDisplay !== "none" && ranking?.position !== null && ranking?.position !== undefined && (positionLimit === null || ranking.position <= positionLimit)
        ? ranking.position
        : null,
      positionLabel: positionDisplay !== "none" && ranking?.position !== null && ranking?.position !== undefined && (positionLimit === null || ranking.position <= positionLimit)
        ? (ranking?.positionLabel || "Not ranked")
        : (ranking?.averageScore !== null && ranking?.averageScore !== undefined ? `Average: ${ranking.averageScore}` : "Average: —"),
    };
  });

  const orderedStudents = sortReportCardsByTotalDescending(finalStudents);

  return {
    classReport: {
      class: {
        _id: classDoc._id,
        name: classDoc.name,
        level: classDoc.level,
      },
      session: {
        _id: session._id,
        name: session.name,
      },
      term: {
        _id: term._id,
        name: term.name,
      },
      totalStudents: finalStudents.length,
      students: orderedStudents,
      gradeBands,
    },
  };
}

/* =========================================================
   ALL CLASS REPORT CARDS
========================================================= */


export async function generateClassReportCardsBundle({
  user,
  classId,
  sessionId,
  termId,
}) {
  /* -------------------------------------------------------
     AUTH
  ------------------------------------------------------- */

  if (!["school_admin", "teacher"].includes(user.role)) {
    throw new ApiError(403, "Unauthorized access");
  }

  /* -------------------------------------------------------
     VALIDATE IDS
  ------------------------------------------------------- */

  if (
    !mongoose.Types.ObjectId.isValid(classId) ||
    !mongoose.Types.ObjectId.isValid(sessionId) ||
    !mongoose.Types.ObjectId.isValid(termId)
  ) {
    throw new ApiError(
      400,
      "Invalid class/session/term ID"
    );
  }

  const schoolId = new mongoose.Types.ObjectId(user.schoolId);
  const classObjectId = new mongoose.Types.ObjectId(classId);
  const sessionObjectId = new mongoose.Types.ObjectId(sessionId);
  const termObjectId = new mongoose.Types.ObjectId(termId);

  /* -------------------------------------------------------
     CLASS
  ------------------------------------------------------- */

  const classDoc = await ClassModel.findOne({
    _id: classObjectId,
    schoolId,
  });

  if (!classDoc) {
    throw new ApiError(404, "Class not found");
  }

  // Class report bundles must enforce the same teacher-class
  // authorization as individual and class-sheet report cards.
  await assertTeacherCanAccessClass(user, classObjectId);

  /* -------------------------------------------------------
     VALIDATE ACADEMIC PERIOD
     A term must belong to the selected session and school.
  ------------------------------------------------------- */

  await getValidatedAcademicPeriod({
    schoolId,
    sessionId: sessionObjectId,
    termId: termObjectId,
  });

  /* -------------------------------------------------------
     STUDENTS
  ------------------------------------------------------- */

  const classStudents = await Student.find({
    schoolId,
    classId: classObjectId,
    $or: [
      { status: "active" },
      { status: { $exists: false } },
      { status: null },
    ],
  })
    .select("_id firstName lastName admissionNumber")
    .sort({
      firstName: 1,
      lastName: 1,
    });

  // A paid group subscription is the single report-card entitlement for
  // every branch in that group. Payment by the group owner therefore unlocks
  // report cards for all students in every branch while the subscription lasts.
  const billingSchool = await School.findById(schoolId)
    .select("billingMode groupId")
    .lean();
  const now = new Date();
  const activeGroupSubscription = billingSchool?.groupId
    ? await GroupSubscription.findOne({
        groupId: billingSchool.groupId,
        status: "active",
        startsAt: { $lte: now },
        expiresAt: { $gt: now },
      }).select("_id studentCount expiresAt").lean()
    : null;
  const groupBillingEnabled = Boolean(activeGroupSubscription);
  const reportBillingEnabled =
    billingSchool?.billingMode === "report_card_termly" && !groupBillingEnabled;
  let students = classStudents;
  let bundleAccess = groupBillingEnabled
    ? {
        billingEnabled: true,
        unlocked: true,
        groupBilling: true,
        sampleLimit: 0,
        sampleUsed: 0,
        sampleRemaining: 0,
        isSampleBundle: false,
        groupStudentCount: activeGroupSubscription.studentCount,
        groupSubscriptionExpiresAt: activeGroupSubscription.expiresAt,
      }
    : {
        billingEnabled: false,
        unlocked: true,
        sampleLimit: 1,
        sampleUsed: 0,
        sampleRemaining: 1,
        isSampleBundle: false,
      };

  if (reportBillingEnabled) {
    await ReportCardEntitlement.updateOne(
      { schoolId, sessionId: sessionObjectId, termId: termObjectId },
      {
        $set: { sampleLimit: 1 },
        $setOnInsert: {
          schoolId,
          sessionId: sessionObjectId,
          termId: termObjectId,
          sampleStudentIds: [],
          bulkGenerationUnlocked: false,
        },
      },
      { upsert: true }
    );

    let entitlement = await ReportCardEntitlement.findOne({
      schoolId,
      sessionId: sessionObjectId,
      termId: termObjectId,
    });

    if (entitlement?.bulkGenerationUnlocked) {
      bundleAccess = {
        billingEnabled: true,
        unlocked: true,
        sampleLimit: entitlement.sampleLimit ?? 1,
        sampleUsed: (entitlement.sampleStudentIds || []).length,
        sampleRemaining: 0,
        isSampleBundle: false,
      };
    } else if (user.role === "school_admin") {
      // Reserve one distinct sample student across the whole school/term.
      // Repeated bundle requests reuse the same IDs and never consume quota
      // again. The conditional update prevents concurrent requests from
      // exceeding the configured limit.
      const sampleIds = new Set(
        (entitlement?.sampleStudentIds || []).map(String)
      );

      for (const student of classStudents) {
        if (sampleIds.has(String(student._id))) continue;
        entitlement = await ReportCardEntitlement.findOneAndUpdate(
          {
            _id: entitlement._id,
            $expr: {
              $lt: [
                { $size: { $ifNull: ["$sampleStudentIds", []] } },
                "$sampleLimit",
              ],
            },
          },
          { $addToSet: { sampleStudentIds: student._id } },
          { new: true }
        );
        if (!entitlement) break;
        sampleIds.add(String(student._id));
      }

      entitlement = await ReportCardEntitlement.findOne({
        schoolId,
        sessionId: sessionObjectId,
        termId: termObjectId,
      });

      const allowedIds = new Set(
        (entitlement?.sampleStudentIds || []).map(String)
      );
      students = classStudents.filter((student) =>
        allowedIds.has(String(student._id))
      );

      const used = entitlement?.sampleStudentIds?.length || 0;
      const limit = entitlement?.sampleLimit ?? 1;
      bundleAccess = {
        billingEnabled: true,
        unlocked: false,
        sampleLimit: limit,
        sampleUsed: used,
        sampleRemaining: Math.max(0, limit - used),
        isSampleBundle: students.length > 0,
        message: students.length
          ? "One free sample report card is available for this term. Choose Pay Now or Pay at End of Term to unlock the full class bundle."
          : "Your one free sample report card has already been used for this term. Choose Pay Now or Pay at End of Term to unlock the full class bundle.",
      };
    } else {
      students = [];
      bundleAccess = {
        billingEnabled: true,
        unlocked: false,
        sampleLimit: 1,
        sampleUsed: (entitlement?.sampleStudentIds || []).length,
        sampleRemaining: Math.max(0, 1 - (entitlement?.sampleStudentIds || []).length),
        isSampleBundle: false,
        message: "Only a school administrator can generate the single unpaid sample report card. Complete payment to unlock the full class bundle.",
      };
    }
  }

  if (!students.length) {
    return {
      class: {
        _id: classDoc._id,
        name: classDoc.name,
        level: classDoc.level,
      },
      sessionId,
      termId,
      totalStudents: 0,
      totalClassStudents: classStudents.length,
      bundleAccess,
      reports: [],
    };
  }

  /* -------------------------------------------------------
     GENERATE REPORT CARDS
     Each successful report includes the reportCard object,
     including traitAssessment when available.
  ------------------------------------------------------- */

  const reports = [];

  for (const student of students) {
    try {
      const report = await generateStudentReportCard({
        user,
        studentId: student._id,
        sessionId,
        termId,
      });

      /*
       * generateStudentReportCard() returns:
       *
       * {
       *   reportCard: {
       *     student,
       *     session,
       *     term,
       *     results,
       *     summary,
       *     attendance,
       *     comments,
       *     traitAssessment
       *   }
       * }
       *
       * Keep the existing bundle structure by pushing
       * report.reportCard rather than the wrapper.
       */

      reports.push(report.reportCard);
    } catch (err) {
      console.error(
        `Failed report for student ${student._id}`,
        err.message
      );

      /*
       * Preserve the existing per-student error handling.
       * One failed report must not stop the entire class.
       */

      reports.push({
        student: {
          _id: student._id,
          firstName: student.firstName,
          middleName: student.middleName || "",
          lastName: student.lastName,
          admissionNumber: student.admissionNumber,
        },

        traitAssessment: null,

        error: true,
        message: "Failed to generate report card",
      });
    }
  }

  // Present the generated report cards from highest average to lowest.
  // Failed reports and reports without an average remain at the end.
  const orderedReports = sortReportCardsByTotalDescending(reports);

  /* -------------------------------------------------------
     RESPONSE
  ------------------------------------------------------- */

  return {
    class: {
      _id: classDoc._id,
      name: classDoc.name,
      level: classDoc.level,
    },

    sessionId,
    termId,

    totalStudents: students.length,
    totalClassStudents: classStudents.length,
    bundleAccess,

    generatedAt: new Date(),

    reports: orderedReports,
  };
}
