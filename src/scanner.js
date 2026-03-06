require("dotenv").config();

const { ethers } = require("ethers");
const {
  insertTaggedTransaction,
  getLastProcessedBlock,
  setLastProcessedBlock
} = require("./db");
const { extractBuilderCodeFromInput, sleep } = require("./utils");

const DEFAULT_RPC_URL = "https://mainnet.base.org";
const DEFAULT_INTERVAL_MS = 2000;
const LOG_EVERY_BLOCKS = 100;

function toNumberFromHex(value) {
  if (value == null) {
    return null;
  }
  if (typeof value === "number") {
    return value;
  }
  try {
    return Number.parseInt(String(value), 16);
  } catch {
    return null;
  }
}

function toWeiString(value) {
  try {
    if (value == null) {
      return "0";
    }
    return BigInt(value).toString();
  } catch {
    return "0";
  }
}

async function getBlockWithTransactions(provider, blockNumber) {
  return provider.send("eth_getBlockByNumber", [ethers.toBeHex(blockNumber), true]);
}

async function processBlockNumber(provider, blockNumber, logger = console) {
  const block = await getBlockWithTransactions(provider, blockNumber);
  if (!block) {
    return { processed: 0, tagged: 0 };
  }

  const timestamp = toNumberFromHex(block.timestamp) || Math.floor(Date.now() / 1000);
  const txs = Array.isArray(block.transactions) ? block.transactions : [];
  let tagged = 0;
  let processed = 0;

  for (const tx of txs) {
    try {
      const input = tx?.input || tx?.data || "";
      if (!input || input.length <= 42) {
        continue;
      }

      const match = extractBuilderCodeFromInput(input);
      if (!match) {
        continue;
      }

      const functionSig = input.length >= 10 ? input.slice(0, 10) : null;
      const inserted = insertTaggedTransaction({
        tx_hash: tx.hash,
        builder_code: match.code,
        block_number: blockNumber,
        block_timestamp: timestamp,
        from_addr: tx.from || "",
        to_addr: tx.to || null,
        value_wei: toWeiString(tx.value),
        gas_used: null,
        function_sig: functionSig
      });
      if (inserted) {
        tagged += 1;
      }
      processed += 1;
    } catch (error) {
      logger.error(
        `[scanner] malformed tx in block ${blockNumber}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  setLastProcessedBlock(blockNumber);
  return { processed, tagged };
}

async function scanRange(provider, fromBlock, toBlock, logger = console) {
  let taggedTotal = 0;
  let inspectedTotal = 0;
  for (let block = fromBlock; block <= toBlock; block += 1) {
    try {
      const result = await processBlockNumber(provider, block, logger);
      taggedTotal += result.tagged;
      inspectedTotal += result.processed;
    } catch (error) {
      logger.error(
        `[scanner] failed block ${block}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  return { taggedTotal, inspectedTotal };
}

function resolveStartBlock(configuredStart, chainTip, stateBlock) {
  if (Number.isFinite(stateBlock)) {
    return stateBlock + 1;
  }
  if (!configuredStart || configuredStart === "latest") {
    return chainTip;
  }
  const parsed = Number.parseInt(String(configuredStart), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return chainTip;
  }
  return parsed;
}

async function startScanner() {
  const rpcUrl = process.env.BASE_RPC_URL || DEFAULT_RPC_URL;
  const intervalMs = Number.parseInt(process.env.SCAN_INTERVAL_MS || "", 10) || DEFAULT_INTERVAL_MS;
  const configuredStart = process.env.START_BLOCK || "latest";
  const provider = new ethers.JsonRpcProvider(rpcUrl);

  let isRunning = true;
  let backoffMs = intervalMs;
  let blocksSinceLog = 0;
  let taggedSinceLog = 0;

  const stop = () => {
    isRunning = false;
    console.log("[scanner] stopping...");
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const chainTip = await provider.getBlockNumber();
  let nextBlock = resolveStartBlock(configuredStart, chainTip, getLastProcessedBlock());
  console.log(`[scanner] rpc=${rpcUrl}`);
  console.log(`[scanner] start block=${nextBlock}`);

  while (isRunning) {
    try {
      const latest = await provider.getBlockNumber();
      if (nextBlock > latest) {
        await sleep(intervalMs);
        continue;
      }

      while (nextBlock <= latest && isRunning) {
        const result = await processBlockNumber(provider, nextBlock, console);
        blocksSinceLog += 1;
        taggedSinceLog += result.tagged;

        if (blocksSinceLog >= LOG_EVERY_BLOCKS) {
          console.log(
            `[scanner] processed up to block ${nextBlock} | tagged tx in window=${taggedSinceLog}`
          );
          blocksSinceLog = 0;
          taggedSinceLog = 0;
        }
        nextBlock += 1;
      }

      backoffMs = intervalMs;
      await sleep(intervalMs);
    } catch (error) {
      console.error(`[scanner] rpc error: ${error instanceof Error ? error.message : String(error)}`);
      await sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, 30000);
    }
  }

  console.log("[scanner] shutdown complete");
}

if (require.main === module) {
  startScanner().catch((error) => {
    console.error(`[scanner] fatal error: ${error instanceof Error ? error.stack : String(error)}`);
    process.exit(1);
  });
}

module.exports = {
  processBlockNumber,
  scanRange,
  startScanner
};
