import mongoose from "mongoose";

/**
 * Run one unit of work inside a MongoDB transaction.
 *
 * Both the handover and the claim review change several documents (claim,
 * item, notification). A partial write would leave a contradictory state, so
 * every write of one decision runs on one session and either all of it or none
 * of it is stored.
 *
 * Retry rules follow the MongoDB driver guidance:
 * - a transaction the server aborted with `TransientTransactionError` is run
 *   again from the start, at most `maxAttempts` times;
 * - a commit whose result is unknown (`UnknownTransactionCommitResult`) is
 *   retried, because the commit itself is idempotent;
 * - every other error is rethrown at once, so validation and permission errors
 *   are never retried.
 */

const MAX_TRANSACTION_ATTEMPTS = 3;
const MAX_COMMIT_ATTEMPTS = 3;

export function hasErrorLabel(error, label) {
  return Array.isArray(error?.errorLabels) && error.errorLabels.includes(label);
}

async function commitWithRetry(session) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await session.commitTransaction();
      return;
    } catch (error) {
      if (
        !hasErrorLabel(error, "UnknownTransactionCommitResult") ||
        attempt >= MAX_COMMIT_ATTEMPTS
      ) {
        throw error;
      }
    }
  }
}

/** One attempt: fresh session, run the work, commit, and always end the session. */
async function runAttempt(work) {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();
  } catch (error) {
    await session.endSession();
    throw error;
  }

  try {
    const result = await work(session);
    await commitWithRetry(session);
    return result;
  } catch (error) {
    await session.abortTransaction().catch(() => {});
    throw error;
  } finally {
    session.endSession();
  }
}

/**
 * @template T
 * @param {(session: import("mongoose").ClientSession) => Promise<T>} work
 * @param {{maxAttempts?: number}} [options]
 * @returns {Promise<T>} the value `work` returned, after a successful commit
 */
export async function runInTransaction(work, { maxAttempts = MAX_TRANSACTION_ATTEMPTS } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await runAttempt(work);
    } catch (error) {
      if (hasErrorLabel(error, "TransientTransactionError") && attempt < maxAttempts) {
        continue;
      }
      throw error;
    }
  }
}

export default runInTransaction;
