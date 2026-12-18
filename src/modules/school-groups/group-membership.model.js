import mongoose from "mongoose";

const groupMembershipSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolGroup",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["owner", "group_admin", "branch_admin"],
      required: true,
    },
    // Branch IDs are explicit grants. An empty list does not mean all branches.
    branchIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "School" }],
      default: [],
    },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

groupMembershipSchema.index({ groupId: 1, userId: 1 }, { unique: true });
groupMembershipSchema.index({ userId: 1, isActive: 1 });

export const GroupMembership =
  mongoose.models.GroupMembership ||
  mongoose.model("GroupMembership", groupMembershipSchema);

export default GroupMembership;
