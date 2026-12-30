import { ClassModel } from "./class.model.js";
import { SubjectModel } from "../subjects/subject.model.js";
import { ApiError } from "../../utils/apiError.js";

export async function deleteAllClasses(schoolId) {
  if (!schoolId) throw new ApiError(400, "School context is required");
  const classes = await ClassModel.find({ schoolId }).select("_id");
  const ids = classes.map((item) => item._id);
  if (!ids.length) return { deletedCount: 0, updatedSubjects: 0 };
  const updated = await SubjectModel.updateMany(
    { schoolId, classIds: { $in: ids } },
    { $pull: { classIds: { $in: ids } } }
  );
  const deleted = await ClassModel.deleteMany({ schoolId, _id: { $in: ids } });
  return { deletedCount: deleted.deletedCount || 0, updatedSubjects: updated.modifiedCount || 0 };
}
