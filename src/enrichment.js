require("dotenv").config();

const BASESCAN_API_URL = "https://api.basescan.org/api";
const BASESCAN_API_KEY = process.env.BASESCAN_API_KEY || "";

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function lookupContractMetadata(address) {
  if (!BASESCAN_API_KEY || !address) {
    return null;
  }
  try {
    const url = `${BASESCAN_API_URL}?module=contract&action=getsourcecode&address=${address}&apikey=${BASESCAN_API_KEY}`;
    const payload = await fetchJson(url);
    const result = Array.isArray(payload?.result) ? payload.result[0] : null;
    if (!result) {
      return null;
    }
    return {
      verified_name: result.ContractName || null
    };
  } catch {
    return null;
  }
}

async function lookupAddressEns(provider, address) {
  if (!provider || !address) {
    return null;
  }
  try {
    const name = await provider.lookupAddress(address);
    return name || null;
  } catch {
    return null;
  }
}

module.exports = {
  lookupContractMetadata,
  lookupAddressEns
};
