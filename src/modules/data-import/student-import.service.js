import mongoose from "mongoose";
import { Student } from "../students/student.model.js";
import { School } from "../schools/school.model.js";
import { ClassModel } from "../classes/class.model.js";

const clean = (value) => typeof value === "string" ? value.trim() : "";
const normalizeGender = (value) => {
  const normalized = clean(value).toLowerCase();
  if (!normalized) return undefined;
  if (["m", "male", "boy"].includes(normalized)) return "male";
  if (["f", "female", "girl"].includes(normalized)) return "female";
  throw new Error("Gender must be Male or Female");
};

function parseDate(value) {
  const raw = clean(value);
  if (!raw) return null;
  let date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split("-").map(Number);
    date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new Error("Date of birth is not a valid calendar date");
    }
  } else {
    date = new Date(raw);
  }
  if (Number.isNaN(date.getTime())) throw new Error("Date of birth is not a valid date");
  if (date.getTime() > Date.now()) throw new Error("Date of birth cannot be in the future");
  return date;
}

function normalizeAdmission(value) {
  const admission = clean(value);
  if (!admission) throw new Error("Admission number is required");
  if (admission.length > 64) throw new Error("Admission number must not exceed 64 characters");
  return admission;
}

function validateRowShape(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    throw new Error("Invalid student row");
  }
  for (const field of ["admissionNumber", "firstName", "middleName", "lastName", "gender", "dateOfBirth", "classId", "className", "phone", "email"]) {
    if (row[field] !== undefined && row[field] !== null && typeof row[field] !== "string") {
      throw new Error("Invalid value supplied for " + field);
    }
  }
}

export async function executeSmartStudentImport(rows, schoolId) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("No reviewed student rows were submitted");
  if (rows.length > 2000) throw new Error("A maximum of 2,000 rows can be imported at once");
  if (!mongoose.Types.ObjectId.isValid(String(schoolId || ""))) throw new Error("Valid school context is required");

  const school = await School.findById(schoolId).select("_id isActive settings.allowStudentLogin");
  if (!school || school.isActive === false) throw new Error("School not found or inactive");

  const [schoolClasses, existingStudents] = await Promise.all([
    ClassModel.find({ schoolId }).select("_id name").lean(),
    Student.find({ schoolId }).select("admissionNumber").lean(),
  ]);
  const classById = new Map(schoolClasses.map((item) => [String(item._id), item]));
  const classByNormalizedName = new Map();
  for (const item of schoolClasses) {
    const key = String(item.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!classByNormalizedName.has(key)) classByNormalizedName.set(key, []);
    classByNormalizedName.get(key).push(item);
  }

  const created = [];
  const failed = [];
  const seen = new Set(existingStudents.map((item) => clean(item.admissionNumber).toLowerCase()).filter(Boolean));

  for (const row of rows) {
    const rowNumber = Number.isInteger(Number(row?.rowNumber)) ? Number(row.rowNumber) : null;
    try {
      validateRowShape(row);
      const admissionNumber = normalizeAdmission(row.admissionNumber);
      const firstName = clean(row.firstName);
      const middleName = clean(row.middleName);
      const lastName = clean(row.lastName);
      const email = clean(row.email).toLowerCase();
      const phone = clean(row.phone);

      if (firstName.length < 2 || firstName.length > 100) throw new Error("First name must be between 2 and 100 characters");
      if (lastName.length < 2 || lastName.length > 100) throw new Error("Last name must be between 2 and 100 characters");
      if (middleName.length > 100) throw new Error("Middle name must not exceed 100 characters");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email address is invalid");
      if (phone.length > 30) throw new Error("Phone number must not exceed 30 characters");

      const admissionKey = admissionNumber.toLowerCase();
      if (seen.has(admissionKey)) throw new Error("Admission number already exists or is repeated in this import");

      const gender = normalizeGender(row.gender);
      const dateOfBirth = parseDate(row.dateOfBirth);

      let safeClassId = null;
      const classId = clean(row.classId);
      const className = clean(row.className);
      if (classId) {
        if (!mongoose.Types.ObjectId.isValid(classId)) throw new Error("Selected class ID is invalid");
        const selectedClass = classById.get(classId);
        if (!selectedClass) throw new Error("Selected class does not belong to this school");
        safeClassId = selectedClass._id;
      } else if (className) {
        const key = className.toLowerCase().replace(/[^a-z0-9]/g, "");
        const matches = classByNormalizedName.get(key) || [];
        if (matches.length > 1) throw new Error("Class name is ambiguous; choose the correct class before importing");
        if (matches.length === 1) safeClassId = matches[0]._id;
        else throw new Error("Class does not match an existing class in this school. Create the class first.");
      }

      if (!safeClassId) throw new Error("A class is required. Create the class in EduTrack before importing students.");

      // The unique schoolId/admissionNumber index is the final concurrency guard.
      const student = await Student.create({
        schoolId,
        admissionNumber,
        firstName,
        middleName,
        lastName,
        ...(gender ? { gender } : {}),
        dateOfBirth,
        classId: safeClassId,
        phone,
        email,
        status: "active",
      });
      seen.add(admissionKey);
      created.push({
        rowNumber,
        studentId: String(student._id),
        admissionNumber: student.admissionNumber,
        student: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "),
        classAssigned: Boolean(safeClassId),
        loginAccountCreated: false,
      });
    } catch (error) {
      const message = error?.code === 11000
        ? "Admission number already exists in this school"
        : error.message || "Unable to import this row";
      failed.push({
        rowNumber,
        admissionNumber: clean(row?.admissionNumber),
        student: [clean(row?.firstName), clean(row?.lastName)].filter(Boolean).join(" "),
        error: message,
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
