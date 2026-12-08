import { Teacher } from "../teachers/teacher.model.js";
import { Student } from "../students/student.model.js";
import { Announcement } from "../announcements/announcement.model.js";
import { Attendance } from "../attendance/attendance.model.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { ApiError } from "../../utils/apiError.js";
import mongoose from "mongoose";
import { FormMasterAssignment } from "../form-master-assignments/form-master-assignment.model.js";
/* =========================================
   GET TEACHER PROFILE
========================================= */

async function getTeacherProfile(userId) {
  const teacher = await Teacher.findOne({ userId })
    .populate(
      "userId",
      "firstName lastName email"
    )
    .populate("classIds", "name")
    .lean();

  if (!teacher) {
    throw new ApiError(
      404,
      "Teacher not found"
    );
  }

  return teacher;
}

/* =========================================
   TEACHER PORTAL OVERVIEW
========================================= */

export async function getTeacherPortalOverview(
  userId
) {
  const teacher = await Teacher.findOne({
    userId,
    status: "active",
  })
    .populate({
      path: "userId",
      select: "firstName lastName email",
    })
    .populate({
      path: "classIds",
      select: "name",
    })
    .lean();

  if (!teacher) {
    throw new ApiError(
      404,
      "Teacher profile not found"
    );
  }

  const announcements =
    await Announcement.find({
      schoolId: teacher.schoolId,
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select(
        "title message createdAt"
      )
      .lean();

  return {
    teacher: {
      id: teacher._id,
      firstName:
        teacher.userId?.firstName || "",
      lastName:
        teacher.userId?.lastName || "",
      email:
        teacher.userId?.email || "",
    },

    classes: (
      teacher.classIds || []
    ).map((cls) => ({
      _id: cls._id,
      name:
        cls.name || "Unnamed Class",
    })),

    announcements:
      announcements || [],
  };
}

async function canManageClass({
  teacher,
  classId,
  sessionId,
}) {
  // Preserve existing teacher class assignments.
  const isRegularClassTeacher = (
    teacher.classIds || []
  ).some(
    (id) => String(id) === String(classId)
  );

  if (isRegularClassTeacher) {
    return true;
  }

  // Form Master assignments require a valid academic session.
  if (
    !sessionId ||
    !mongoose.Types.ObjectId.isValid(sessionId)
  ) {
    return false;
  }

  const assignment = await FormMasterAssignment.findOne({
    schoolId: teacher.schoolId,
    sessionId,
    classId,
    teacherId: teacher._id,
    teacherUserId: teacher.userId,
  }).lean();

  return Boolean(assignment);
}
/* =========================================
   GET CLASS STUDENTS
========================================= */

export async function getTeacherClassStudents(
  userId,
  classId,
  sessionId
) {
  const teacher = await Teacher.findOne({
    userId,
    status: "active",
  }).lean();

  if (!teacher) {
    throw new ApiError(
      404,
      "Teacher not found"
    );
  }

  const isAssigned = await canManageClass({
  teacher,
  classId,
  sessionId,
});

if (!isAssigned) {
  throw new ApiError(
    403,
    "You are not assigned to this class for the selected session"
  );
}

  if (!isAssigned) {
    throw new ApiError(
      403,
      "You are not assigned to this class"
    );
  }

  const students =
    await Student.find({
      schoolId: teacher.schoolId,
      classId: classId,
    })
      .sort({
        firstName: 1,
        lastName: 1,
      })
      .select(
        "firstName lastName admissionNumber gender classId"
      )
      .lean();

  return {
    students: students.map(
      (student) => ({
        _id: student._id,
        firstName:
          student.firstName || "",
        lastName:
          student.lastName || "",
        fullName:
          `${student.firstName || ""} ${
            student.lastName || ""
          }`.trim(),
        admissionNumber:
          student.admissionNumber || "",
        gender:
          student.gender || "",
        attendanceStatus:
          "present",
      })
    ),
  };
}

/* =========================================
   SUBMIT ATTENDANCE
========================================= */

export async function submitTeacherAttendance(
  userId,
  payload,
  { session: dbSession } = {}
) {
  const {
    classId,
    sessionId,
    termId,
    attendance,
  } = payload;

  /* =========================================
     FIND ACTIVE TEACHER
  ========================================= */

  const teacher = await Teacher.findOne({
    userId,
    status: "active",
  }).lean();

  if (!teacher) {
    throw new ApiError(
      404,
      "Teacher not found"
    );
  }

  /* =========================================
     CHECK CLASS ASSIGNMENT
  ========================================= */

 const isAssigned = await canManageClass({
  teacher,
  classId,
  sessionId,
});

if (!isAssigned) {
  throw new ApiError(
    403,
    "You are not assigned to this class for the selected session"
  );
}

  /* =========================================
     VALIDATE SESSION
  ========================================= */

  if (!sessionId) {
    throw new ApiError(
      400,
      "Academic session is required"
    );
  }

  /* =========================================
     VALIDATE TERM
  ========================================= */

  if (!termId) {
    throw new ApiError(
      400,
      "Academic term is required"
    );
  }

  /* =========================================
     VERIFY SESSION BELONGS TO SCHOOL
  ========================================= */

  const session = await Session.findOne({
    _id: sessionId,
    schoolId: teacher.schoolId,
  }).lean();

  if (!session) {
    throw new ApiError(
      400,
      "Invalid academic session"
    );
  }

  /* =========================================
     VERIFY TERM BELONGS TO SCHOOL
  ========================================= */

  
const term = await Term.findOne({
  _id: termId,
  schoolId: teacher.schoolId,
  sessionId,
}).lean();

if (!term) {
  throw new ApiError(
    400,
    "Invalid academic term for the selected session"
  );
}


  /* =========================================
     VALIDATE ATTENDANCE DATA
  ========================================= */

  if (!Array.isArray(attendance)) {
    throw new ApiError(
      400,
      "Attendance data required"
    );
  }

  if (attendance.length === 0) {
    throw new ApiError(
      400,
      "Attendance data cannot be empty"
    );
  }

  const scopedStudentIds = attendance.map((item) => String(item.studentId));
  const uniqueStudentIds = new Set(scopedStudentIds);

  if (uniqueStudentIds.size !== scopedStudentIds.length) {
    throw new ApiError(400, "Attendance contains duplicate student records");
  }

  let studentQuery = Student.countDocuments({
    _id: { $in: scopedStudentIds },
    schoolId: teacher.schoolId,
    classId,
  });

  if (dbSession) {
    studentQuery = studentQuery.session(dbSession);
  }

  const validStudentCount = await studentQuery;

  if (validStudentCount !== uniqueStudentIds.size) {
    throw new ApiError(400, "One or more students do not belong to this school and class");
  }

  /* =========================================
     ATTENDANCE DATE — YYYY-MM-DD
     Web and mobile registers must save the date
     explicitly selected by the Form Master.
  ========================================= */

  const attendanceDate = payload.date || new Date().toISOString().slice(0, 10);
  const validDate = /^\\d{4}-\\d{2}-\\d{2}$/.test(attendanceDate)
    && !Number.isNaN(Date.parse(`${attendanceDate}T00:00:00.000Z`))
    && new Date(`${attendanceDate}T00:00:00.000Z`).toISOString().slice(0, 10) === attendanceDate;

  if (!validDate) {
    throw new ApiError(400, "Attendance date must be a valid YYYY-MM-DD date.");
  }

  /* =========================================
     VALIDATE EACH STUDENT AND STATUS
  ========================================= */

  const studentIds = attendance.map((item) => item?.studentId);

  if (
    studentIds.some(
      (id) => !id || !mongoose.Types.ObjectId.isValid(id)
    )
  ) {
    throw new ApiError(400, "Every attendance row must contain a valid studentId");
  }

  if (new Set(studentIds.map(String)).size !== studentIds.length) {
    throw new ApiError(400, "Duplicate students were submitted");
  }

  const invalidStatus = attendance.some(
    (item) => !["present", "absent", "late"].includes(item?.status || "present")
  );

  if (invalidStatus) {
    throw new ApiError(400, "Attendance status must be present, absent, or late");
  }

  const validStudents = await Student.find({
    _id: { $in: studentIds },
    schoolId: teacher.schoolId,
    classId,
    status: "active",
  })
    .select("_id")
    .lean();

  if (validStudents.length !== studentIds.length) {
    throw new ApiError(
      403,
      "One or more students do not belong to this class or are inactive"
    );
  }

  /* =========================================
     SAVE ATTENDANCE
  ========================================= */

  for (const item of attendance) {
    await Attendance.findOneAndUpdate(
      {
        schoolId:
          teacher.schoolId,

        classId,

        studentId:
          item.studentId,

        sessionId,

        termId,

        date: attendanceDate,
      },

      {
        schoolId:
          teacher.schoolId,

        classId,

        studentId:
          item.studentId,

        sessionId,

        termId,

        status:
          item.status || "present",

        markedBy:
          teacher.userId,
      },

      {
        upsert: true,
        new: true,
        ...(dbSession ? { session: dbSession } : {}),
      }
    );
  }

  /* =========================================
     RESPONSE
  ========================================= */

  return {
    success: true,
    message:
      "Attendance submitted successfully",
  };
}
