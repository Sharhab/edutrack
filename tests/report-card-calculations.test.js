import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateAverage,
  calculateClassAverageStatistics,
  buildClassRankingCandidates,
  rankStudentsByTotal,
  sortReportCardsByTotalDescending,
} from "../src/modules/report-cards/report-card-calculations.js";

test("report-card average counts only valid final subject totals", () => {
  const summary = calculateAverage([100, 96, 95, 94, 93, 88]);
  assert.equal(summary.total, 566);
  assert.equal(summary.count, 6);
  assert.equal(summary.average, 94.3);
});

test("class ranking places a higher accumulated total ahead of a lower total", () => {
  const ranked = rankStudentsByTotal([
    { studentId: "lower", totalScore: 869, subjectsCount: 10 },
    { studentId: "higher", totalScore: 943, subjectsCount: 10 },
  ]);

  assert.equal(ranked.find((item) => item.studentId === "higher").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "lower").position, 2);
});

test("students with equal totals share dense positions without gaps", () => {
  const ranked = rankStudentsByTotal([
    { studentId: "a", totalScore: 943, subjectsCount: 10 },
    { studentId: "b", totalScore: 943, subjectsCount: 10 },
    { studentId: "c", totalScore: 869, subjectsCount: 10 },
  ]);

  assert.deepEqual(
    ranked.map((item) => item.position),
    [1, 1, 2],
  );
});


test("ranking uses accumulated totals even when students have different subject counts", () => {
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

  const ranked = rankStudentsByTotal(candidates);
  assert.equal(ranked.find((item) => item.studentId === "student-a").averageScore, 100);
  assert.equal(ranked.find((item) => item.studentId === "student-a").position, 2);
  assert.equal(ranked.find((item) => item.studentId === "student-b").averageScore, 90);
  assert.equal(ranked.find((item) => item.studentId === "student-b").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "student-a").rankingSubjects, 2);
});

test("students with equal accumulated totals share the same position", () => {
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

  const ranked = rankStudentsByTotal(candidates);
  assert.deepEqual(
    ranked.map((item) => [item.studentId, item.averageScore, item.position]),
    [["a", 90, 1], ["b", 90, 1], ["c", 90, 1]],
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

  const ranked = rankStudentsByTotal(candidates);
  const first = ranked.find((item) => item.studentId === "student-a");
  const second = ranked.find((item) => item.studentId === "student-b");

  assert.equal(first.averageScore, 85.5);
  assert.equal(second.averageScore, 83.9);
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
  assert.equal(rankStudentsByTotal(candidates)[0].position, null);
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

test("generated report cards sort from highest to lowest accumulated total and leave missing scores last", () => {
  const ordered = sortReportCardsByTotalDescending([
    { student: { firstName: "Low" }, summary: { totalScore: 200, averageScore: 20 } },
    { student: { firstName: "No score" }, summary: { averageScore: null } },
    { student: { firstName: "Top" }, summary: { totalScore: 850, averageScore: 85 } },
    { student: { firstName: "Middle" }, totalScore: 500, subjectsCount: 10 },
    { student: { firstName: "Failed" }, error: true },
  ]);

  assert.deepEqual(
    ordered.map((item) => item.student.firstName),
    ["Top", "Middle", "Low", "Failed", "No score"],
  );
});

test("report ordering uses alphabetical order only to break equal totals", () => {
  const ordered = sortReportCardsByTotalDescending([
    { student: { firstName: "Zara" }, summary: { totalScore: 700, subjectsCount: 10 } },
    { student: { firstName: "Amina" }, summary: { totalScore: 700, subjectsCount: 10 } },
  ]);

  assert.deepEqual(
    ordered.map((item) => item.student.firstName),
    ["Amina", "Zara"],
  );
});

test("students without any final subject totals remain unranked", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "a" }, { _id: "b" }],
    subjectIds: ["math", "english"],
    results: [
      { studentId: "a", subjectId: "math", total: 75 },
    ],
  });

  const ranked = rankStudentsByTotal(candidates);
  assert.equal(ranked.find((item) => item.studentId === "a").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "b").position, null);
});


test("ranking compares accumulated totals regardless of subjects entered", () => {
  const candidates = buildClassRankingCandidates({
    students: [
      { _id: "student-a", firstName: "A" },
      { _id: "student-b", firstName: "B" },
    ],
    subjectIds: ["math", "english", "science", "history"],
    results: [
      { studentId: "student-a", subjectId: "math", total: 40 },
      { studentId: "student-a", subjectId: "english", total: 40 },
      { studentId: "student-a", subjectId: "science", total: 40 },
      { studentId: "student-a", subjectId: "history", total: 40 },
      { studentId: "student-b", subjectId: "math", total: 40 },
      { studentId: "student-b", subjectId: "english", total: 40 },
      { studentId: "student-b", subjectId: "science", total: 40 },
      { studentId: "student-b", subjectId: "history", total: 40 },
    ],
  });
  // Reproduce the screenshot: 240 from six subjects must rank below 348 from nine.
  candidates[0].totalScore = 240;
  candidates[0].subjectsCount = 6;
  candidates[1].totalScore = 348;
  candidates[1].subjectsCount = 9;
  const ranked = rankStudentsByTotal(candidates);
  assert.equal(ranked[0].studentId, "student-b");
  assert.equal(ranked[0].position, 1);
  assert.equal(ranked[1].studentId, "student-a");
  assert.equal(ranked[1].position, 2);
});

test("students with partial results are ranked; students with no final scores are not", () => {
  const candidates = buildClassRankingCandidates({
    students: [{ _id: "partial" }, { _id: "none" }],
    subjectIds: ["math", "english", "science"],
    results: [{ studentId: "partial", subjectId: "math", total: 40 }],
  });
  const ranked = rankStudentsByTotal(candidates);
  assert.equal(ranked.find((item) => item.studentId === "partial").position, 1);
  assert.equal(ranked.find((item) => item.studentId === "none").position, null);
});

test("report cards sort by accumulated total, not average", () => {
  const ordered = sortReportCardsByTotalDescending([
    { student: { firstName: "Six subjects" }, summary: { totalScore: 240, averageScore: 40 } },
    { student: { firstName: "Nine subjects" }, summary: { totalScore: 348, averageScore: 38.7 } },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.student.firstName),
    ["Nine subjects", "Six subjects"],
  );
});


test("dense ranking keeps tied students together and assigns the next distinct score the next position", () => {
  const ranked = rankStudentsByTotal([
    { studentId: "top", studentName: "Top", totalScore: 950, subjectsCount: 10 },
    { studentId: "tie-a", studentName: "Amina", totalScore: 900, subjectsCount: 10 },
    { studentId: "tie-b", studentName: "Bala", totalScore: 900, subjectsCount: 10 },
    { studentId: "next", studentName: "Zara", totalScore: 850, subjectsCount: 10 },
  ]);

  assert.deepEqual(
    ranked.map((student) => [student.studentId, student.position, student.positionLabel]),
    [
      ["top", 1, "1st"],
      ["tie-a", 2, "2nd"],
      ["tie-b", 2, "2nd"],
      ["next", 3, "3rd"],
    ],
  );
});
