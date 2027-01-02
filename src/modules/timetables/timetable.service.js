import mongoose from "mongoose";

import Timetable from "./timetable.model.js";
import TimetableSetting from "./timetable-setting.model.js";
import TimetableRequirement from "./timetable-requirement.model.js";

import { Session } from "../sessions/session.model.js";
import { Term } from "../terms/term.model.js";
import { ClassModel } from "../classes/class.model.js";
import { SubjectModel } from "../subjects/subject.model.js";
import { Teacher } from "../teachers/teacher.model.js";

import { ApiError } from "../../utils/apiError.js";

const VALID_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function createError(statusCode, message) {
  return new ApiError(statusCode, message);
}

async function validateAcademicContext({
  schoolId,
  sessionId,
  termId,
}) {
  if (!isValidObjectId(sessionId)) {
    throw createError(400, "Invalid session ID.");
  }

  if (!isValidObjectId(termId)) {
    throw createError(400, "Invalid term ID.");
  }

  const session = await Session.findOne({
    _id: sessionId,
    schoolId,
  });

  if (!session) {
    throw createError(404, "Session not found.");
  }

  const term = await Term.findOne({
    _id: termId,
    sessionId,
    schoolId,
  });

  if (!term) {
    throw createError(
      404,
      "Term not found for the selected session."
    );
  }

  return {
    session,
    term,
  };
}

async function validateEntryReferences({
  schoolId,
  classId,
  subjectId,
  teacherId,
}) {
  if (!isValidObjectId(classId)) {
    throw createError(400, "Invalid class ID.");
  }

  if (!isValidObjectId(subjectId)) {
    throw createError(400, "Invalid subject ID.");
  }

  if (!isValidObjectId(teacherId)) {
    throw createError(400, "Invalid teacher ID.");
  }

  const [classItem, subject, teacher] = await Promise.all([
    ClassModel.findOne({
      _id: classId,
      schoolId,
      isActive: true,
    }),

    SubjectModel.findOne({
      _id: subjectId,
      schoolId,
      isActive: true,
    }),

    Teacher.findOne({
      userId: teacherId,
      schoolId,
      isActive: true,
    }),
  ]);

  if (!classItem) {
    throw createError(404, "Class not found.");
  }

  if (!subject) {
    throw createError(404, "Subject not found.");
  }

  if (!teacher) {
    throw createError(
      404,
      "Teacher not found for this school."
    );
  }

  return {
    classItem,
    subject,
    teacher,
  };
}

async function getSetting({
  schoolId,
  sessionId,
  termId,
}) {
  const setting = await TimetableSetting.findOne({
    schoolId,
    sessionId,
    termId,
    isActive: true,
  });

  if (!setting) {
    throw createError(
      404,
      "Timetable settings have not been configured for this session and term."
    );
  }

  return setting;
}

function findPeriod(setting, periodId) {
  return setting.periods.find(
    (period) =>
      period._id.toString() === periodId.toString()
  );
}

function validateDay(setting, day) {
  if (!VALID_DAYS.includes(day)) {
    throw createError(400, "Invalid timetable day.");
  }

  if (!setting.days.includes(day)) {
    throw createError(
      400,
      `${day} is not enabled in the timetable settings.`
    );
  }
}

async function checkClassConflict({
  schoolId,
  sessionId,
  termId,
  classId,
  day,
  periodId,
  excludeId,
}) {
  const filter = {
    schoolId,
    sessionId,
    termId,
    classId,
    day,
    periodId,
    isActive: true,
  };

  if (excludeId) {
    filter._id = {
      $ne: excludeId,
    };
  }

  return Timetable.findOne(filter);
}

async function checkTeacherConflict({
  schoolId,
  sessionId,
  termId,
  teacherId,
  day,
  periodId,
  excludeId,
}) {
  const filter = {
    schoolId,
    sessionId,
    termId,
    teacherId,
    day,
    periodId,
    isActive: true,
  };

  if (excludeId) {
    filter._id = {
      $ne: excludeId,
    };
  }

  return Timetable.findOne(filter);
}

