export async function fetchStats() {
  const res = await fetch('/api/stats');
  if (!res.ok) throw new Error('Failed to fetch stats');
  return res.json();
}

export async function fetchBuilders(params = {}) {
  const qs = new URLSearchParams();
  if (params.sort) qs.set('sort', params.sort);
  if (params.order) qs.set('order', params.order);
  if (params.pageSize) qs.set('pageSize', params.pageSize);
  if (params.category) qs.set('category', params.category);
  if (params.search) qs.set('search', params.search);
  if (params.page) qs.set('page', params.page);
  const res = await fetch(`/api/builders?${qs}`);
  if (!res.ok) throw new Error('Failed to fetch builders');
  return res.json();
}

export async function fetchBuilder(code) {
  const res = await fetch(`/api/builder/${encodeURIComponent(code)}`);
  if (!res.ok) throw new Error('Failed to fetch builder');
  return res.json();
}

export async function fetchLeaderboard(period = '7d', limit = 20) {
  const res = await fetch(`/api/leaderboard?period=${period}&limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch leaderboard');
  return res.json();
}

export async function fetchLive(limit = 50) {
  const res = await fetch(`/api/live?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch live');
  return res.json();
}

export function formatNumber(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

export function formatAddress(addr) {
  if (!addr) return '—';
  return addr.slice(0, 6) + '...' + addr.slice(-4);
}

export function formatTime(ts) {
  const d = new Date(ts * 1000);
  const now = Date.now();
  const diff = (now - d.getTime()) / 1000;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatEth(wei) {
  if (!wei || wei === '0') return '0 ETH';
  const eth = Number(BigInt(wei)) / 1e18;
  if (eth < 0.001) return '<0.001 ETH';
  return eth.toFixed(3) + ' ETH';
}

export const CATEGORIES = {
  defi: { label: 'DeFi', color: '#4a8eff' },
  nft: { label: 'NFT', color: '#a78bfa' },
  social: { label: 'Social', color: '#4ade80' },
  gaming: { label: 'Gaming', color: '#f59e0b' },
  infra: { label: 'Infra', color: '#fbbf24' },
  unknown: { label: 'Unknown', color: '#8888aa' },
};

export function getCategoryColor(cat) {
  return CATEGORIES[cat]?.color || CATEGORIES.unknown.color;
}
