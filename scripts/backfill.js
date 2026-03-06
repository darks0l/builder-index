require("dotenv").config();

const { ethers } = require("ethers");
const { scanRange } = require("../src/scanner");
const { closeDb } = require("../src/db");

const DEFAULT_RPC_URL = "https://mainnet.base.org";
const BATCH_SIZE = 10;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--from") {
      args.from = Number.parseInt(argv[i + 1], 10);
      i += 1;
    } else if (argv[i] === "--to") {
      args.to = Number.parseInt(argv[i + 1], 10);
      i += 1;
    }
  }
  return args;
}

async function run() {
  const { from, to } = parseArgs(process.argv.slice(2));
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to < from) {
    throw new Error("Usage: node scripts/backfill.js --from <block> --to <block>");
  }

  const rpcUrl = process.env.BASE_RPC_URL || DEFAULT_RPC_URL;
  const provider = new ethers.JsonRpcProvider(rpcUrl);

  console.log(`[backfill] rpc=${rpcUrl}`);
  console.log(`[backfill] range=${from}..${to}`);

  let current = from;
  let totalTagged = 0;
  let totalProcessed = 0;

  while (current <= to) {
    const batchFrom = current;
    const batchTo = Math.min(current + BATCH_SIZE - 1, to);
    const result = await scanRange(provider, batchFrom, batchTo, console);
    totalTagged += result.taggedTotal;
    totalProcessed += result.inspectedTotal;
    console.log(
      `[backfill] batch ${batchFrom}-${batchTo} complete | tagged=${result.taggedTotal} | inspected=${result.inspectedTotal}`
    );
    current = batchTo + 1;
  }

  console.log(`[backfill] done | tagged=${totalTagged} | inspected=${totalProcessed}`);
}

run()
  .then(() => {
    closeDb();
    process.exit(0);
  })
  .catch((error) => {
    console.error(`[backfill] failed: ${error instanceof Error ? error.stack : String(error)}`);
    closeDb();
    process.exit(1);
  });
