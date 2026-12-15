import { Term } from "./term.model.js";
import { Session } from "../sessions/session.model.js";
import { School } from "../schools/school.model.js";
import { ApiError } from "../../utils/apiError.js";
import { finalizePendingTermlyActivation } from "../billing/paystack.service.js";

const STANDARD_TERM_ORDER = {
  "first term": 1,
  "1st term": 1,
  "second term": 2,
  "2nd term": 2,
  "third term": 3,
  "3rd term": 3,
};

async function normalizeStandardTermOrders(schoolId, sessionId) {
  const terms = await Term.find({ schoolId, sessionId })
    .select("_id name order")
    .lean();

  const operations = terms
    .map((term) => ({
      term,
      expectedOrder:
        STANDARD_TERM_ORDER[String(term.name || "").trim().toLowerCase()],
    }))
    .filter(
      ({ term, expectedOrder }) =>
        expectedOrder && term.order !== expectedOrder
    )
    .map(({ term, expectedOrder }) => ({
      updateOne: {
        filter: { _id: term._id, schoolId, sessionId },
        update: { $set: { order: expectedOrder } },
      },
    }));

  if (operations.length) {
    await Term.bulkWrite(operations, { ordered: true });
  }
}

async function resolveTermOrder(payload, schoolId) {
  const standardOrder =
    STANDARD_TERM_ORDER[payload.name.trim().toLowerCase()];

  // Canonical standard-term ordering must override stale/default form values.
  if (standardOrder) {
    return standardOrder;
  }

  if (payload.order) {
    return payload.order;
  }

  const lastTerm = await Term.findOne({
    schoolId,
    sessionId: payload.sessionId,
  }).sort({ order: -1 });

  return (lastTerm?.order || 0) + 1;
}

export async function createTerm(payload, schoolId) {
  const session = await Session.findOne({
    _id: payload.sessionId,
    schoolId,
  });

  if (!session) {
    throw new ApiError(
      404,
      "Session not found for this school"
    );
  }

  const name = payload.name.trim();

  const exists = await Term.findOne({
    schoolId,
    sessionId: session._id,
    name,
  });

  if (exists) {
    throw new ApiError(
      400,
      "Term already exists for this session"
    );
  }

  const order = await resolveTermOrder(
    { ...payload, name },
    schoolId
  );

  if (payload.isCurrent) {
    await Session.updateMany(
      { schoolId },
      { $set: { isCurrent: false } }
    );

    await Term.updateMany(
      { schoolId },
      { $set: { isCurrent: false } }
    );

    session.isCurrent = true;
    await session.save();
  }

  const term = await Term.create({
    schoolId,
    sessionId: session._id,
    name,
    order,
    startDate: payload.startDate || null,
    endDate: payload.endDate || null,
    isCurrent: payload.isCurrent,
  });

  await normalizeStandardTermOrders(schoolId, session._id);

  if (payload.isCurrent) {
    await School.findByIdAndUpdate(schoolId, {
      $set: {
        currentSession: session.name,
        currentTerm: term.name,
      },
    });
  }

  if (session.isCurrent || payload.isCurrent) {
    try {
      await finalizePendingTermlyActivation(schoolId);
    } catch (error) {
      if (error?.statusCode !== 409) throw error;
    }
  }

  return term;
}

export async function listTerms(schoolId, sessionId) {
  const filter = { schoolId };

  if (sessionId) {
    const session = await Session.findOne({
      _id: sessionId,
      schoolId,
    });

    if (!session) {
      throw new ApiError(
        404,
        "Session not found for this school"
      );
    }

    filter.sessionId = session._id;
  }

  if (filter.sessionId) {
    await normalizeStandardTermOrders(schoolId, filter.sessionId);
  } else {
    const sessionIds = await Term.distinct("sessionId", { schoolId });
    for (const sessionId of sessionIds) {
      await normalizeStandardTermOrders(schoolId, sessionId);
    }
  }

  return Term.find(filter)
    .populate("sessionId", "name startDate endDate isCurrent")
    .sort({ order: 1, startDate: 1, createdAt: 1 });
}

export async function getTermById(id, schoolId) {
  const term = await Term.findOne({
    _id: id,
    schoolId,
  }).populate("sessionId", "name startDate endDate isCurrent");

  if (!term) {
    throw new ApiError(404, "Term not found");
  }

  return term;
}

export async function setCurrentTerm(id, schoolId) {
  const term = await Term.findOne({
    _id: id,
    schoolId,
  });

  if (!term) {
    throw new ApiError(404, "Term not found");
  }

  const session = await Session.findOne({
    _id: term.sessionId,
    schoolId,
  });

  if (!session) {
    throw new ApiError(
      404,
      "The term's session could not be found"
    );
  }

  await Session.updateMany(
    { schoolId },
    { $set: { isCurrent: false } }
  );

  await Term.updateMany(
    { schoolId },
    { $set: { isCurrent: false } }
  );

  session.isCurrent = true;
  term.isCurrent = true;

  await session.save();
  await term.save();

  await School.findByIdAndUpdate(schoolId, {
    $set: {
      currentSession: session.name,
      currentTerm: term.name,
    },
  });

  return term;
}


export async function updateTermDates(
  termId,
  schoolId,
  payload
) {
  const term = await Term.findOne({
    _id: termId,
    schoolId,
  });

  if (!term) {
    throw new ApiError(404, "Term not found");
  }

  const nextStartDate =
    payload.startDate !== undefined
      ? payload.startDate
        ? new Date(payload.startDate)
        : null
      : term.startDate;

  const nextEndDate =
    payload.endDate !== undefined
      ? payload.endDate
        ? new Date(payload.endDate)
        : null
      : term.endDate;

  if (
    nextStartDate &&
    nextEndDate &&
    nextStartDate > nextEndDate
  ) {
    throw new ApiError(
      400,
      "Term closing date must be on or after its start date"
    );
  }

  if (payload.startDate !== undefined) {
    term.startDate = nextStartDate;
  }

  if (payload.endDate !== undefined) {
    term.endDate = nextEndDate;
  }

  await term.save();

  // If this is the configured current session, a verified paid termly
  // subscription can now be activated against the real closing date.
  try {
    await finalizePendingTermlyActivation(schoolId);
  } catch (error) {
    // Keep academic setup usable if the saved date is still not eligible
    // (for example, it is not later than the verified payment date).
    if (error?.statusCode !== 409) throw error;
  }

  return Term.findOne({
    _id: term._id,
    schoolId,
  }).populate(
    "sessionId",
    "name startDate endDate isCurrent"
  );
}
