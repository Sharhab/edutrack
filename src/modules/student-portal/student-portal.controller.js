
import mongoose from "mongoose";
import { Student } from "../students/student.model.js";
import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { ClassModel } from "../classes/class.model.js";
import { SubjectModel } from "../subjects/subject.model.js";
import { ApiError } from "../../utils/apiError.js";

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


export async function getStudentAcademicContextHandler(req, res) {
  if (req.user.role !== "student" || !req.user.schoolId || !req.user.studentId) {
    throw new ApiError(403, "Student account is not linked to an active school profile");
  }

  const student = await Student.findOne({
    _id: req.user.studentId,
    schoolId: req.user.schoolId,
  }).select("_id");

  if (!student) {
    throw new ApiError(404, "Linked student profile was not found");
  }

  const [sessions, terms] = await Promise.all([
    Session.find({ schoolId: req.user.schoolId }).sort({ createdAt: -1 }),
    Term.find({ schoolId: req.user.schoolId }).sort({ createdAt: -1 }),
  ]);

  const session = sessions.find((item) => item.isCurrent) ||
    sessions.find((item) => item.isActive) || sessions[0] || null;
  const term = terms.find((item) =>
    session && String(item.sessionId) === String(session._id) && item.isCurrent
  ) || terms.find((item) =>
    session && String(item.sessionId) === String(session._id) && item.isActive
  ) || terms.find((item) =>
    session && String(item.sessionId) === String(session._id)
  ) || null;

  return res.status(200).json({
    success: true,
    data: { sessions, terms, session, term },
  });
}


/**
 * Return only the authenticated student's assigned class and its active subjects.
 * Class and subject queries are constrained to the student's school.
 */
export async function getMyStudentClassesHandler(req, res) {
  if (req.user.role !== "student" || !req.user.schoolId || !req.user.studentId) {
    throw new ApiError(403, "Student account is not linked to an active school profile");
  }

  if (!mongoose.Types.ObjectId.isValid(String(req.user.studentId))) {
    throw new ApiError(403, "Invalid student account link");
  }

  const student = await Student.findOne({
    _id: req.user.studentId,
    schoolId: req.user.schoolId,
    status: "active",
  }).select("_id classId");

  if (!student) {
    throw new ApiError(404, "Active student profile was not found");
  }

  if (!student.classId) {
    return res.status(200).json({
      success: true,
      data: { class: null, subjects: [] },
    });
  }

  const assignedClass = await ClassModel.findOne({
    _id: student.classId,
    schoolId: req.user.schoolId,
    isActive: true,
  }).select("name level code");

  if (!assignedClass) {
    return res.status(200).json({
      success: true,
      data: { class: null, subjects: [] },
    });
  }

  const subjects = await SubjectModel.find({
    schoolId: req.user.schoolId,
    classIds: assignedClass._id,
    isActive: true,
  })
    .select("name code description category isCore")
    .sort({ name: 1 })
    .lean();

  return res.status(200).json({
    success: true,
    data: {
      class: {
        id: assignedClass._id,
        name: assignedClass.name,
        level: assignedClass.level,
        code: assignedClass.code,
      },
      subjects,
    },
  });
}
