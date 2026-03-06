'use client';
import { formatTime, formatAddress, formatEth } from '../lib/api';

export default function LiveFeed({ transactions }) {
  if (!transactions) return null;

  return (
    <div className="live-feed" id="live">
      <div className="live-header">
        <div className="live-title">
          <span className="live-dot" />
          LIVE BUILDER TRANSACTIONS
        </div>
        <span style={{ fontFamily: 'var(--mono)', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          {transactions.length} recent
        </span>
      </div>
      <div className="live-list">
        {transactions.map((tx) => (
          <div key={tx.tx_hash} className="live-item">
            <span className="live-time">{formatTime(tx.block_timestamp)}</span>
            <span className="live-builder">{tx.builder_code}</span>
            <a
              className="live-hash"
              href={`https://basescan.org/tx/${tx.tx_hash}`}
              target="_blank"
              rel="noopener"
              title={tx.tx_hash}
            >
              {tx.tx_hash.slice(0, 10)}...{tx.tx_hash.slice(-6)}
            </a>
            <span className="live-value">{formatEth(tx.value_wei)}</span>
          </div>
        ))}
        {transactions.length === 0 && (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-dim)', fontFamily: 'var(--mono)', fontSize: '0.8rem' }}>
            No tagged transactions yet — scanner is warming up...
          </div>
        )}
      </div>
    </div>
  );
}
