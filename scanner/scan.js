require('dotenv').config();
const { neon } = require('@neondatabase/serverless');
const { ethers } = require('ethers');

const sql = neon(process.env.DATABASE_URL);
const RPC_URL = process.env.BASE_RPC_URL || 'https://mainnet.base.org';
const INTERVAL_MS = Number(process.env.SCAN_INTERVAL_MS) || 2000;
const LOG_EVERY = 100;

// ERC-8021 parser
const MARKER = '8021';
const MIN_REPS = 3;

function extractBuilderCode(input) {
  try {
    const hex = (input.startsWith('0x') ? input.slice(2) : input).toLowerCase();
    if (!hex || hex.length <= 40 || hex.length % 2 !== 0) return null;

    const tail = hex.slice(Math.max(0, hex.length - 400));
    const probe = MARKER.repeat(MIN_REPS);
    const idx = tail.lastIndexOf(probe);
    if (idx === -1) return null;

    const delim = tail.lastIndexOf('0b00', idx);
    if (delim === -1) return null;

    const candidate = tail.slice(0, delim);
    if (!candidate || candidate.length % 2 !== 0) return null;

    const bytes = Buffer.from(candidate, 'hex');
    let start = bytes.length - 1;
    while (start >= 0 && isBuilderChar(bytes[start])) start--;
    const builderBytes = bytes.slice(start + 1);
    if (builderBytes.length < 3 || builderBytes.length > 64) return null;

    const code = builderBytes.toString('utf8').trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(code)) return null;
    return code;
  } catch { return null; }
}

function isBuilderChar(b) {
  return (b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a) || b === 0x5f || b === 0x2d || b === 0x2e;
}

function getDateStr(ts) {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

async function getLastBlock() {
  const [row] = await sql`SELECT value FROM scanner_state WHERE key = 'last_processed_block'`;
  return row ? Number(row.value) : null;
}

async function setLastBlock(n) {
  await sql`
    INSERT INTO scanner_state (key, value) VALUES ('last_processed_block', ${String(n)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `;
}

async function insertTx(tx) {
  // Upsert builder
  await sql`
    INSERT INTO builders (code, first_seen, last_seen, tx_count)
    VALUES (${tx.builder_code}, ${tx.block_timestamp}, ${tx.block_timestamp}, 1)
    ON CONFLICT (code) DO UPDATE SET
      last_seen = GREATEST(builders.last_seen, EXCLUDED.last_seen),
      tx_count = builders.tx_count + 1
  `;

  // Insert transaction
  await sql`
    INSERT INTO transactions (tx_hash, builder_code, block_number, block_timestamp, from_addr, to_addr, value_wei, gas_used, function_sig)
    VALUES (${tx.tx_hash}, ${tx.builder_code}, ${tx.block_number}, ${tx.block_timestamp}, ${tx.from_addr}, ${tx.to_addr}, ${tx.value_wei}, ${tx.gas_used}, ${tx.function_sig})
    ON CONFLICT (tx_hash) DO NOTHING
  `;

  // Upsert daily stats
  const date = getDateStr(tx.block_timestamp);
  const gas = tx.gas_used || 0;
  const vol = tx.value_wei || '0';
  await sql`
    INSERT INTO daily_stats (builder_code, date, tx_count, gas_total, volume_wei)
    VALUES (${tx.builder_code}, ${date}, 1, ${gas}, ${vol})
    ON CONFLICT (builder_code, date) DO UPDATE SET
      tx_count = daily_stats.tx_count + 1,
      gas_total = daily_stats.gas_total + ${gas},
      volume_wei = (CAST(daily_stats.volume_wei AS BIGINT) + CAST(${vol} AS BIGINT))::TEXT
  `;
}

async function processBlock(provider, blockNum) {
  const block = await provider.send('eth_getBlockByNumber', [ethers.toBeHex(blockNum), true]);
  if (!block) return 0;

  const timestamp = parseInt(block.timestamp, 16) || Math.floor(Date.now() / 1000);
  let tagged = 0;

  for (const tx of (block.transactions || [])) {
    try {
      const input = tx.input || '';
      if (input.length <= 42) continue;

      const code = extractBuilderCode(input);
      if (!code) continue;

      const funcSig = input.length >= 10 ? input.slice(0, 10) : null;
      await insertTx({
        tx_hash: tx.hash,
        builder_code: code,
        block_number: blockNum,
        block_timestamp: timestamp,
        from_addr: tx.from || '',
        to_addr: tx.to || null,
        value_wei: tx.value ? BigInt(tx.value).toString() : '0',
        gas_used: null,
        function_sig: funcSig,
      });
      tagged++;
    } catch (e) {
      // Skip malformed tx silently
    }
  }

  await setLastBlock(blockNum);
  return tagged;
}

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  let isRunning = true;
  let backoff = INTERVAL_MS;
  let blocksSinceLog = 0;
  let taggedSinceLog = 0;

  process.on('SIGINT', () => { isRunning = false; console.log('[scanner] Stopping...'); });
  process.on('SIGTERM', () => { isRunning = false; });

  const chainTip = await provider.getBlockNumber();
  const lastBlock = await getLastBlock();
  let nextBlock = lastBlock ? lastBlock + 1 : chainTip;

  console.log(`[scanner] RPC: ${RPC_URL}`);
  console.log(`[scanner] Starting from block ${nextBlock} (chain tip: ${chainTip})`);

  while (isRunning) {
    try {
      const latest = await provider.getBlockNumber();
      if (nextBlock > latest) {
        await new Promise(r => setTimeout(r, INTERVAL_MS));
        continue;
      }

      while (nextBlock <= latest && isRunning) {
        const tagged = await processBlock(provider, nextBlock);
        blocksSinceLog++;
        taggedSinceLog += tagged;

        if (blocksSinceLog >= LOG_EVERY) {
          console.log(`[scanner] Block ${nextBlock} | tagged=${taggedSinceLog} in last ${LOG_EVERY} blocks`);
          blocksSinceLog = 0;
          taggedSinceLog = 0;
        }

        nextBlock++;
      }

      backoff = INTERVAL_MS;
      await new Promise(r => setTimeout(r, INTERVAL_MS));
    } catch (e) {
      console.error(`[scanner] Error: ${e.message}`);
      await new Promise(r => setTimeout(r, backoff));
      backoff = Math.min(backoff * 2, 30000);
    }
  }

  console.log('[scanner] Shutdown complete');
}

main().catch(e => { console.error('[scanner] Fatal:', e); process.exit(1); });
