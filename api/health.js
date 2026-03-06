const { getLastProcessedBlock } = require("../src/db");
const { handlePreflight, sendJson } = require("../src/utils");

function handler(req, res) {
  if (handlePreflight(req, res)) {
    return;
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    return sendJson(res, 200, {
      status: "ok",
      timestamp: new Date().toISOString(),
      last_processed_block: getLastProcessedBlock()
    });
  } catch (error) {
    return sendJson(res, 500, {
      status: "error",
      detail: error instanceof Error ? error.message : String(error)
    });
  }
}

module.exports = handler;
module.exports.default = handler;
