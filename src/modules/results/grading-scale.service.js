import mongoose from "mongoose";
import { GradingScale } from "./grading-scale.model.js";
import { GradingScaleConfig } from "./grading-scale-config.model.js";
import { ClassModel } from "../classes/class.model.js";
import { ApiError } from "../../utils/apiError.js";

function validateBands(bands) {
  if (!Array.isArray(bands) || bands.length === 0) {
    throw new ApiError(400, "Add at least one grade band.");
  }

  const normalized = bands.map((band) => ({
    grade: String(band.grade ?? "").trim(),
    minScore: Number(band.minScore),
    maxScore: Number(band.maxScore),
    remark: String(band.remark ?? "").trim(),
  }));

  const labels = normalized.map((band) => band.grade.toLowerCase());
  if (new Set(labels).size !== labels.length) {
    throw new ApiError(400, "Each grade label must be unique.");
  }

  for (const band of normalized) {
    if (!band.grade || !band.remark) {
      throw new ApiError(400, "Every grade requires a label and remark.");
    }
    if (
      !Number.isFinite(band.minScore) ||
      !Number.isFinite(band.maxScore) ||
      band.minScore < 0 ||
      band.maxScore > 100 ||
      band.minScore >= band.maxScore
    ) {
      throw new ApiError(400, `Invalid score range for grade ${band.grade}.`);
    }
  }

  normalized.sort((a, b) => a.minScore - b.minScore);

  if (normalized[0].minScore !== 0) {
    throw new ApiError(400, "The grading scale must start at 0 so every score can be graded.");
  }
  if (normalized[normalized.length - 1].maxScore !== 100) {
    throw new ApiError(400, "The grading scale must end at 100 so every score can be graded.");
  }

  // Inclusive integer score bands must be adjacent: e.g. 30–39, then 40–49.
  for (let index = 1; index < normalized.length; index++) {
    const previous = normalized[index - 1];
    const current = normalized[index];

    if (current.minScore <= previous.maxScore) {
      throw new ApiError(
        400,
        `The score ranges for ${previous.grade} and ${current.grade} overlap. Use non-overlapping inclusive ranges.`
      );
    }
    if (current.minScore !== previous.maxScore + 1) {
      throw new ApiError(
        400,
        `There is a gap between ${previous.grade} (ending at ${previous.maxScore}) and ${current.grade} (starting at ${current.minScore}). Every score from 0 to 100 must belong to a grade band.`
      );
    }
  }

  return normalized;
}

function getSchoolId(user) {
  if (!user?.schoolId || !mongoose.Types.ObjectId.isValid(user.schoolId)) {
    throw new ApiError(400, "A valid school context is required.");
  }
  return new mongoose.Types.ObjectId(user.schoolId);
}

async function resolveScope({ schoolId, scope, level, classId }) {
  if (scope === "class") {
    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
      throw new ApiError(400, "A valid class ID is required for class grading.");
    }
    const schoolClass = await ClassModel.findOne({ _id: classId, schoolId }).select("_id level").lean();
    if (!schoolClass) throw new ApiError(404, "Class not found in this school.");
    return { scope: "class", scopeKey: String(schoolClass._id), classId: schoolClass._id, level: String(schoolClass.level || "").trim() };
  }
  if (scope === "level") {
    const normalizedLevel = String(level || "").trim();
    if (!normalizedLevel) throw new ApiError(400, "Academic level is required for level grading.");
    return { scope: "level", scopeKey: normalizedLevel.toLowerCase(), level: normalizedLevel };
  }
  return { scope: "school", scopeKey: "school", level: "" };
}

async function findEffectiveScale(schoolId, { classId, level } = {}) {
  if (classId) {
    if (!mongoose.Types.ObjectId.isValid(classId)) throw new ApiError(400, "Invalid class ID.");
    const schoolClass = await ClassModel.findOne({ _id: classId, schoolId }).select("_id level").lean();
    if (!schoolClass) throw new ApiError(404, "Class not found in this school.");
    const classScale = await GradingScaleConfig.findOne({ schoolId, scope: "class", scopeKey: String(schoolClass._id) }).lean();
    if (classScale?.bands?.length) return { scale: classScale, scope: "class", classId: schoolClass._id, level: schoolClass.level || "", inherited: false };
    level = schoolClass.level || level;
  }
  const normalizedLevel = String(level || "").trim();
  if (normalizedLevel) {
    const levelScale = await GradingScaleConfig.findOne({ schoolId, scope: "level", scopeKey: normalizedLevel.toLowerCase() }).lean();
    if (levelScale?.bands?.length) return { scale: levelScale, scope: "level", level: normalizedLevel, inherited: Boolean(classId) };
  }
  const schoolScale = await GradingScaleConfig.findOne({ schoolId, scope: "school", scopeKey: "school" }).lean();
  if (schoolScale?.bands?.length) return { scale: schoolScale, scope: "school", level: normalizedLevel, inherited: Boolean(classId || normalizedLevel) };
  const legacyScale = await GradingScale.findOne({ schoolId }).lean();
  return { scale: legacyScale, scope: legacyScale?.bands?.length ? "school" : null, level: normalizedLevel, inherited: Boolean(classId || normalizedLevel), legacy: Boolean(legacyScale?.bands?.length) };
}

export async function getSchoolGradingScale(user, options = {}) {
  const schoolId = getSchoolId(user);
  const resolved = await findEffectiveScale(schoolId, options);
  const scale = resolved.scale;
  return {
    configured: Boolean(scale?.bands?.length),
    bands: scale?.bands || [],
    updatedAt: scale?.updatedAt || null,
    scope: resolved.scope || "school",
    inherited: resolved.inherited || false,
    legacy: resolved.legacy || false,
    level: resolved.level || "",
    classId: resolved.classId ? String(resolved.classId) : (options.classId || null),
  };
}

export async function getSchoolGradeBands(schoolId, options = {}) {
  if (!mongoose.Types.ObjectId.isValid(schoolId)) throw new ApiError(400, "A valid school ID is required.");
  const resolved = await findEffectiveScale(new mongoose.Types.ObjectId(schoolId), options);
  return resolved.scale?.bands?.length ? resolved.scale.bands : [];
}

export async function saveSchoolGradingScale(user, input) {
  const schoolId = getSchoolId(user);
  const payload = Array.isArray(input) ? { scope: "school", bands: input } : (input || {});
  const scope = ["school", "level", "class"].includes(payload.scope) ? payload.scope : "school";
  const target = await resolveScope({ schoolId, scope, level: payload.level, classId: payload.classId });
  const validatedBands = validateBands(payload.bands);
  const scale = await GradingScaleConfig.findOneAndUpdate(
    { schoolId, scope: target.scope, scopeKey: target.scopeKey },
    { $set: { schoolId, ...target, bands: validatedBands } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  return {
    configured: true,
    bands: scale.bands,
    updatedAt: scale.updatedAt,
    scope: target.scope,
    level: target.level || "",
    classId: target.classId ? String(target.classId) : null,
    inherited: false,
  };
}
