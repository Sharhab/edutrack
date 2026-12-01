import mongoose from "mongoose";

const studentAdmissionCounterSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
    },
    year: { type: Number, required: true },
    sequence: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

studentAdmissionCounterSchema.index(
  { schoolId: 1, year: 1 },
  { unique: true }
);

export const StudentAdmissionCounter = mongoose.model(
  "StudentAdmissionCounter",
  studentAdmissionCounterSchema
);

export default StudentAdmissionCounter;
