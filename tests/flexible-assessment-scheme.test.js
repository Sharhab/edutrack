import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { Result } from "../src/modules/results/result.model.js";
import { calculateDynamicResultFields } from "../src/modules/results/assessment-calculation.service.js";

const id = () => new mongoose.Types.ObjectId();

function buildResult(overrides = {}) {
  return new Result({
    schoolId: id(),
    studentId: id(),
    classId: id(),
    subjectId: id(),
    sessionId: id(),
    termId: id(),
    enteredBy: id(),
    ...overrides,
  });
}

test("legacy result fields accept component marks above old hardcoded limits", () => {
  const result = buildResult({
    ca1: 20,
    ca2: 30,
    assignment: 25,
    exam: 25,
    total: 100,
  });

  const error = result.validateSync();
  assert.equal(error, undefined);
});

test("school scheme can omit CA1 and assignment and allocate 40 marks to CA2", () => {
  const scheme = {
    version: 2,
    totalMax: 100,
    components: [
      { key: "ca2", label: "Continuous Assessment", maxScore: 40, enabled: true },
      { key: "exam", label: "Examination", maxScore: 60, enabled: true },
      { key: "ca1", label: "CA1", maxScore: 10, enabled: false },
      { key: "assignment", label: "Assignment", maxScore: 10, enabled: false },
    ],
  };

  const calculated = calculateDynamicResultFields({
    scores: { ca2: 30, exam: 55 },
    scheme,
    gradeBands: [],
  });

  assert.equal(calculated.total, 85);
  assert.equal(calculated.scores.ca2, 30);
  assert.equal(calculated.scores.exam, 55);
  assert.equal(calculated.ca2, 30);
  assert.equal(calculated.ca1, undefined);
  assert.equal(calculated.assignment, undefined);
  assert.equal(calculated.assessmentScheme.components.length, 2);
});

test("custom assessment component keys are supported without legacy field limits", () => {
  const scheme = {
    version: 1,
    totalMax: 100,
    components: [
      { key: "class_test", label: "Class Test", maxScore: 40, enabled: true },
      { key: "project", label: "Project", maxScore: 20, enabled: true },
      { key: "exam", label: "Examination", maxScore: 40, enabled: true },
    ],
  };

  const calculated = calculateDynamicResultFields({
    scores: { class_test: 35, project: 18, exam: 36 },
    scheme,
    gradeBands: [],
  });

  assert.equal(calculated.total, 89);
  assert.equal(calculated.scores.class_test, 35);
  assert.equal(calculated.scores.project, 18);
});

test("a score above the configured component maximum is rejected", () => {
  const scheme = {
    totalMax: 100,
    components: [
      { key: "ca2", label: "CA2", maxScore: 40, enabled: true },
      { key: "exam", label: "Exam", maxScore: 60, enabled: true },
    ],
  };

  assert.throws(
    () => calculateDynamicResultFields({
      scores: { ca2: 41, exam: 50 },
      scheme,
      gradeBands: [],
    }),
    /CA2 cannot exceed 40/
  );
});