async function createTimetableEntry({
  schoolId,
  sessionId,
  termId,
  classId,
  subjectId,
  teacherId,
  day,
  periodId,
  isDoublePeriod = false,
  source = "manual",
}) {
  await validateAcademicContext({
    schoolId,
    sessionId,
    termId,
  });

  const setting = await getSetting({
    schoolId,
    sessionId,
    termId,
  });

  validateDay(setting, day);

  if (!isValidObjectId(periodId)) {
    throw createError(400, "Invalid period ID.");
  }

  const period = findPeriod(setting, periodId);

  if (!period) {
    throw createError(
      404,
      "Selected timetable period was not found."
    );
  }

  if (!period.isActive) {
    throw createError(
      400,
      "The selected timetable period is inactive."
    );
  }

  if (period.isBreak) {
    throw createError(
      400,
      "A break period cannot be assigned to a subject."
    );
  }

  const { classItem, subject, teacher } =
    await validateEntryReferences({
      schoolId,
      classId,
      subjectId,
      teacherId,
    });

  const classConflict = await checkClassConflict({
    schoolId,
    sessionId,
    termId,
    classId,
    day,
    periodId,
  });

  if (classConflict) {
    throw createError(
      409,
      `${classItem.name} already has a timetable entry on ${day} during ${period.name}.`
    );
  }

  const teacherConflict = await checkTeacherConflict({
    schoolId,
    sessionId,
    termId,
    teacherId,
    day,
    periodId,
  });

  if (teacherConflict) {
    throw createError(
      409,
      `The selected teacher already has a timetable entry on ${day} during ${period.name}.`
    );
  }

  const entry = await Timetable.create({
    schoolId,
    sessionId,
    termId,
    classId,
    subjectId,
    teacherId,
    day,
    periodId,
    periodName: period.name,
    startTime: period.startTime,
    endTime: period.endTime,
    isDoublePeriod,
    isBreak: false,
    source,
    isActive: true,
  });

  return Timetable.findById(entry._id)
    .populate(
      "classId",
      "name code level"
    )
    .populate(
      "subjectId",
      "name code category isCore"
    )
    .populate(
      "teacherId",
      "firstName middleName lastName email"
    )
    .populate(
      "sessionId",
      "name startDate endDate"
    )
    .populate(
      "termId",
      "name startDate endDate"
    );
}

export async function createTimetableEntryService({
  schoolId,
  sessionId,
  termId,
  classId,
  subjectId,
  teacherId,
  day,
  periodId,
  isDoublePeriod = false,
  source = "manual",
}) {
  return createTimetableEntry({
    schoolId,
    sessionId,
    termId,
    classId,
    subjectId,
    teacherId,
    day,
    periodId,
    isDoublePeriod,
    source,
  });
}

export async function listTimetableService({
  schoolId,
  sessionId,
  termId,
  classId,
  teacherId,
  day,
  isActive,
}) {
  await validateAcademicContext({
    schoolId,
    sessionId,
    termId,
  });

  const filter = {
    schoolId,
    sessionId,
    termId,
  };

  if (classId) {
    if (!isValidObjectId(classId)) {
      throw createError(400, "Invalid class ID.");
    }

    filter.classId = classId;
  }

  if (teacherId) {
    if (!isValidObjectId(teacherId)) {
      throw createError(400, "Invalid teacher ID.");
    }

    filter.teacherId = teacherId;
  }

  if (day) {
    validateDay(
      await getSetting({
        schoolId,
        sessionId,
        termId,
      }),
      day
    );

    filter.day = day;
  }

  if (typeof isActive === "boolean") {
    filter.isActive = isActive;
  }

  return Timetable.find(filter)
    .sort({
      day: 1,
      startTime: 1,
    })
    .populate(
      "classId",
      "name code level"
    )
    .populate(
      "subjectId",
      "name code category isCore"
    )
    .populate(
      "teacherId",
      "firstName middleName lastName email"
    )
    .populate(
      "sessionId",
      "name startDate endDate"
    )
    .populate(
      "termId",
      "name startDate endDate"
    );
}

