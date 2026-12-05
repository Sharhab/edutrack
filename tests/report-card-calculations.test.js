import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAverage,
  rankStudentsByAverage,
} from "../src/modules/report-cards/report-card-calculations.js";

test("report-card average counts only valid final subject totals", () => {
  const summary = calculateAverage([100, 96, 95, 94, 93, 88]);
  assert.equal(summary.total, 566);
  assert.equal(summary.count, 6);
  assert.equal(summary.average, 94.3);
});

test("class ranking places a higher average ahead of a lower average", () => {
  const ranked = rankStudentsByAverage([
    { studentId: "lower", averageScore: 86.9 },
    { studentId: "higher", averageScore: 94.3 },
  ]);

  assert.equal(ranked.find((item) => item.studentId === "higher").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "lower").position, 2);
});

test("class ranking uses competition ranks for tied averages", () => {
  const ranked = rankStudentsByAverage([
    { studentId: "a", averageScore: 94.3 },
    { studentId: "b", averageScore: 94.3 },
    { studentId: "c", averageScore: 86.9 },
  ]);

  assert.deepEqual(
    ranked.map((item) => item.position),
    [1, 1, 3],
  );
});
