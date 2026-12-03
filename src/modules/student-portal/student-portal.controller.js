
import mongoose from "mongoose";
import { Student } from "../students/student.model.js";
import { ApiError } from "../../utils/apiError.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { School } from "../schools/school.model.js";

export async function getMyStudentProfileHandler(req, res) {
  if (req.user.role !== "student") {
    throw new ApiError(403, "Student access only");
  }

  if (!req.user.schoolId || !req.user.studentId) {
    throw new ApiError(
      403,
      "This student account is not linked to a student record"
    );
  }

  if (!mongoose.Types.ObjectId.isValid(String(req.user.studentId))) {
    throw new ApiError(403, "Invalid student account link");
  }

  const student = await Student.findOne({
    _id: req.user.studentId,
    schoolId: req.user.schoolId,
    status: "active",
  })
    .select(
      "firstName middleName lastName admissionNumber gender classId status"
    )
    .populate("classId", "name level code");

  if (!student) {
    throw new ApiError(
      404,
      "Active student profile or assigned class was not found"
    );
  }

  return res.status(200).json({
    success: true,
    message: "Student profile fetched successfully",
    data: {
      id: student._id,
      firstName: student.firstName,
      middleName: student.middleName,
      lastName: student.lastName,
      fullName: [
        student.firstName,
        student.middleName,
        student.lastName,
      ]
        .filter(Boolean)
        .join(" "),
      admissionNumber: student.admissionNumber,
      gender: student.gender,
      class: student.classId
        ? {
            id: student.classId._id,
            name: student.classId.name,
            level: student.classId.level,
            code: student.classId.code,
          }
        : null,
    },
  });
}


// Read-only academic context for the signed-in student mobile timetable.
export async function getMyAcademicContextHandler(req, res) {
  if (req.user.role !== "student" || !req.user.schoolId || !req.user.studentId) {
    throw new ApiError(403, "Student academic context is unavailable");
  }

  const school = await School.findById(req.user.schoolId)
    .select("currentSession currentTerm")
    .lean();

  if (!school) throw new ApiError(404, "School not found");

  const [sessions, terms] = await Promise.all([
    Session.find({ schoolId: req.user.schoolId }).sort({ createdAt: -1 }).lean(),
    Term.find({ schoolId: req.user.schoolId }).sort({ createdAt: -1 }).lean(),
  ]);

  let session = sessions.find((item) => item.isCurrent) || sessions.find((item) => item.isActive) || null;
  if (!session && school.currentSession) {
    session = sessions.find((item) => item.name === school.currentSession) || null;
  }

  let term = null;
  if (session) {
    term = terms.find((item) =>
      String(item.sessionId) === String(session._id) && item.isCurrent
    ) || terms.find((item) =>
      String(item.sessionId) === String(session._id) && item.isActive
    ) || null;

    if (!term && school.currentTerm) {
      term = terms.find((item) =>
        String(item.sessionId) === String(session._id) && item.name === school.currentTerm
      ) || null;
    }
  }

  return res.status(200).json({
    success: true,
    message: "Student academic context fetched successfully",
    data: { session, term, sessions, terms },
  });
}