export async function getTimetableEntryService({
  schoolId,
  id,
}) {
  if (!isValidObjectId(id)) {
    throw createError(400, "Invalid timetable entry ID.");
  }

  const entry = await Timetable.findOne({
    _id: id,
    schoolId,
  })
    .populate(
      "classId",
      "name code level"
    )
    .populate(
      "subjectId",
      "name code category isCore"
    )
    .populate(
      "teacherId",
      "firstName middleName lastName email"
    )
    .populate(
      "sessionId",
      "name startDate endDate"
    )
    .populate(
      "termId",
      "name startDate endDate"
    );

  if (!entry) {
    throw createError(
      404,
      "Timetable entry not found."
    );
  }

  return entry;
}

export async function updateTimetableEntryService({
  schoolId,
  id,
  day,
  periodId,
  classId,
  subjectId,
  teacherId,
  isDoublePeriod,
  isActive,
}) {
  if (!isValidObjectId(id)) {
    throw createError(400, "Invalid timetable entry ID.");
  }

  const existing = await Timetable.findOne({
    _id: id,
    schoolId,
  });

  if (!existing) {
    throw createError(
      404,
      "Timetable entry not found."
    );
  }

  const nextDay = day ?? existing.day;
  const nextPeriodId = periodId ?? existing.periodId;
  const nextClassId = classId ?? existing.classId;
  const nextSubjectId = subjectId ?? existing.subjectId;
  const nextTeacherId = teacherId ?? existing.teacherId;

  await validateAcademicContext({
    schoolId,
    sessionId: existing.sessionId,
    termId: existing.termId,
  });

  const setting = await getSetting({
    schoolId,
    sessionId: existing.sessionId,
    termId: existing.termId,
  });

  validateDay(setting, nextDay);

  if (!isValidObjectId(nextPeriodId)) {
    throw createError(400, "Invalid period ID.");
  }

  const period = findPeriod(
    setting,
    nextPeriodId
  );

  if (!period) {
    throw createError(
      404,
      "Selected timetable period was not found."
    );
  }

  if (!period.isActive) {
    throw createError(
      400,
      "The selected timetable period is inactive."
    );
  }

  if (period.isBreak) {
    throw createError(
      400,
      "A break period cannot be assigned to a subject."
    );
  }

  const { classItem } = await validateEntryReferences({
    schoolId,
    classId: nextClassId,
    subjectId: nextSubjectId,
    teacherId: nextTeacherId,
  });

  const classConflict = await checkClassConflict({
    schoolId,
    sessionId: existing.sessionId,
    termId: existing.termId,
    classId: nextClassId,
    day: nextDay,
    periodId: nextPeriodId,
    excludeId: existing._id,
  });

  if (classConflict) {
    throw createError(
      409,
      `${classItem.name} already has a timetable entry on ${nextDay} during ${period.name}.`
    );
  }

  const teacherConflict = await checkTeacherConflict({
    schoolId,
    sessionId: existing.sessionId,
    termId: existing.termId,
    teacherId: nextTeacherId,
    day: nextDay,
    periodId: nextPeriodId,
    excludeId: existing._id,
  });

  if (teacherConflict) {
    throw createError(
      409,
      `The selected teacher already has a timetable entry on ${nextDay} during ${period.name}.`
    );
  }

  existing.day = nextDay;
  existing.periodId = nextPeriodId;
  existing.periodName = period.name;
  existing.startTime = period.startTime;
  existing.endTime = period.endTime;
  existing.classId = nextClassId;
  existing.subjectId = nextSubjectId;
  existing.teacherId = nextTeacherId;

  if (typeof isDoublePeriod === "boolean") {
    existing.isDoublePeriod = isDoublePeriod;
  }

  if (typeof isActive === "boolean") {
    existing.isActive = isActive;
  }

  await existing.save();

  return getTimetableEntryService({
    schoolId,
    id: existing._id,
  });
}

export async function deleteTimetableEntryService({
  schoolId,
  id,
}) {
  if (!isValidObjectId(id)) {
    throw createError(400, "Invalid timetable entry ID.");
  }

  const entry = await Timetable.findOneAndDelete({
    _id: id,
    schoolId,
  });

  if (!entry) {
    throw createError(
      404,
      "Timetable entry not found."
    );
  }

  return {
    message: "Timetable entry deleted successfully.",
  };
}

