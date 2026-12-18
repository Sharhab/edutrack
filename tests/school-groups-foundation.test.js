import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { School } from "../src/modules/schools/school.model.js";
import { SchoolGroup } from "../src/modules/school-groups/school-group.model.js";
import { GroupMembership } from "../src/modules/school-groups/group-membership.model.js";

test("standalone schools remain valid without a group association", () => {
  const school = new School({
    name: "Standalone School",
    slug: "standalone-school",
    email: "admin@standalone.example",
  });

  assert.equal(school.groupId, null);
  assert.equal(school.validateSync(), undefined);
});

test("school group requires a valid owner and slug", () => {
  const group = new SchoolGroup({
    name: "North Education Group",
    slug: "north-education-group",
    ownerUserId: new mongoose.Types.ObjectId(),
  });

  assert.equal(group.validateSync(), undefined);
});

test("group membership requires a group, user, and supported role", () => {
  const membership = new GroupMembership({
    groupId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    role: "owner",
  });

  assert.equal(membership.validateSync(), undefined);
});

test("group membership rejects unsupported roles", () => {
  const membership = new GroupMembership({
    groupId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    role: "school_admin",
  });

  assert.ok(membership.validateSync());
});
