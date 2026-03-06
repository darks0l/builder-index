import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;

let sql;
function getDb() {
  if (!sql && DATABASE_URL) {
    sql = neon(DATABASE_URL);
  }
  return sql;
}

export async function initSchema() {
  const db = getDb();
  if (!db) return;

  await db`
    CREATE TABLE IF NOT EXISTS builders (
      code TEXT PRIMARY KEY,
      first_seen BIGINT NOT NULL,
      last_seen BIGINT NOT NULL,
      tx_count INTEGER DEFAULT 0,
      project_name TEXT,
      category TEXT,
      basename TEXT
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS transactions (
      tx_hash TEXT PRIMARY KEY,
      builder_code TEXT NOT NULL REFERENCES builders(code),
      block_number BIGINT NOT NULL,
      block_timestamp BIGINT NOT NULL,
      from_addr TEXT NOT NULL,
      to_addr TEXT,
      value_wei TEXT,
      gas_used INTEGER,
      function_sig TEXT
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS daily_stats (
      builder_code TEXT NOT NULL REFERENCES builders(code),
      date TEXT NOT NULL,
      tx_count INTEGER DEFAULT 0,
      gas_total BIGINT DEFAULT 0,
      volume_wei TEXT DEFAULT '0',
      PRIMARY KEY (builder_code, date)
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS scanner_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `;

  // Indexes
  await db`CREATE INDEX IF NOT EXISTS idx_tx_builder ON transactions(builder_code)`;
  await db`CREATE INDEX IF NOT EXISTS idx_tx_block ON transactions(block_number)`;
  await db`CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(block_timestamp)`;
  await db`CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_stats(date)`;
}

export async function getGlobalStats() {
  const db = getDb();
  if (!db) return { total_builders: 0, total_transactions: 0, active_builders_24h: 0, last_processed_block: null };

  const now = Math.floor(Date.now() / 1000);
  const dayAgo = now - 86400;

  const [builders] = await db`SELECT COUNT(*) as count FROM builders`;
  const [transactions] = await db`SELECT COUNT(*) as count FROM transactions`;
  const [active] = await db`SELECT COUNT(DISTINCT builder_code) as count FROM transactions WHERE block_timestamp >= ${dayAgo}`;
  const [state] = await db`SELECT value FROM scanner_state WHERE key = 'last_processed_block'`;

  return {
    total_builders: Number(builders.count),
    total_transactions: Number(transactions.count),
    active_builders_24h: Number(active.count),
    last_processed_block: state ? Number(state.value) : null,
  };
}

export async function listBuilders({ page = 1, pageSize = 25, sort = 'tx_count', order = 'desc', search = '', category = '' } = {}) {
  const db = getDb();
  if (!db) return { items: [], total: 0 };

  const offset = (page - 1) * pageSize;
  const safeSorts = ['code', 'first_seen', 'last_seen', 'tx_count'];
  const safeSort = safeSorts.includes(sort) ? sort : 'tx_count';

  let items, total;

  if (search && category) {
    const like = `%${search}%`;
    [{ count: total }] = await db`SELECT COUNT(*) as count FROM builders WHERE (code LIKE ${like} OR project_name LIKE ${like}) AND category = ${category}`;
    items = await db`SELECT * FROM builders WHERE (code LIKE ${like} OR project_name LIKE ${like}) AND category = ${category} ORDER BY ${db(safeSort)} ${order === 'asc' ? db`ASC` : db`DESC`} LIMIT ${pageSize} OFFSET ${offset}`;
  } else if (search) {
    const like = `%${search}%`;
    [{ count: total }] = await db`SELECT COUNT(*) as count FROM builders WHERE code LIKE ${like} OR project_name LIKE ${like}`;
    items = await db`SELECT * FROM builders WHERE code LIKE ${like} OR project_name LIKE ${like} ORDER BY ${db(safeSort)} ${order === 'asc' ? db`ASC` : db`DESC`} LIMIT ${pageSize} OFFSET ${offset}`;
  } else if (category) {
    [{ count: total }] = await db`SELECT COUNT(*) as count FROM builders WHERE category = ${category}`;
    items = await db`SELECT * FROM builders WHERE category = ${category} ORDER BY ${db(safeSort)} ${order === 'asc' ? db`ASC` : db`DESC`} LIMIT ${pageSize} OFFSET ${offset}`;
  } else {
    [{ count: total }] = await db`SELECT COUNT(*) as count FROM builders`;
    items = await db`SELECT * FROM builders ORDER BY ${db(safeSort)} ${order === 'asc' ? db`ASC` : db`DESC`} LIMIT ${pageSize} OFFSET ${offset}`;
  }

  return { items, total: Number(total) };
}

export async function getBuilderProfile(code) {
  const db = getDb();
  if (!db) return null;

  const [builder] = await db`SELECT * FROM builders WHERE code = ${code}`;
  if (!builder) return null;

  const transactions = await db`SELECT * FROM transactions WHERE builder_code = ${code} ORDER BY block_timestamp DESC LIMIT 50`;
  const daily = await db`SELECT * FROM daily_stats WHERE builder_code = ${code} ORDER BY date DESC LIMIT 90`;

  return { builder, transactions, daily };
}

export async function getLeaderboard(period = '7d', limit = 25) {
  const db = getDb();
  if (!db) return [];

  const durations = { '24h': 86400, '7d': 604800, '30d': 2592000 };
  const seconds = durations[period];

  if (!seconds) {
    return db`SELECT code, project_name, category, basename, tx_count FROM builders ORDER BY tx_count DESC LIMIT ${limit}`;
  }

  const since = Math.floor(Date.now() / 1000) - seconds;
  return db`
    SELECT t.builder_code as code, b.project_name, b.category, b.basename, COUNT(*) as tx_count
    FROM transactions t
    JOIN builders b ON b.code = t.builder_code
    WHERE t.block_timestamp >= ${since}
    GROUP BY t.builder_code, b.project_name, b.category, b.basename
    ORDER BY tx_count DESC
    LIMIT ${limit}
  `;
}

export async function getLiveTransactions(limit = 50) {
  const db = getDb();
  if (!db) return [];

  return db`SELECT * FROM transactions ORDER BY block_timestamp DESC LIMIT ${limit}`;
}

export { getDb };