export async function clearTimetableService({
  schoolId,
  sessionId,
  termId,
}) {
  await validateAcademicContext({
    schoolId,
    sessionId,
    termId,
  });

  const result = await Timetable.deleteMany({
    schoolId,
    sessionId,
    termId,
  });

  return {
    deletedCount: result.deletedCount || 0,
  };
}

export async function getTimetableStatsService({
  schoolId,
  sessionId,
  termId,
}) {
  await validateAcademicContext({
    schoolId,
    sessionId,
    termId,
  });

  const [
    totalEntries,
    activeEntries,
    classes,
    teachers,
  ] = await Promise.all([
    Timetable.countDocuments({
      schoolId,
      sessionId,
      termId,
    }),

    Timetable.countDocuments({
      schoolId,
      sessionId,
      termId,
      isActive: true,
    }),

    Timetable.distinct("classId", {
      schoolId,
      sessionId,
      termId,
      isActive: true,
    }),

    Timetable.distinct("teacherId", {
      schoolId,
      sessionId,
      termId,
      isActive: true,
    }),
  ]);

  return {
    totalEntries,
    activeEntries,
    classesCount: classes.length,
    teachersCount: teachers.length,
  };
}

/*
 * Build a complete school timetable in memory first. Existing entries are
 * only replaced after every active requirement can be scheduled.
 */
