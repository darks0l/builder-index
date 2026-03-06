const DEFAULT_CORS_ORIGIN = "*";
const MARKER_UNIT = "8021";
const MIN_MARKER_REPETITIONS = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripHexPrefix(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.startsWith("0x") ? value.slice(2) : value;
}

function normalizeHex(value) {
  return stripHexPrefix(value).toLowerCase();
}

function isBuilderChar(byte) {
  return (
    (byte >= 0x30 && byte <= 0x39) ||
    (byte >= 0x41 && byte <= 0x5a) ||
    (byte >= 0x61 && byte <= 0x7a) ||
    byte === 0x5f ||
    byte === 0x2d ||
    byte === 0x2e
  );
}

function extractBuilderCodeFromInput(input) {
  try {
    const hex = normalizeHex(input);
    if (!hex || hex.length <= 40 || hex.length % 2 !== 0) {
      return null;
    }

    const tailHex = hex.slice(Math.max(0, hex.length - 400));
    const markerProbe = MARKER_UNIT.repeat(MIN_MARKER_REPETITIONS);
    const markerIndex = tailHex.lastIndexOf(markerProbe);
    if (markerIndex === -1) {
      return null;
    }

    let markerRepeats = 0;
    while (
      tailHex.slice(
        markerIndex + markerRepeats * MARKER_UNIT.length,
        markerIndex + (markerRepeats + 1) * MARKER_UNIT.length
      ) === MARKER_UNIT
    ) {
      markerRepeats += 1;
    }
    if (markerRepeats < MIN_MARKER_REPETITIONS) {
      return null;
    }

    const delimiterIndex = tailHex.lastIndexOf("0b00", markerIndex);
    if (delimiterIndex === -1) {
      return null;
    }

    const builderHexCandidate = tailHex.slice(0, delimiterIndex);
    if (!builderHexCandidate || builderHexCandidate.length % 2 !== 0) {
      return null;
    }

    const bytes = Buffer.from(builderHexCandidate, "hex");
    let start = bytes.length - 1;
    while (start >= 0 && isBuilderChar(bytes[start])) {
      start -= 1;
    }
    const builderBytes = bytes.slice(start + 1);
    if (builderBytes.length < 3 || builderBytes.length > 64) {
      return null;
    }

    const code = builderBytes.toString("utf8").trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(code)) {
      return null;
    }

    return {
      code,
      markerRepeats
    };
  } catch {
    return null;
  }
}

function getDateString(timestampSeconds) {
  return new Date(Number(timestampSeconds) * 1000).toISOString().slice(0, 10);
}

function toPositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return fallback;
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", DEFAULT_CORS_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function handlePreflight(req, res) {
  setCorsHeaders(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

function sendJson(res, status, payload) {
  setCorsHeaders(res);
  res.status(status).json(payload);
}

module.exports = {
  sleep,
  normalizeHex,
  extractBuilderCodeFromInput,
  getDateString,
  toPositiveInt,
  setCorsHeaders,
  handlePreflight,
  sendJson
};
