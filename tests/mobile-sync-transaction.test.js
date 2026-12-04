import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createMobileOperationProcessor } from "../src/modules/mobile-sync/mobile-sync.service.js";

const user = {
  _id: "teacher-1",
  schoolId: "school-1",
  role: "teacher",
};
const input = {
  operationId: "offline-op-0001",
  feature: "attendance-register",
  operation: "save-class-register",
  payload: {
    classId: "class-1",
    sessionId: "session-1",
    termId: "term-1",
    attendance: [{ studentId: "student-1", status: "present" }],
  },
};

function requestHash() {
  return createHash("sha256")
    .update(JSON.stringify({
      feature: input.feature,
      operation: input.operation,
      payload: input.payload,
    }))
    .digest("hex");
}

function duplicateKeyError() {
  return Object.assign(new Error("duplicate"), {
    code: 11000,
    keyPattern: { schoolId: 1, userId: 1, operationId: 1 },
  });
}

function harness({ createError, existing } = {}) {
  const events = [];
  let savedOperation;
  const session = {
    async withTransaction(callback) {
      events.push("transaction:start");
      await callback();
      events.push("transaction:commit");
    },
    async endSession() {
      events.push("session:end");
    },
  };
  const OperationModel = {
    async create(records, options) {
      events.push(["operation:create", options.session === session]);
      if (createError) throw createError;
      savedOperation = {
        ...records[0],
        async save(saveOptions) {
          events.push(["operation:save", saveOptions.session === session, this.status]);
        },
      };
      return [savedOperation];
    },
    findOne() {
      return {
        select() {
          return Promise.resolve(existing || null);
        },
      };
    },
  };
  const submitAttendance = async (_userId, payload, options) => {
    events.push(["attendance:write", payload === input.payload, options.session === session]);
    return { success: true };
  };
  const process = createMobileOperationProcessor({
    startSession: async () => session,
    OperationModel,
    submitAttendance,
  });
  return { process, events, getSavedOperation: () => savedOperation };
}

test("commits operation record, attendance writes and result in one transaction", async () => {
  const h = harness();
  const result = await h.process(user, input);

  assert.equal(result.status, "synced");
  assert.equal(result.duplicate, false);
  assert.deepEqual(h.events, [
    "transaction:start",
    ["operation:create", true],
    ["attendance:write", true, true],
    ["operation:save", true, "completed"],
    "transaction:commit",
    "session:end",
  ]);
  assert.equal(h.getSavedOperation().status, "completed");
});

test("returns stored result for an identical completed operation without rewriting attendance", async () => {
  const existing = {
    operationId: input.operationId,
    payloadHash: requestHash(),
    status: "completed",
    result: { success: true, previous: true },
  };
  const h = harness({ createError: duplicateKeyError(), existing });
  const result = await h.process(user, input);

  assert.equal(result.duplicate, true);
  assert.deepEqual(result.result, existing.result);
  assert.equal(h.events.some((event) => Array.isArray(event) && event[0] === "attendance:write"), false);
});

test("rejects reuse of an operation ID with a different payload", async () => {
  const existing = {
    operationId: input.operationId,
    payloadHash: "not-the-request-hash",
    status: "completed",
    result: {},
  };
  const h = harness({ createError: duplicateKeyError(), existing });

  await assert.rejects(
    h.process(user, input),
    (error) => error.statusCode === 409
  );
  assert.equal(h.events.some((event) => Array.isArray(event) && event[0] === "attendance:write"), false);
});

test("rejects non-teacher or unscoped callers before opening a transaction", async () => {
  const h = harness();
  await assert.rejects(
    h.process({ ...user, role: "school_admin" }, input),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    h.process({ ...user, schoolId: null }, input),
    (error) => error.statusCode === 403
  );
  assert.deepEqual(h.events, []);
});

test("does not misclassify unrelated duplicate-key errors as operation replays", async () => {
  const unrelatedDuplicate = Object.assign(new Error("attendance index conflict"), {
    code: 11000,
    keyPattern: { schoolId: 1, studentId: 1, classId: 1, date: 1 },
  });
  const h = harness({ createError: unrelatedDuplicate });

  await assert.rejects(h.process(user, input), (error) => error === unrelatedDuplicate);
});