function timeToMinutes(value) {
  const [hours, minutes] = String(value || "").split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

function periodsOverlap(a, b) {
  return timeToMinutes(a.startTime) < timeToMinutes(b.endTime) &&
    timeToMinutes(b.startTime) < timeToMinutes(a.endTime);
}

export async function generateTimetableService({
  schoolId,
  sessionId,
  termId,
  clearExisting = true,
}) {
  await validateAcademicContext({ schoolId, sessionId, termId });
  const setting = await getSetting({ schoolId, sessionId, termId });
  const requirements = await TimetableRequirement.find({
    schoolId, sessionId, termId, isActive: true,
  }).sort({ classId: 1, subjectId: 1 }).lean();

  if (!requirements.length) {
    throw createError(400, "No active timetable requirements were found.");
  }

  const activePeriods = setting.periods
    .filter((period) => period.isActive && !period.isBreak)
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  if (!activePeriods.length || !setting.days.length) {
    throw createError(400, "Configure at least one working day and one active teaching period.");
  }

  const existing = clearExisting ? [] : await Timetable.find({
    schoolId, sessionId, termId, isActive: true,
  }).lean();

  const entries = existing.map((entry) => ({ ...entry, _existing: true }));
  const conflicts = [];
  const orderedRequirements = [...requirements].sort((a, b) =>
    (b.periodsPerWeek - a.periodsPerWeek) ||
    String(a.teacherId).localeCompare(String(b.teacherId))
  );

  const periodIndex = (entry) => activePeriods.findIndex(
    (period) => String(period._id) === String(entry.periodId)
  );
  const isAdjacent = (left, right) =>
    Boolean(left && right) &&
    timeToMinutes(left.endTime) === timeToMinutes(right.startTime);

  function collides(requirement, day, period) {
    return entries.some((entry) => {
      if (entry.day !== day) return false;
      const entryPeriod = activePeriods.find(
        (item) => String(item._id) === String(entry.periodId)
      );
      if (!entryPeriod) return String(entry.periodId) === String(period._id);
      return periodsOverlap(period, entryPeriod) && (
        String(entry.classId) === String(requirement.classId) ||
        String(entry.teacherId) === String(requirement.teacherId)
      );
    });
  }

  function sameSubjectRun(requirement, day, firstIndex, length) {
    const matching = entries
      .filter((entry) =>
        entry.day === day &&
        String(entry.classId) === String(requirement.classId) &&
        String(entry.subjectId) === String(requirement.subjectId)
      )
      .map((entry) => periodIndex(entry))
      .filter((index) => index >= 0);
    const proposed = Array.from({ length }, (_, offset) => firstIndex + offset);
    const all = [...matching, ...proposed].sort((a, b) => a - b);
    let run = 1;
    let maximum = 1;
    for (let i = 1; i < all.length; i += 1) {
      if (all[i] === all[i - 1] + 1 && isAdjacent(activePeriods[all[i - 1]], activePeriods[all[i]])) {
        run += 1;
        maximum = Math.max(maximum, run);
      } else {
        run = 1;
      }
    }
    return maximum;
  }

  for (const requirement of orderedRequirements) {
    let scheduled = 0;
    const weeklyTarget = Number(requirement.periodsPerWeek || 0);
    const maxConsecutive = Math.max(1, Number(requirement.maxConsecutivePeriods || 1));
    const canDouble = requirement.allowDoublePeriod === true && maxConsecutive >= 2;

    while (scheduled < weeklyTarget) {
      const remaining = weeklyTarget - scheduled;
      const groupSize = canDouble && remaining >= 2 ? 2 : 1;
      const candidates = [];

      for (const day of setting.days) {
        for (let index = 0; index <= activePeriods.length - groupSize; index += 1) {
          const group = activePeriods.slice(index, index + groupSize);
          if (group.length !== groupSize) continue;
          if (groupSize === 2 && !isAdjacent(group[0], group[1])) continue;
          if (group.some((period) => collides(requirement, day, period))) continue;
          if (sameSubjectRun(requirement, day, index, groupSize) > maxConsecutive) continue;

          const subjectDayLoad = entries.filter((entry) =>
            entry.day === day &&
            String(entry.classId) === String(requirement.classId) &&
            String(entry.subjectId) === String(requirement.subjectId)
          ).length;
          const classDayLoad = entries.filter((entry) =>
            entry.day === day && String(entry.classId) === String(requirement.classId)
          ).length;
          const teacherDayLoad = entries.filter((entry) =>
            entry.day === day && String(entry.teacherId) === String(requirement.teacherId)
          ).length;
          const teacherWeeklyLoad = entries.filter((entry) =>
            String(entry.teacherId) === String(requirement.teacherId)
          ).length;

          // Spread a subject across days, then balance class and teacher workloads.
          const score = subjectDayLoad * 100 + classDayLoad * 4 +
            teacherDayLoad * 3 + teacherWeeklyLoad * 0.25 + index * 0.01;
          candidates.push({ day, group, score });
        }
      }

      candidates.sort((a, b) => a.score - b.score);
      const chosen = candidates[0];
      if (!chosen) break;

      chosen.group.forEach((period) => entries.push({
        schoolId, sessionId, termId,
        classId: requirement.classId,
        subjectId: requirement.subjectId,
        teacherId: requirement.teacherId,
        day: chosen.day,
        periodId: period._id,
        periodName: period.name,
        startTime: period.startTime,
        endTime: period.endTime,
        isDoublePeriod: groupSize === 2,
        isBreak: false,
        source: "generated",
        isActive: true,
      }));
      scheduled += groupSize;
    }

    if (scheduled < weeklyTarget) {
      conflicts.push({
        classId: requirement.classId,
        subjectId: requirement.subjectId,
        teacherId: requirement.teacherId,
        required: weeklyTarget,
        scheduled,
        unscheduled: weeklyTarget - scheduled,
        reason: "No available slots satisfy the teacher, class, double-period, and consecutive-period constraints.",
      });
    }
  }

  const generatedEntries = entries.filter((entry) => !entry._existing);
  const requiredPeriods = requirements.reduce((sum, item) => sum + Number(item.periodsPerWeek || 0), 0);

  // Never remove a working timetable when generation is incomplete.
  if (conflicts.length) {
    return {
      totalRequirements: requirements.length,
      requiredPeriods,
      generated: generatedEntries.length,
      complete: false,
      replacedExisting: false,
      conflicts,
      message: "The timetable was not saved because some requirements could not be scheduled. Existing timetable entries were preserved.",
    };
  }

  if (clearExisting) {
    await Timetable.deleteMany({ schoolId, sessionId, termId });
  }

  if (generatedEntries.length) {
    await Timetable.insertMany(generatedEntries, { ordered: true });
  }

  return {
    totalRequirements: requirements.length,
    requiredPeriods,
    generated: generatedEntries.length,
    complete: true,
    replacedExisting: Boolean(clearExisting),
    conflicts: [],
    message: "All active teaching requirements were scheduled successfully.",
  };
}
