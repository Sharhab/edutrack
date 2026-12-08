import bcrypt from "bcryptjs";
import { Student } from "../students/student.model.js";
import { User } from "../users/user.model.js";
import { School } from "../schools/school.model.js";
import { generateToken } from "../../utils/generateToken.js";
import { ApiError } from "../../utils/apiError.js";

export async function loginStudent({ tenantSlug, admissionNumber, password }) {
  const normalizedAdmission = String(admissionNumber || "").trim();
  if (!normalizedAdmission || !password) {
    throw new ApiError(400, "Admission number and password are required");
  }

  let student;
  let schoolId;
  if (tenantSlug) {
    const school = await School.findOne({
      slug: String(tenantSlug).trim().toLowerCase(),
      isActive: true,
    }).select("_id settings.allowStudentLogin");
    if (!school || school.settings?.allowStudentLogin === false) {
      throw new ApiError(401, "Invalid school or login credentials");
    }
    schoolId = school._id;
    student = await Student.findOne({
      schoolId,
      admissionNumber: normalizedAdmission,
      status: "active",
    }).select("_id schoolId admissionNumber firstName lastName status");
  } else {
    // Admission numbers are not globally unique. Resolve only a single active
    // match; never guess a school when two schools use the same number.
    const matches = await Student.find({
      admissionNumber: normalizedAdmission,
      status: "active",
    }).select("_id schoolId admissionNumber firstName lastName status").limit(2);
    if (matches.length > 1) {
      throw new ApiError(409, "This admission number is used by more than one school. Contact your school for its secure sign-in link.");
    }
    student = matches[0] ?? null;
    schoolId = student?.schoolId;
    if (schoolId) {
      const school = await School.findOne({ _id: schoolId, isActive: true }).select("_id settings.allowStudentLogin");
      if (!school || school.settings?.allowStudentLogin === false) student = null;
    }
  }

  if (!student || !schoolId) throw new ApiError(401, "Invalid admission number or password");

  const user = await User.findOne({
    schoolId,
    studentId: student._id,
    role: "student",
    isActive: true,
  });
  if (!user?.passwordHash) throw new ApiError(401, "Student login has not been set up");
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw new ApiError(401, "Invalid admission number or password");

  user.lastLogin = new Date();
  await user.save();
  const token = generateToken(user);
  return {
    token,
    user: {
      _id: String(user._id),
      schoolId: String(schoolId),
      studentId: String(student._id),
      firstName: student.firstName,
      lastName: student.lastName,
      email: user.email,
      mustChangePassword: Boolean(user.mustChangePassword),
      role: "student",
      admissionNumber: student.admissionNumber,
    },
  };
}
