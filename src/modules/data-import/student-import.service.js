import mongoose from "mongoose";
import { Student } from "../students/student.model.js";
import { School } from "../schools/school.model.js";
import { ClassModel } from "../classes/class.model.js";

const clean = (value) => String(value ?? "").trim();
const validGender = (value) => {
  const normalized = clean(value).toLowerCase();
  if (!normalized) return undefined;
  if (["m", "male", "boy"].includes(normalized)) return "male";
  if (["f", "female", "girl"].includes(normalized)) return "female";
  throw new Error("Gender must be Male or Female");
};

function parseDate(value) {
  const raw = clean(value);
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw new Error("Date of birth is not a valid date");
  return date;
}

export async function executeSmartStudentImport(rows, schoolId) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("No reviewed student rows were submitted");
  if (rows.length > 2000) throw new Error("A maximum of 2,000 rows can be imported at once");

  const school = await School.findById(schoolId).select("_id isActive settings.allowStudentLogin");
  if (!school || school.isActive === false) throw new Error("School not found or inactive");

  const created = [];
  const failed = [];
  const seen = new Set();

  for (const row of rows) {
    const rowNumber = Number(row.rowNumber) || null;
    let student;
    try {
      const admissionNumber = clean(row.admissionNumber);
      const firstName = clean(row.firstName);
      const lastName = clean(row.lastName);
      const classId = clean(row.classId);
      const className = clean(row.className);

      if (!admissionNumber) throw new Error("Admission number is required");
      if (firstName.length < 2 || lastName.length < 2) throw new Error("First and last name are required");
      if (seen.has(admissionNumber.toLowerCase())) throw new Error("Admission number is repeated in this import");
      seen.add(admissionNumber.toLowerCase());

      const existing = await Student.findOne({ schoolId, admissionNumber }).select("_id");
      if (existing) throw new Error("Admission number already exists in this school");

      let safeClassId = null;
      if (classId) {
        if (!mongoose.Types.ObjectId.isValid(classId)) throw new Error("Selected class ID is invalid");
        const classDoc = await ClassModel.findOne({ _id: classId, schoolId }).select("_id");
        if (!classDoc) throw new Error("Selected class does not belong to this school");
        safeClassId = classDoc._id;
      } else if (className) {
        const normalized = className.toLowerCase().replace(/[^a-z0-9]/g, "");
        const schoolClasses = await ClassModel.find({ schoolId }).select("_id name").lean();
        const matches = schoolClasses.filter((item) =>
          String(item.name || "").toLowerCase().replace(/[^a-z0-9]/g, "") === normalized
        );
        if (matches.length > 1) throw new Error("Class name is ambiguous; choose the correct class before importing");
        if (matches.length === 1) safeClassId = matches[0]._id;
        // An unmatched class is allowed; import the student without a class assignment.
      }

      const gender = validGender(row.gender);
      const dateOfBirth = parseDate(row.dateOfBirth);
      student = await Student.create({
        schoolId,
        admissionNumber,
        firstName,
        middleName: clean(row.middleName),
        lastName,
        ...(gender ? { gender } : {}),
        dateOfBirth,
        classId: safeClassId,
        phone: clean(row.phone),
        email: clean(row.email).toLowerCase(),
        status: "active",
      });
      created.push({
        rowNumber,
        studentId: String(student._id),
        admissionNumber: student.admissionNumber,
        student: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "),
        classAssigned: Boolean(safeClassId),
        loginAccountCreated: false,
      });
    } catch (error) {
      failed.push({
        rowNumber,
        admissionNumber: clean(row.admissionNumber),
        student: [clean(row.firstName), clean(row.lastName)].filter(Boolean).join(" "),
        error: error.message || "Unable to import this row",
      });
    }
  }

  return {
    total: rows.length,
    created: created.length,
    failed: failed.length,
    loginAccountsCreated: 0,
    loginAccountsNote: school.settings?.allowStudentLogin === false
      ? "Student login is disabled for this school."
      : "Student records were imported without issuing passwords. Use the existing Generate Student Login Accounts action after reviewing the imported records.",
    results: [...created, ...failed],
  };
}
