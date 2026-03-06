const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");
require("dotenv").config();

const { getDateString } = require("./utils");

const DEFAULT_DB_PATH = "./data/builders.db";
const dbPath = process.env.DB_PATH || DEFAULT_DB_PATH;
const absoluteDbPath = path.resolve(dbPath);
const dbDir = path.dirname(absoluteDbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(absoluteDbPath);
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS builders (
  code TEXT PRIMARY KEY,
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  tx_count INTEGER DEFAULT 0,
  project_name TEXT,
  category TEXT,
  basename TEXT
);

CREATE TABLE IF NOT EXISTS transactions (
  tx_hash TEXT PRIMARY KEY,
  builder_code TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  block_timestamp INTEGER NOT NULL,
  from_addr TEXT NOT NULL,
  to_addr TEXT,
  value_wei TEXT,
  gas_used INTEGER,
  function_sig TEXT,
  FOREIGN KEY (builder_code) REFERENCES builders(code)
);

CREATE TABLE IF NOT EXISTS contracts (
  address TEXT PRIMARY KEY,
  builder_code TEXT,
  verified_name TEXT,
  deploy_tx TEXT,
  category TEXT,
  FOREIGN KEY (builder_code) REFERENCES builders(code)
);

CREATE TABLE IF NOT EXISTS daily_stats (
  builder_code TEXT NOT NULL,
  date TEXT NOT NULL,
  tx_count INTEGER DEFAULT 0,
  gas_total INTEGER DEFAULT 0,
  volume_wei TEXT DEFAULT '0',
  PRIMARY KEY (builder_code, date),
  FOREIGN KEY (builder_code) REFERENCES builders(code)
);

CREATE TABLE IF NOT EXISTS scanner_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_builder ON transactions(builder_code);
CREATE INDEX IF NOT EXISTS idx_tx_block ON transactions(block_number);
CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(block_timestamp);
CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_stats(date);
`);

const stmtGetState = db.prepare("SELECT value FROM scanner_state WHERE key = ?");
const stmtSetState = db.prepare(`
  INSERT INTO scanner_state(key, value)
  VALUES(?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);

const stmtInsertTx = db.prepare(`
  INSERT OR IGNORE INTO transactions (
    tx_hash, builder_code, block_number, block_timestamp, from_addr, to_addr, value_wei, gas_used, function_sig
  ) VALUES (
    @tx_hash, @builder_code, @block_number, @block_timestamp, @from_addr, @to_addr, @value_wei, @gas_used, @function_sig
  )
`);

const stmtUpsertBuilder = db.prepare(`
  INSERT INTO builders (code, first_seen, last_seen, tx_count)
  VALUES (@code, @first_seen, @last_seen, 1)
  ON CONFLICT(code) DO UPDATE SET
    last_seen = excluded.last_seen,
    tx_count = builders.tx_count + 1
`);

const stmtEnsureBuilder = db.prepare(`
  INSERT INTO builders (code, first_seen, last_seen, tx_count)
  VALUES (@code, @first_seen, @last_seen, 0)
  ON CONFLICT(code) DO NOTHING
`);

const stmtDailyGet = db.prepare(`
  SELECT volume_wei, gas_total, tx_count
  FROM daily_stats
  WHERE builder_code = ? AND date = ?
`);

const stmtDailyInsert = db.prepare(`
  INSERT INTO daily_stats (builder_code, date, tx_count, gas_total, volume_wei)
  VALUES (?, ?, ?, ?, ?)
`);

const stmtDailyUpdate = db.prepare(`
  UPDATE daily_stats
  SET tx_count = ?, gas_total = ?, volume_wei = ?
  WHERE builder_code = ? AND date = ?
`);

const stmtUpdateBuilderMeta = db.prepare(`
  UPDATE builders
  SET
    project_name = COALESCE(@project_name, project_name),
    category = COALESCE(@category, category),
    basename = COALESCE(@basename, basename),
    last_seen = CASE WHEN @touch_last_seen = 1 THEN @now ELSE last_seen END
  WHERE code = @code
`);

const stmtBuilderByCode = db.prepare("SELECT * FROM builders WHERE code = ?");

function getState(key) {
  const row = stmtGetState.get(key);
  return row ? row.value : null;
}

function setState(key, value) {
  stmtSetState.run(key, String(value));
}

function getLastProcessedBlock() {
  const value = getState("last_processed_block");
  if (value == null) {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function setLastProcessedBlock(blockNumber) {
  setState("last_processed_block", String(blockNumber));
}

const insertTaggedTransaction = db.transaction((tx) => {
  const insert = stmtInsertTx.run(tx);
  if (insert.changes === 0) {
    return false;
  }

  stmtUpsertBuilder.run({
    code: tx.builder_code,
    first_seen: tx.block_timestamp,
    last_seen: tx.block_timestamp
  });

  const date = getDateString(tx.block_timestamp);
  const gas = Number.isFinite(tx.gas_used) ? tx.gas_used : 0;
  const volume = tx.value_wei || "0";
  const current = stmtDailyGet.get(tx.builder_code, date);

  if (!current) {
    stmtDailyInsert.run(tx.builder_code, date, 1, gas, volume);
  } else {
    const nextTxCount = (current.tx_count || 0) + 1;
    const nextGas = (current.gas_total || 0) + gas;
    const nextVolume = (BigInt(current.volume_wei || "0") + BigInt(volume)).toString();
    stmtDailyUpdate.run(nextTxCount, nextGas, nextVolume, tx.builder_code, date);
  }

  return true;
});

function upsertBuilderMetadata({ code, project_name, category, basename, now }) {
  const timestamp = now || Math.floor(Date.now() / 1000);
  stmtEnsureBuilder.run({
    code,
    first_seen: timestamp,
    last_seen: timestamp
  });
  stmtUpdateBuilderMeta.run({
    code,
    project_name: project_name ?? null,
    category: category ?? null,
    basename: basename ?? null,
    touch_last_seen: 0,
    now: timestamp
  });
}

function listBuilders({
  page = 1,
  pageSize = 25,
  sort = "tx_count",
  order = "desc",
  search = "",
  category = ""
}) {
  const safeSort = ["code", "first_seen", "last_seen", "tx_count"].includes(sort)
    ? sort
    : "tx_count";
  const safeOrder = String(order).toLowerCase() === "asc" ? "ASC" : "DESC";
  const offset = (page - 1) * pageSize;
  const searchLike = `%${search}%`;

  const whereParts = [];
  const args = [];
  if (search) {
    whereParts.push("(code LIKE ? OR project_name LIKE ? OR basename LIKE ?)");
    args.push(searchLike, searchLike, searchLike);
  }
  if (category) {
    whereParts.push("category = ?");
    args.push(category);
  }

  const where = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
  const countRow = db.prepare(`SELECT COUNT(*) AS count FROM builders ${where}`).get(...args);
  const rows = db
    .prepare(
      `
      SELECT code, first_seen, last_seen, tx_count, project_name, category, basename
      FROM builders
      ${where}
      ORDER BY ${safeSort} ${safeOrder}
      LIMIT ? OFFSET ?
    `
    )
    .all(...args, pageSize, offset);

  return {
    items: rows,
    total: countRow.count
  };
}

function getBuilderProfile(code, txLimit = 50, daysLimit = 90) {
  const builder = stmtBuilderByCode.get(code);
  if (!builder) {
    return null;
  }
  const transactions = db
    .prepare(
      `
      SELECT tx_hash, block_number, block_timestamp, from_addr, to_addr, value_wei, gas_used, function_sig
      FROM transactions
      WHERE builder_code = ?
      ORDER BY block_timestamp DESC
      LIMIT ?
    `
    )
    .all(code, txLimit);

  const daily = db
    .prepare(
      `
      SELECT date, tx_count, gas_total, volume_wei
      FROM daily_stats
      WHERE builder_code = ?
      ORDER BY date DESC
      LIMIT ?
    `
    )
    .all(code, daysLimit);

  return {
    builder,
    transactions,
    daily
  };
}

function getLeaderboard(period = "7d", limit = 50) {
  const now = Math.floor(Date.now() / 1000);
  const durations = {
    "24h": 24 * 60 * 60,
    "7d": 7 * 24 * 60 * 60,
    "30d": 30 * 24 * 60 * 60
  };
  const seconds = durations[period];
  if (!seconds) {
    return db
      .prepare(
        `
        SELECT b.code, b.project_name, b.category, b.basename, b.tx_count
        FROM builders b
        ORDER BY b.tx_count DESC
        LIMIT ?
      `
      )
      .all(limit);
  }

  const since = now - seconds;
  return db
    .prepare(
      `
      SELECT
        t.builder_code AS code,
        b.project_name,
        b.category,
        b.basename,
        COUNT(*) AS tx_count
      FROM transactions t
      JOIN builders b ON b.code = t.builder_code
      WHERE t.block_timestamp >= ?
      GROUP BY t.builder_code
      ORDER BY tx_count DESC
      LIMIT ?
    `
    )
    .all(since, limit);
}

function getLiveTransactions(limit = 50) {
  return db
    .prepare(
      `
      SELECT tx_hash, builder_code, block_number, block_timestamp, from_addr, to_addr, value_wei, gas_used, function_sig
      FROM transactions
      ORDER BY block_timestamp DESC
      LIMIT ?
    `
    )
    .all(limit);
}

function getGlobalStats() {
  const builders = db.prepare("SELECT COUNT(*) AS count FROM builders").get().count;
  const transactions = db.prepare("SELECT COUNT(*) AS count FROM transactions").get().count;
  const latest = db.prepare("SELECT MAX(block_number) AS block FROM transactions").get().block;
  const active24h = db
    .prepare(
      `
      SELECT COUNT(DISTINCT builder_code) AS count
      FROM transactions
      WHERE block_timestamp >= ?
    `
    )
    .get(Math.floor(Date.now() / 1000) - 24 * 60 * 60).count;
  const lastProcessedBlock = getLastProcessedBlock();

  return {
    total_builders: builders,
    total_transactions: transactions,
    latest_block_with_tagged_tx: latest || null,
    last_processed_block: lastProcessedBlock,
    active_builders_24h: active24h
  };
}

function closeDb() {
  db.close();
}

module.exports = {
  db,
  insertTaggedTransaction,
  getState,
  setState,
  getLastProcessedBlock,
  setLastProcessedBlock,
  upsertBuilderMetadata,
  listBuilders,
  getBuilderProfile,
  getLeaderboard,
  getLiveTransactions,
  getGlobalStats,
  closeDb
};
