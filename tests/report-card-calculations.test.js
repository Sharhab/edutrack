import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAverage,
  calculateClassAverageStatistics,
  buildClassRankingCandidates,
  rankStudentsByAverage,
  sortReportCardsByAverageDescending,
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

test("class ranking assigns unique sequential positions when averages are tied", () => {
  const ranked = rankStudentsByAverage([
    { studentId: "a", averageScore: 94.3 },
    { studentId: "b", averageScore: 94.3 },
    { studentId: "c", averageScore: 86.9 },
  ]);

  assert.deepEqual(
    ranked.map((item) => item.position),
    [1, 2, 3],
  );
});


test("ranking uses subjects completed by all students with result data and ignores uncompleted subjects", () => {
  const students = [
    { _id: "student-a", firstName: "A" },
    { _id: "student-b", firstName: "B" },
  ];
  const candidates = buildClassRankingCandidates({
    students,
    subjectIds: ["math", "english", "science"],
    results: [
      { studentId: "student-a", subjectId: "math", total: 100 },
      { studentId: "student-a", subjectId: "english", total: 100 },
      { studentId: "student-b", subjectId: "math", total: 90 },
      { studentId: "student-b", subjectId: "english", total: 90 },
      { studentId: "student-b", subjectId: "science", total: 90 },
    ],
  });

  const ranked = rankStudentsByAverage(candidates);
  assert.equal(ranked.find((item) => item.studentId === "student-a").averageScore, 100);
  assert.equal(ranked.find((item) => item.studentId === "student-a").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "student-b").averageScore, 90);
  assert.equal(ranked.find((item) => item.studentId === "student-b").position, 2);
  assert.equal(ranked.find((item) => item.studentId === "student-a").rankingSubjects, 2);
});

test("complete students are ranked using the same subject denominator", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "a" }, { _id: "b" }, { _id: "c" }],
    subjectIds: ["math", "english"],
    results: [
      { studentId: "a", subjectId: "math", total: 100 },
      { studentId: "a", subjectId: "english", total: 80 },
      { studentId: "b", subjectId: "math", total: 90 },
      { studentId: "b", subjectId: "english", total: 90 },
      { studentId: "c", subjectId: "math", total: 90 },
      { studentId: "c", subjectId: "english", total: 90 },
    ],
  });

  const ranked = rankStudentsByAverage(candidates);
  assert.deepEqual(
    ranked.map((item) => [item.studentId, item.averageScore, item.position]),
    [["a", 90, 1], ["b", 90, 2], ["c", 90, 3]],
  );
});


test("different displayed averages always produce different positions", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "student-a" }, { _id: "student-b" }],
    subjectIds: ["english", "math", "quran"],
    results: [
      { studentId: "student-a", subjectId: "english", total: 90 },
      { studentId: "student-a", subjectId: "math", total: 81 },
      { studentId: "student-a", subjectId: "quran", total: 85.5 },
      { studentId: "student-b", subjectId: "english", total: 80 },
      { studentId: "student-b", subjectId: "math", total: 87.7 },
    ],
  });

  const ranked = rankStudentsByAverage(candidates);
  const first = ranked.find((item) => item.studentId === "student-a");
  const second = ranked.find((item) => item.studentId === "student-b");

  assert.equal(first.averageScore, 85.5);
  assert.equal(second.averageScore, 83.85);
  assert.equal(first.position, 1);
  assert.equal(second.position, 2);
});

test("an explicitly entered zero is a valid completed subject score", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "a" }],
    subjectIds: ["math", "english"],
    results: [
      { studentId: "a", subjectId: "math", total: 0 },
      { studentId: "a", subjectId: "english", total: 80 },
    ],
  });

  assert.equal(candidates[0].subjectsCount, 2);
  assert.equal(candidates[0].averageScore, 40);
  assert.equal(candidates[0].eligible, true);
});

test("a subject contributes only once to a student's class average", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "a" }],
    subjectIds: ["math", "english"],
    results: [
      { studentId: "a", subjectId: "math", total: 80 },
      { studentId: "a", subjectId: "math", total: 100 },
      { studentId: "a", subjectId: "english", total: 60 },
    ],
  });

  assert.equal(candidates[0].subjectsCount, 2);
  assert.equal(candidates[0].totalScore, 160);
  assert.equal(candidates[0].averageScore, 80);
  assert.equal(candidates[0].eligible, true);
});

test("classes without assigned subjects do not produce ranked students", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "a" }],
    subjectIds: [],
    results: [{ studentId: "a", subjectId: "math", total: 100 }],
  });

  assert.equal(candidates[0].eligible, false);
  assert.equal(rankStudentsByAverage(candidates)[0].position, null);
});

test("class statistics use the shared completed-subject comparison set", () => {
  const candidates = buildClassRankingCandidates({
    students: [
      { _id: "partial-a", firstName: "A" },
      { _id: "complete-b", firstName: "B" },
      { _id: "partial-c", firstName: "C" },
    ],
    subjectIds: ["math", "english", "science"],
    results: [
      { studentId: "partial-a", subjectId: "math", total: 40 },
      { studentId: "partial-a", subjectId: "english", total: 20 },
      { studentId: "complete-b", subjectId: "math", total: 80 },
      { studentId: "complete-b", subjectId: "english", total: 70 },
      { studentId: "complete-b", subjectId: "science", total: 90 },
      { studentId: "partial-c", subjectId: "math", total: 60 },
    ],
  });

  const stats = calculateClassAverageStatistics(candidates);

  assert.equal(stats.studentsWithScores, 3);
  assert.equal(stats.eligibleStudents, 3);
  assert.equal(stats.highestAverage, 80);
  assert.equal(stats.lowestAverage, 30);
  assert.equal(stats.classAverage, 56.7);
});

test("generated report cards sort from highest to lowest average and leave missing scores last", () => {
  const ordered = sortReportCardsByAverageDescending([
    { student: { firstName: "Low" }, summary: { averageScore: 20 } },
    { student: { firstName: "No score" }, summary: { averageScore: null } },
    { student: { firstName: "Top" }, summary: { averageScore: 85 } },
    { student: { firstName: "Middle" }, averageScore: 50 },
    { student: { firstName: "Failed" }, error: true },
  ]);

  assert.deepEqual(
    ordered.map((item) => item.student.firstName),
    ["Top", "Middle", "Low", "Failed", "No score"],
  );
});

test("report ordering uses alphabetical order only to break equal averages", () => {
  const ordered = sortReportCardsByAverageDescending([
    { student: { firstName: "Zara" }, summary: { averageScore: 70 } },
    { student: { firstName: "Amina" }, summary: { averageScore: 70 } },
  ]);

  assert.deepEqual(
    ordered.map((item) => item.student.firstName),
    ["Amina", "Zara"],
  );
});

test("students without completed final subject totals remain unranked", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "a" }, { _id: "b" }],
    subjectIds: ["math", "english"],
    results: [
      { studentId: "a", subjectId: "math", total: 75 },
    ],
  });

  const ranked = rankStudentsByAverage(candidates);
  assert.equal(ranked.find((item) => item.studentId === "a").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "b").position, null);
});
