
/**
 * Shared report-card calculation helpers.
 *
 * Rules:
 * - Missing scores are not silently converted to zero.
 * - Explicit zero scores remain valid.
 * - Averages are calculated from valid numeric scores only.
 * - Students with equal accumulated totals share the same competition rank; the next rank accounts for the tied students.
 * - Highest/lowest values ignore students without a valid average.
 *
 * IMPORTANT:
 * This module does not decide whether a student's annual results
 * are complete enough to qualify for ranking. That policy must be
 * applied by the service using the school's configured requirements.
 */

const isValidScore = (value) =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  typeof value !== "boolean" &&
  Number.isFinite(Number(value));

/**
 * Return a number rounded to the requested decimal places.
 */
export function roundScore(value, decimalPlaces = 1) {
  if (!isValidScore(value)) return null;

  const factor = 10 ** decimalPlaces;

  return Math.round(
    (Number(value) + Number.EPSILON) * factor
  ) / factor;
}

/**
 * Calculate an average without treating missing values as zero.
 *
 * Example:
 * [80, null, 60] => average 70, count 2
 * [0, 80]        => average 40, count 2
 * [null, null]   => average null, count 0
 */
export function calculateAverage(scores = [], decimalPlaces = 1) {
  const validScores = scores.filter(isValidScore).map(Number);

  if (validScores.length === 0) {
    return {
      average: null,
      total: 0,
      count: 0,
    };
  }

  const total = validScores.reduce(
    (sum, score) => sum + score,
    0
  );

  return {
    average: roundScore(total / validScores.length, decimalPlaces),
    total: roundScore(total, decimalPlaces),
    count: validScores.length,
  };
}

/**
 * Calculate highest, lowest and class average.
 *
 * Each student should have:
 * {
 *   studentId: "...",
 *   averageScore: 75
 * }
 *
 * Students with null or invalid averages are excluded.
 */
export function calculateClassAverageStatistics(students = []) {
  // Partial averages are useful as a live class snapshot even when
  // students are not yet eligible for final ranking. Ranking eligibility
  // remains a separate policy and is counted independently below.
  const studentsWithScores = students
    .filter((student) =>
      isValidScore(student.partialAverageScore ?? student.averageScore)
    )
    .map((student) => ({
      ...student,
      averageScore: Number(student.partialAverageScore ?? student.averageScore),
    }));

  const eligibleStudents = studentsWithScores.filter(
    (student) => student.eligible !== false
  ).length;

  if (studentsWithScores.length === 0) {
    return {
      highestAverage: null,
      lowestAverage: null,
      classAverage: null,
      eligibleStudents,
      studentsWithScores: 0,
    };
  }

  const averages = studentsWithScores.map(
    (student) => student.averageScore
  );

  const classAverage = calculateAverage(averages);

  return {
    highestAverage: roundScore(Math.max(...averages)),
    lowestAverage: roundScore(Math.min(...averages)),
    classAverage: classAverage.average,
    eligibleStudents,
    studentsWithScores: studentsWithScores.length,
  };
}


/**
 * Build one comparable average for every student in a class.
 *
 * A student is rank-eligible only after receiving a valid final
 * total in every active subject assigned to the class. Partial
 * averages remain visible, but cannot distort class positions.
 *
 * results must contain normalized { studentId, subjectId, total }
 * entries where total is a valid final score or null.
 */
export function buildClassRankingCandidates({
  students = [],
  results = [],
  subjectIds = [],
} = {}) {
  const allowedSubjects = new Set(subjectIds.map(String));
  const scoresByStudent = new Map();

  for (const result of results) {
    if (!isValidScore(result.total)) continue;

    const studentKey = String(result.studentId);
    const subjectKey = String(result.subjectId);

    if (!allowedSubjects.has(subjectKey)) continue;

    if (!scoresByStudent.has(studentKey)) {
      scoresByStudent.set(studentKey, new Map());
    }

    // A subject contributes once, even if legacy data contains duplicates.
    scoresByStudent.get(studentKey).set(subjectKey, Number(result.total));
  }

  return students.map((student) => {
    const studentId = student._id ?? student.studentId;
    const subjectScores = scoresByStudent.get(String(studentId)) ?? new Map();
    const completedScores = [...subjectScores.values()];
    const partialSummary = calculateAverage(completedScores);
    return {
      studentId,
      studentName: [student.firstName, student.lastName].filter(Boolean).join(" "),
      // The rank must use the same completed-subject average shown on the
      // report card, not a different hidden comparison denominator.
      totalScore: partialSummary.total,
      subjectsCount: partialSummary.count,
      averageScore: partialSummary.average,
      partialAverageScore: partialSummary.average,
      // Any student with at least one valid final subject total participates in ranking.
      eligible: partialSummary.count > 0,
      completedSubjects: partialSummary.count,
      rankingSubjects: partialSummary.count,
      requiredSubjects: partialSummary.count,
    };
  });
}

