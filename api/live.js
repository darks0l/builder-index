const { getLiveTransactions } = require("../src/db");
const { handlePreflight, sendJson, toPositiveInt } = require("../src/utils");

function handler(req, res) {
  if (handlePreflight(req, res)) {
    return;
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const limit = Math.min(toPositiveInt(req.query.limit, 50), 200);
    const rows = getLiveTransactions(limit);
    return sendJson(res, 200, {
      count: rows.length,
      data: rows
    });
  } catch (error) {
    return sendJson(res, 500, {
      error: "Failed to fetch live transactions",
      detail: error instanceof Error ? error.message : String(error)
    });
  }
}

module.exports = handler;
module.exports.default = handler;
