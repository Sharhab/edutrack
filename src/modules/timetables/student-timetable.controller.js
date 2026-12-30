import { Student } from "../students/student.model.js";
import { listTimetableService } from "./timetable.service.js";

export async function getStudentTimetableHandler(req, res) {
  const { sessionId, termId, day } = req.query;

  if (!sessionId) {
    return res.status(400).json({
      success: false,
      message: "Session is required.",
    });
  }

  if (!termId) {
    return res.status(400).json({
      success: false,
      message: "Term is required.",
    });
  }

  if (!req.user.studentId) {
    return res.status(403).json({
      success: false,
      message: "This student account is not linked to a student record.",
    });
  }

  const student = await Student.findOne({
    _id: req.user.studentId,
    schoolId: req.tenant.schoolId,
    status: "active",
  }).select("_id classId firstName lastName admissionNumber");

  if (!student) {
    return res.status(404).json({
      success: false,
      message: "Student profile was not found.",
    });
  }

  if (!student.classId) {
    return res.status(400).json({
      success: false,
      message: "No class has been assigned to this student.",
    });
  }

  const entries = await listTimetableService({
    schoolId: req.tenant.schoolId,
    sessionId,
    termId,
    classId: student.classId,
    day,
    isActive: true,
  });

  return res.status(200).json({
    success: true,
    data: entries,
  });
}
