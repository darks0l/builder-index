'use client';
import { useState } from 'react';
import Link from 'next/link';
import { formatNumber } from '../lib/api';

const DARKSOL_CODE = 'bc_n0vop0yg';
const PERIODS = [
  { key: '24h', label: '24H' },
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: 'all', label: 'ALL' },
];

export default function Leaderboard({ data, period, onPeriodChange }) {
  if (!data) return <div className="loading"><div className="spinner" /> Loading...</div>;

  return (
    <div>
      <div className="section-header">
        <h2 className="section-title" id="leaderboard">// LEADERBOARD</h2>
        <div className="period-tabs">
          {PERIODS.map(p => (
            <button
              key={p.key}
              className={`period-tab ${period === p.key ? 'active' : ''}`}
              onClick={() => onPeriodChange(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="leaderboard-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Builder Code</th>
              <th>Project</th>
              <th>Category</th>
              <th style={{ textAlign: 'right' }}>Transactions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((builder, i) => (
              <tr
                key={builder.code}
                className={builder.code === DARKSOL_CODE ? 'darksol-row' : ''}
              >
                <td className={`rank-cell ${i < 3 ? `top-${i + 1}` : ''}`}>
                  {i + 1}
                </td>
                <td className="builder-code-cell">
                  <Link href={`/builder/${encodeURIComponent(builder.code)}`}>
                    {builder.code}
                    {builder.code === DARKSOL_CODE && ' 🌑'}
                  </Link>
                </td>
                <td style={{ color: '#aaaac0' }}>
                  {builder.project_name || '—'}
                </td>
                <td>
                  <span className={`category-badge ${builder.category || 'unknown'}`}>
                    {builder.category || 'unknown'}
                  </span>
                </td>
                <td className="tx-count-cell" style={{ textAlign: 'right' }}>
                  {formatNumber(builder.tx_count)}
                </td>
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '2rem' }}>
                  No builders found for this period
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
