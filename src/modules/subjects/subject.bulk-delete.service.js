import { SubjectModel } from "./subject.model.js";
import { ApiError } from "../../utils/apiError.js";

export async function deleteAllSubjects(schoolId) {
  if (!schoolId) throw new ApiError(400, "School context is required");
  const result = await SubjectModel.deleteMany({ schoolId });
  return { deletedCount: result.deletedCount || 0 };
}
