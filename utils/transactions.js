const mongoose = require('mongoose');

/**
 * Run an async operation inside a Mongoose transaction when MongoDB supports transactions
 * (replica set / mongos), falling back gracefully on standalone local MongoDB instances.
 */
const runWithOptionalTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const msg = err?.message || '';
    const isUnsupportedTx =
      msg.includes('Transaction numbers are only allowed on a replica set member') ||
      msg.includes('does not support retryable writes') ||
      err?.code === 20;

    if (isUnsupportedTx) {
      return work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

module.exports = { runWithOptionalTransaction };
