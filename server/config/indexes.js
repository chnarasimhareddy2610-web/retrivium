import User from "../models/User.js";
import RefreshSession from "../models/RefreshSession.js";
import Item from "../models/Item.js";
import Claim from "../models/Claim.js";
import HandoverRecord from "../models/HandoverRecord.js";
import Notification from "../models/Notification.js";

/**
 * Startup index management.
 *
 * Mongoose auto-indexing is off in production, so the API must build the
 * indexes and then prove that the ones data integrity depends on exist.
 * Uniqueness is the only protection against a duplicate email, reference tag,
 * active claim, handover record or refresh-token hash when two requests race.
 *
 * Only `createIndexes()` is used. It creates missing indexes and never drops or
 * rebuilds an existing one.
 */

const MODELS = [User, RefreshSession, Item, Claim, HandoverRecord, Notification];

/**
 * The unique indexes data integrity depends on.
 *
 * A missing or non-unique one of these must stop startup. Every other index
 * (query helpers, the refresh-session TTL) is an optimisation: its failure is
 * logged and the API keeps running.
 */
export const REQUIRED_UNIQUE_INDEXES = Object.freeze([
  { model: "User", key: { email: 1 } },
  { model: "RefreshSession", key: { tokenHash: 1 } },
  { model: "Item", key: { referenceTag: 1 } },
  {
    model: "Claim",
    key: { itemId: 1, claimantId: 1 },
    partialFilterExpression: { status: { $in: [...Claim.ACTIVE_STATUSES] } },
  },
  { model: "HandoverRecord", key: { itemId: 1 } },
]);

/** Raised when a required unique index is absent or lacks its unique property. */
export class RequiredIndexError extends Error {
  constructor(problems) {
    super(`required unique indexes are missing or invalid: ${problems.join("; ")}`);
    this.name = "RequiredIndexError";
    this.problems = [...problems];
  }
}

function describeKey(key) {
  return Object.entries(key)
    .map(([field, direction]) => `${field}:${direction}`)
    .join(",");
}

/** Compare a compound index key in order, because field order is part of it. */
function sameIndexKey(actual, expected) {
  if (!actual || typeof actual !== "object") return false;
  const actualEntries = Object.entries(actual);
  const expectedEntries = Object.entries(expected);
  if (actualEntries.length !== expectedEntries.length) return false;
  return expectedEntries.every(
    ([field, direction], position) =>
      actualEntries[position][0] === field && actualEntries[position][1] === direction,
  );
}

/** Compare the active-status list of the partial filter as a set. */
function sameStatusSet(actualFilter, expectedFilter) {
  const actualStatuses = actualFilter?.status?.$in;
  const expectedStatuses = expectedFilter?.status?.$in;
  if (!Array.isArray(actualStatuses) || !Array.isArray(expectedStatuses)) return false;
  const actual = actualStatuses.map(String).sort();
  const expected = expectedStatuses.map(String).sort();
  return actual.length === expected.length && actual.every((value, i) => value === expected[i]);
}

/**
 * One message per required index that is missing, not unique, or (for the
 * claim index) no longer carries the active-claim partial filter.
 */
export function missingRequiredIndexes(specs, indexesByModel) {
  const problems = [];

  for (const spec of specs) {
    const indexes = indexesByModel?.[spec.model] ?? [];
    const match = indexes.find(
      (index) => index.unique === true && sameIndexKey(index.key, spec.key),
    );

    if (!match) {
      problems.push(`${spec.model}: no unique index on ${describeKey(spec.key)}`);
      continue;
    }

    if (
      spec.partialFilterExpression &&
      !sameStatusSet(match.partialFilterExpression, spec.partialFilterExpression)
    ) {
      problems.push(
        `${spec.model}: unique index on ${describeKey(spec.key)} lost its active-status partial filter`,
      );
    }
  }

  return problems;
}

/** Read the index list MongoDB holds for every model. */
export async function readModelIndexes(models = MODELS) {
  const indexesByModel = {};

  for (const model of models) {
    try {
      indexesByModel[model.modelName] = await model.collection.indexes();
    } catch (error) {
      indexesByModel[model.modelName] = [];
      console.error(
        `[db] could not list indexes for ${model.modelName}:`,
        error?.message ?? error,
      );
    }
  }

  return indexesByModel;
}

/**
 * Build missing indexes, then verify the required unique ones.
 *
 * Throws RequiredIndexError when a required unique index is still missing or
 * not unique, so the caller can refuse to start. A failure of a non-critical
 * index only logs.
 */
export async function ensureIndexes() {
  for (const model of MODELS) {
    try {
      await model.createIndexes();
    } catch (error) {
      // May be a required index; the verification below decides. Never print
      // the connection string.
      console.error(
        `[db] index build failed for ${model.modelName}:`,
        error?.message ?? error,
      );
    }
  }

  const missing = missingRequiredIndexes(REQUIRED_UNIQUE_INDEXES, await readModelIndexes());
  if (missing.length > 0) {
    throw new RequiredIndexError(missing);
  }

  console.info(`[db] required unique indexes verified (${REQUIRED_UNIQUE_INDEXES.length})`);
}

export default { ensureIndexes, missingRequiredIndexes, readModelIndexes, REQUIRED_UNIQUE_INDEXES };
