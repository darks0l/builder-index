'use client';
import { formatNumber } from '../lib/api';

export default function StatsBar({ stats }) {
  if (!stats) return null;

  const items = [
    { value: stats.total_builders || 0, label: 'Builders' },
    { value: stats.total_transactions || 0, label: 'Tagged TXs' },
    { value: stats.active_builders_24h || 0, label: 'Active 24h' },
    { value: stats.last_processed_block || '—', label: 'Last Block' },
  ];

  return (
    <div className="stats-row">
      {items.map((item) => (
        <div key={item.label} className="stat-card">
          <div className="stat-value">
            {typeof item.value === 'number' ? formatNumber(item.value) : item.value}
          </div>
          <div className="stat-label">{item.label}</div>
        </div>
      ))}
    </div>
  );
}
