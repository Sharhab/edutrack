import { parseImportFile } from "./data-import.parser.js";
import { ClassModel } from "../classes/class.model.js";
import { Student } from "../students/student.model.js";
import { School } from "../schools/school.model.js";
import { executeSmartStudentImport } from "./student-import.service.js";
import { StudentAdmissionCounter } from "./student-admission-counter.model.js";

const normalizeClass = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

async function nextAdmissionNumbers(schoolId, count) {
  if (!count) return [];

  const year = new Date().getFullYear();
  const pattern = new RegExp("^SCH/" + year + "/(\\d+)$", "i");
  const existing = await Student.find({ schoolId, admissionNumber: pattern })
    .select("admissionNumber")
    .lean();

  let highest = 0;
  for (const item of existing) {
    const match = String(item.admissionNumber || "").match(pattern);
    if (match) highest = Math.max(highest, Number(match[1]));
  }

  const filter = { schoolId, year };

  // Initialize the school/year counter separately from the increment.
  // MongoDB rejects $setOnInsert and $inc when both target "sequence"
  // in the same update document.
  try {
    await StudentAdmissionCounter.findOneAndUpdate(
      filter,
      { $setOnInsert: { sequence: highest } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    // Another request may win the unique school/year insert race.
    if (error?.code !== 11000) throw error;
  }

  // Keep the counter at least as high as existing admission numbers,
  // then reserve this batch atomically. $max and $inc are separate
  // operations to avoid conflicting updates to the same field.
  await StudentAdmissionCounter.updateOne(filter, {
    $max: { sequence: highest },
  });

  const counter = await StudentAdmissionCounter.findOneAndUpdate(
    filter,
    { $inc: { sequence: count } },
    { new: true }
  );

  if (!counter) throw new Error("Could not reserve student admission numbers.");

  const first = counter.sequence - count + 1;
  return Array.from(
    { length: count },
    (_, index) => "SCH/" + year + "/" + String(first + index).padStart(4, "0")
  );
}

export async function previewSmartStudentImport(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Please upload a CSV, XLSX or DOCX file." });
    let columnMapping = {};
    try { columnMapping = req.body?.columnMapping ? JSON.parse(req.body.columnMapping) : {}; }
    catch { return res.status(400).json({ success: false, message: "Column mapping must be valid JSON." }); }
    const rows = await parseImportFile(req.file.buffer, req.file.originalname, columnMapping);
    if (!rows.length) return res.status(400).json({ success: false, message: "No data rows were found." });
    if (rows.length > 2000) return res.status(400).json({ success: false, message: "Please import no more than 2,000 rows at a time." });

    const schoolId = req.user.schoolId;
    const [classes, school] = await Promise.all([
      ClassModel.find({ schoolId }).select("_id name").lean(),
      School.findById(schoolId).select("name slug").lean(),
    ]);
    if (!classes.length) {
      return res.status(409).json({ success: false, message: "Create at least one class in EduTrack before importing students." });
    }
    const missingAdmission = rows.filter((row) => !row.admissionNumber);
    const generated = await nextAdmissionNumbers(schoolId, missingAdmission.length);
    let generatedIndex = 0;

    const preview = rows.map((row, index) => {
      const warnings = [];
      const firstName = row.firstName.trim();
      const lastName = row.lastName.trim();
      if (!firstName || !lastName) warnings.push("First and last name are required");
      if (!row.gender) warnings.push("Gender not supplied");
      if (!row.dateOfBirth) warnings.push("Date of birth not supplied");
      let matchedClass = null;
      if (row.className) {
        const candidates = classes.filter((item) => normalizeClass(item.name) === normalizeClass(row.className));
        if (candidates.length === 1) matchedClass = candidates[0];
        else if (candidates.length > 1) warnings.push("Class name matches more than one school class");
        else warnings.push("Class does not match an existing school class");
      } else warnings.push("Class not supplied");
      const admissionNumber = row.admissionNumber || generated[generatedIndex++];
      return {
        rowNumber: index + 2,
        ...row,
        firstName,
        lastName,
        admissionNumber,
        admissionNumberGenerated: !row.admissionNumber,
        classId: matchedClass ? String(matchedClass._id) : null,
        matchedClassName: matchedClass ? matchedClass.name : "",
        status: !firstName || !lastName ? "invalid" : warnings.length ? "incomplete" : "ready",
        warnings,
      };
    });

    const suppliedNumbers = preview.map((row) => row.admissionNumber).filter(Boolean);
    const duplicateWithinFile = new Set(suppliedNumbers.filter((value, i) => suppliedNumbers.indexOf(value) !== i));
    const existingNumbers = await Student.find({ schoolId, admissionNumber: { $in: suppliedNumbers } }).select("admissionNumber").lean();
    const existingSet = new Set(existingNumbers.map((item) => item.admissionNumber));
    for (const row of preview) {
      if (duplicateWithinFile.has(row.admissionNumber)) {
        row.status = "duplicate";
        row.warnings.push("Admission number appears more than once in this file");
      } else if (existingSet.has(row.admissionNumber)) {
        row.status = "duplicate";
        row.warnings.push("Admission number already exists in this school");
      }
    }

    return res.json({
      success: true,
      message: "Import preview created. No student records have been saved.",
      data: {
        schoolName: school ? school.name : "",
        total: preview.length,
        ready: preview.filter((r) => r.status === "ready").length,
        incomplete: preview.filter((r) => r.status === "incomplete").length,
        invalid: preview.filter((r) => r.status === "invalid").length,
        duplicates: preview.filter((r) => r.status === "duplicate").length,
        headers: [...new Set(rows.flatMap((row) => row.__sourceHeaders || []))],
        rows: preview,
      },
    });
  } catch (error) {
    next(error);
  }
}


export async function executeSmartStudentImportHandler(req, res, next) {
  try {
    const rows = req.body?.rows;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: "Reviewed import rows are required." });
    }
    const data = await executeSmartStudentImport(rows, req.user.schoolId);
    return res.status(200).json({
      success: true,
      message: "Student import processing completed.",
      data,
    });
  } catch (error) {
    next(error);
  }
}
