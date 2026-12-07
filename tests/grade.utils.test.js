import test from "node:test";
import assert from "node:assert/strict";
import { computeGrade } from "../src/modules/results/grade.utils.js";

const bands = [
  { minScore: 0, maxScore: 29, grade: "F", remark: "Fail" },
  { minScore: 30, maxScore: 39, grade: "D", remark: "Pass" },
  { minScore: 40, maxScore: 49, grade: "C", remark: "Credit" },
  { minScore: 50, maxScore: 59, grade: "B", remark: "Very Good" },
  { minScore: 60, maxScore: 100, grade: "A", remark: "Excellent" },
];

test("matches inclusive lower and upper boundaries for every band", () => {
  assert.equal(computeGrade(30, bands).grade, "D");
  assert.equal(computeGrade(39, bands).grade, "D");
  assert.equal(computeGrade(40, bands).grade, "C");
  assert.equal(computeGrade(49, bands).grade, "C");
  assert.equal(computeGrade(50, bands).grade, "B");
  assert.equal(computeGrade(59, bands).grade, "B");
  assert.equal(computeGrade(60, bands).grade, "A");
  assert.equal(computeGrade(100, bands).grade, "A");
});

test("still rejects scores in deliberately configured gaps", () => {
  const bandsWithGap = [
    { minScore: 0, maxScore: 29, grade: "F", remark: "Fail" },
    { minScore: 31, maxScore: 100, grade: "A", remark: "Excellent" },
  ];

  assert.throws(
    () => computeGrade(30, bandsWithGap),
    /No grading band matches score 30/
  );
});
