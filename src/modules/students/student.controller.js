import {
  createStudentSchema,
  updateStudentSchema,
  bulkUpsertStudentSchema,
} from "./student.validation.js";
import {
  createStudent,
  deleteStudent,
  getStudentById,
  listStudents,
  updateStudent,
   bulkUpsertStudents,
  generateMissingStudentLoginAccounts,
  resetStudentPassword,
  regenerateStudentLoginCredentials,
  bulkAssignStudentClasses,
} from "./student.service.js";
import { logSchoolAdminActivity } from "../school-monitoring/school-admin-activity.service.js";

export async function bulkUpsertStudentsHandler(req, res, next) {
  try {
    const schoolId = req.user.schoolId;
    const parsed = bulkUpsertStudentSchema.parse(req.body);

    const result = await bulkUpsertStudents(
      parsed.students,
      schoolId
    );

    await logSchoolAdminActivity({
  user: req.user,
  action: "students_bulk_imported",
  module: "students",
  description: "Processed a bulk student import",
  entityType: "Student",
  metadata: {
    submittedCount: parsed.students.length,
  },
});
    return res.status(200).json({
      success: true,
      message: "Students bulk processed successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}


export async function regenerateStudentLoginCredentialsHandler(
  req,
  res,
  next
) {
  try {
    const { classId, offset = 0 } = req.body || {};

    const data = await regenerateStudentLoginCredentials(
      req.user.schoolId,
      { classId, offset }
    );

    await logSchoolAdminActivity({
      user: req.user,
      action: "student_login_credentials_regenerated",
      module: "students",
      description: "Regenerated student login credentials",
      entityType: "Student",
      metadata: {
        classId: classId || null,
        processed: data.processed,
        regenerated: data.regenerated,
        failed: data.failed,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Student login credential regeneration completed",
      data,
    });
  } catch (error) {
    next(error);
  }
}
export async function generateStudentLoginAccountsHandler(req, res) {
  const data = await generateMissingStudentLoginAccounts(
    req.user.schoolId
  );

  return res.status(200).json({
    success: true,
    message: "Student login account generation completed",
    data,
  });
}
export async function createStudentHandler(req, res) {
  const parsed = createStudentSchema.parse(req.body);

  const data = await createStudent(parsed, req.user.schoolId);

  await logSchoolAdminActivity({
    user: req.user,
    action: "student_created",
    module: "students",
    description: "Enrolled a new student",
    entityId: data?._id,
    entityType: "Student",
    metadata: {
      admissionNumber: data?.admissionNumber || null,
    },
  });

  res.status(201).json({
    success: true,
    message: "Student created successfully",
    data,
  });
}

export async function listStudentsHandler(req, res) {
  const data = await listStudents(req.user.schoolId, req.query);

  res.json({
    success: true,
    message: "Students fetched successfully",
    data,
  });
}

export async function listStudentsByClassHandler(req, res) {
  const data = await listStudents(
    req.user.schoolId,
    {
      ...req.query,
      classId: req.params.classId,
    }
  );

  res.json({
    success: true,
    message: "Students fetched successfully",
    data,
  });
}
export async function getStudentHandler(req, res) {
  const data = await getStudentById(req.params.id, req.user.schoolId);

  res.json({
    success: true,
    message: "Student fetched successfully",
    data,
  });
}

export async function updateStudentHandler(req, res) {
  const parsed = updateStudentSchema.parse(req.body);

  const data = await updateStudent(
    req.params.id,
    parsed,
    req.user.schoolId
  );

  await logSchoolAdminActivity({
    user: req.user,
    action: "student_updated",
    module: "students",
    description: "Updated a student record",
    entityId: data?._id || req.params.id,
    entityType: "Student",
  });

  res.json({
    success: true,
    message: "Student updated successfully",
    data,
  });
}


export async function deleteStudentHandler(req, res) {
  const data = await deleteStudent(
    req.params.id,
    req.user.schoolId
  );

  await logSchoolAdminActivity({
    user: req.user,
    action: "student_deleted",
    module: "students",
    description: "Deleted a student record",
    entityId: req.params.id,
    entityType: "Student",
  });

  res.json({
    success: true,
    message: "Student deleted successfully",
    data,
  });
}


export async function resetStudentPasswordHandler(req, res, next) {
  try {
    const { temporaryPassword } = req.body;

    if (
      typeof temporaryPassword !== "string" ||
      temporaryPassword.length < 12 ||
      temporaryPassword.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "Temporary password must be between 12 and 128 characters",
      });
    }

    const data = await resetStudentPassword(
      req.params.id,
      req.user.schoolId,
      temporaryPassword
    );

    await logSchoolAdminActivity({
      user: req.user,
      action: "student_password_reset",
      module: "students",
      description: "Reset a student's login password",
      entityId: data.studentId,
      entityType: "Student",
      metadata: {
        admissionNumber: data.admissionNumber,
        passwordReset: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Student password reset successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
}




/**
 * Export the authenticated school's student register as an Excel-compatible CSV.
 * Supports the same search, class and status filters as the student list.
 */
export async function exportStudentsHandler(req, res) {
  const students = await listStudents(req.user.schoolId, req.query);
  const columns = [
    ["Admission Number", (student) => student.admissionNumber],
    ["First Name", (student) => student.firstName],
    ["Middle Name", (student) => student.middleName],
    ["Last Name", (student) => student.lastName],
    ["Gender", (student) => student.gender],
    ["Class", (student) => student.classId?.name || ""],
    ["Status", (student) => student.status],
    ["Date of Birth", (student) => student.dateOfBirth],
    ["Enrollment Date", (student) => student.enrollmentDate],
    ["Phone", (student) => student.phone],
    ["Email", (student) => student.email],
    ["Address", (student) => student.address],
  ];

  const escapeCell = (value) => {
    let text = value instanceof Date
      ? value.toISOString().slice(0, 10)
      : value == null
        ? ""
        : String(value);
    if (/^[\\s]*[=+@\\-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };

  const csv = [
    columns.map(([label]) => escapeCell(label)).join(","),
    ...students.map((student) =>
      columns.map(([, read]) => escapeCell(read(student))).join(",")
    ),
  ].join("\r\n");

  const filename = "edutrack-student-register-" +
    new Date().toISOString().slice(0, 10) + ".csv";

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.status(200).send("\\uFEFF" + csv);
}


export async function bulkAssignStudentClassesHandler(req, res, next) {
  try {
    const assignments = req.body?.assignments;
    const data = await bulkAssignStudentClasses(assignments, req.user.schoolId);

    await logSchoolAdminActivity({
      user: req.user,
      action: "students_bulk_class_assigned",
      module: "students",
      description: "Assigned or moved existing students between classes",
      entityType: "Student",
      metadata: { requested: data.requested, assigned: data.assigned, classBreakdown: data.classBreakdown },
    });

    return res.status(200).json({
      success: true,
      message: "Student class assignments completed",
      data,
    });
  } catch (error) {
    next(error);
  }
}
