require('dotenv').config();
const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL);

async function initSchema() {
  console.log('[init-db] Creating schema...');

  await sql`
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

  await sql`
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

  await sql`
    CREATE TABLE IF NOT EXISTS daily_stats (
      builder_code TEXT NOT NULL REFERENCES builders(code),
      date TEXT NOT NULL,
      tx_count INTEGER DEFAULT 0,
      gas_total BIGINT DEFAULT 0,
      volume_wei TEXT DEFAULT '0',
      PRIMARY KEY (builder_code, date)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS scanner_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `;

  await sql`CREATE INDEX IF NOT EXISTS idx_tx_builder ON transactions(builder_code)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_tx_block ON transactions(block_number)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(block_timestamp)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_stats(date)`;

  console.log('[init-db] Schema created successfully');
}

initSchema().catch(e => { console.error(e); process.exit(1); });
