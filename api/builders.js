const { listBuilders } = require("../src/db");
const { handlePreflight, sendJson, toPositiveInt } = require("../src/utils");

function handler(req, res) {
  if (handlePreflight(req, res)) {
    return;
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const page = toPositiveInt(req.query.page, 1);
    const pageSize = Math.min(toPositiveInt(req.query.pageSize, 25), 100);
    const sort = req.query.sort || "tx_count";
    const order = req.query.order || "desc";
    const search = req.query.search || "";
    const category = req.query.category || "";

    const result = listBuilders({
      page,
      pageSize,
      sort,
      order,
      search,
      category
    });

    return sendJson(res, 200, {
      data: result.items,
      pagination: {
        page,
        pageSize,
        total: result.total
      }
    });
  } catch (error) {
    return sendJson(res, 500, {
      error: "Failed to fetch builders",
      detail: error instanceof Error ? error.message : String(error)
    });
  }
}

module.exports = handler;
module.exports.default = handler;