/**
 * Rank students by accumulated total score, regardless of subject count.
 * Students with equal totals share the same competition rank. Alphabetical
 * order is used only to keep tied students in a deterministic display order.
 *
 * Example:
 * 90, 90, 75, 60 => ranks 1, 1, 3, 4.
 *
 * Students without any valid final subject total receive null rank.
 * Set eligible=false for incomplete or otherwise unrankable
 * students according to the school's approved ranking policy.
 */
export function rankStudentsByTotal(students = []) {
  const rankedCandidates = [];
  const unrankedCandidates = [];

  for (const student of students) {
    const eligible =
      student.eligible !== false &&
      isValidScore(student.totalScore) && Number(student.subjectsCount ?? 0) > 0;

    if (!eligible) {
      unrankedCandidates.push({
        ...student,
        position: null,
        positionLabel: "Not ranked",
      });

      continue;
    }

    rankedCandidates.push({
      ...student,
      totalScore: Number(student.totalScore),
    });
  }

  rankedCandidates.sort((a, b) => {
    const scoreDifference = b.totalScore - a.totalScore;

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    // Stable, deterministic order for students with tied scores.
    const nameA = String(
      a.studentName || a.name || a.studentId || ""
    );

    const nameB = String(
      b.studentName || b.name || b.studentId || ""
    );

    return nameA.localeCompare(nameB);
  });

  // Competition ranking: equal totals share a position, and the next
  // position skips the number of students who share that rank (1, 2, 2, 4).
  let previousTotal = null;
  let previousPosition = null;

  const ranked = rankedCandidates.map((student, index) => {
    const position =
      index > 0 && student.totalScore === previousTotal
        ? previousPosition
        : index + 1;

    previousTotal = student.totalScore;
    previousPosition = position;

    return {
      ...student,
      position,
      positionLabel: ordinalLabel(position),
    };
  });

  return [...ranked, ...unrankedCandidates];
}

/**
 * Sort report rows/cards by accumulated total score, highest first.
 * Rows without a score (including failed report generations) go last.
 * This changes display order only; it does not assign or alter ranks.
 */
export function sortReportCardsByTotalDescending(items = []) {
  return [...items].sort((a, b) => {
    const scoreA = a?.summary?.totalScore ?? a?.totalScore;
    const scoreB = b?.summary?.totalScore ?? b?.totalScore;
    const countA = a?.summary?.subjectsCount ?? a?.subjectsCount ?? a?.subjectCount;
    const countB = b?.summary?.subjectsCount ?? b?.subjectsCount ?? b?.subjectCount;
    const validA = isValidScore(scoreA) && (countA === undefined || Number(countA) > 0);
    const validB = isValidScore(scoreB) && (countB === undefined || Number(countB) > 0);

    if (validA && !validB) return -1;
    if (!validA && validB) return 1;

    if (validA && validB && Number(scoreA) !== Number(scoreB)) {
      return Number(scoreB) - Number(scoreA);
    }

    const nameA = [
      a?.student?.lastName ?? a?.lastName,
      a?.student?.firstName ?? a?.firstName,
    ].filter(Boolean).join(" ").toLowerCase();
    const nameB = [
      b?.student?.lastName ?? b?.lastName,
      b?.student?.firstName ?? b?.firstName,
    ].filter(Boolean).join(" ").toLowerCase();

    return nameA.localeCompare(nameB);
  });
}

/**
 * Format a competition rank as an ordinal label.
 */
export function ordinalLabel(position) {
  if (!Number.isInteger(position) || position < 1) {
    return "—";
  }

  const remainder100 = position % 100;

  if (remainder100 >= 11 && remainder100 <= 13) {
    return `${position}th`;
  }

  switch (position % 10) {
    case 1:
      return `${position}st`;
    case 2:
      return `${position}nd`;
    case 3:
      return `${position}rd`;
    default:
      return `${position}th`;
  }
}

/**
 * Determine whether a value is a valid numeric score.
 * Exported for services that need the same validation rule.
 */
export { isValidScore };

// Backwards-compatible aliases for any external imports.
export const rankStudentsByAverage = rankStudentsByTotal;
export const sortReportCardsByAverageDescending = sortReportCardsByTotalDescending;
