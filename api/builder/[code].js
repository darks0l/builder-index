const { getBuilderProfile } = require("../../src/db");
const { handlePreflight, sendJson, toPositiveInt } = require("../../src/utils");

function handler(req, res) {
  if (handlePreflight(req, res)) {
    return;
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const code = req.query.code;
    if (!code || typeof code !== "string") {
      return sendJson(res, 400, { error: "Missing builder code" });
    }

    const txLimit = Math.min(toPositiveInt(req.query.txLimit, 50), 200);
    const daysLimit = Math.min(toPositiveInt(req.query.daysLimit, 90), 365);
    const profile = getBuilderProfile(code, txLimit, daysLimit);
    if (!profile) {
      return sendJson(res, 404, { error: "Builder not found" });
    }

    return sendJson(res, 200, profile);
  } catch (error) {
    return sendJson(res, 500, {
      error: "Failed to fetch builder profile",
      detail: error instanceof Error ? error.message : String(error)
    });
  }
}

module.exports = handler;
module.exports.default = handler;
