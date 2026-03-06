'use client';
import { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import * as d3 from 'd3';
import Navbar from '../../../components/Navbar';
import Footer from '../../../components/Footer';
import { fetchBuilder, formatNumber, formatAddress, formatTime, formatEth, getCategoryColor } from '../../../lib/api';

function ActivityChart({ daily }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!daily || daily.length === 0 || !svgRef.current) return;

    const data = [...daily].reverse().slice(-30);
    const margin = { top: 10, right: 10, bottom: 30, left: 40 };
    const width = svgRef.current.parentElement.clientWidth - margin.left - margin.right;
    const height = 200 - margin.top - margin.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3.scaleBand()
      .domain(data.map(d => d.date))
      .range([0, width])
      .padding(0.3);

    const y = d3.scaleLinear()
      .domain([0, d3.max(data, d => d.tx_count) || 1])
      .range([height, 0]);

    // Grid lines
    g.selectAll('.grid-line')
      .data(y.ticks(4))
      .enter()
      .append('line')
      .attr('x1', 0).attr('x2', width)
      .attr('y1', d => y(d)).attr('y2', d => y(d))
      .attr('stroke', 'rgba(100, 140, 255, 0.08)');

    // Bars
    g.selectAll('.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('x', d => x(d.date))
      .attr('y', d => y(d.tx_count))
      .attr('width', x.bandwidth())
      .attr('height', d => height - y(d.tx_count))
      .attr('fill', '#4a8eff')
      .attr('opacity', 0.6)
      .attr('rx', 2);

    // X axis
    g.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).tickValues(
        data.filter((_, i) => i % Math.ceil(data.length / 6) === 0).map(d => d.date)
      ))
      .selectAll('text')
      .attr('fill', '#8888aa')
      .attr('font-family', "'Space Mono', monospace")
      .attr('font-size', 9)
      .attr('transform', 'rotate(-30)')
      .attr('text-anchor', 'end');

    g.selectAll('.domain, .tick line').attr('stroke', 'rgba(100, 140, 255, 0.15)');

    // Y axis
    g.append('g')
      .call(d3.axisLeft(y).ticks(4).tickFormat(formatNumber))
      .selectAll('text')
      .attr('fill', '#8888aa')
      .attr('font-family', "'Space Mono', monospace")
      .attr('font-size', 9);

  }, [daily]);

  return <svg ref={svgRef} style={{ width: '100%', height: 200 }} />;
}

export default function BuilderProfile() {
  const params = useParams();
  const code = decodeURIComponent(params.code);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBuilder(code)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) return (
    <>
      <Navbar />
      <div className="section" style={{ paddingTop: '6rem' }}>
        <div className="loading"><div className="spinner" /> Loading builder profile...</div>
      </div>
    </>
  );

  if (!data || !data.builder) return (
    <>
      <Navbar />
      <div className="section" style={{ paddingTop: '6rem', textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'var(--mono)', color: 'var(--text-dim)', marginBottom: '1rem' }}>
          Builder not found
        </h2>
        <p style={{ color: 'var(--text-muted)' }}>Code: {code}</p>
        <Link href="/" style={{ marginTop: '1rem', display: 'inline-block' }}>← Back to Index</Link>
      </div>
    </>
  );

  const { builder, transactions, daily } = data;
  const isDarksol = builder.code === 'bc_n0vop0yg';

  return (
    <>
      <Navbar />
      <section className="section" style={{ paddingTop: '6rem' }}>
        {/* Back link */}
        <Link href="/" style={{ fontFamily: 'var(--mono)', fontSize: '0.8rem', color: 'var(--text-dim)', marginBottom: '2rem', display: 'inline-block' }}>
          ← Back to Index
        </Link>

        {/* Profile Header */}
        <div className="profile-header">
          <div className="profile-avatar" style={{
            borderColor: getCategoryColor(builder.category || 'unknown'),
            color: getCategoryColor(builder.category || 'unknown'),
          }}>
            {isDarksol ? '🌑' : '◆'}
          </div>
          <div className="profile-info">
            <h1>
              {builder.code}
              {isDarksol && <span style={{ color: 'var(--gold)', marginLeft: '0.5rem', fontSize: '0.8em' }}>🌑</span>}
            </h1>
            <div className="profile-meta">
              {builder.project_name && <span style={{ color: 'var(--blue-bright)', marginRight: '1rem' }}>{builder.project_name}</span>}
              <span className={`category-badge ${builder.category || 'unknown'}`}>
                {builder.category || 'unknown'}
              </span>
              {builder.basename && <span style={{ marginLeft: '1rem' }}>{builder.basename}</span>}
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="profile-stats">
          <div className="profile-stat-card">
            <div className="stat-value">{formatNumber(builder.tx_count)}</div>
            <div className="stat-label">Total Transactions</div>
          </div>
          <div className="profile-stat-card">
            <div className="stat-value">{new Date(builder.first_seen * 1000).toLocaleDateString()}</div>
            <div className="stat-label">First Seen</div>
          </div>
          <div className="profile-stat-card">
            <div className="stat-value">{formatTime(builder.last_seen)}</div>
            <div className="stat-label">Last Active</div>
          </div>
          <div className="profile-stat-card">
            <div className="stat-value">
              {daily && daily.length > 0
                ? Math.round(daily.reduce((s, d) => s + d.tx_count, 0) / daily.length)
                : 0}
            </div>
            <div className="stat-label">Avg Daily TXs</div>
          </div>
        </div>

        {/* Activity Chart */}
        {daily && daily.length > 0 && (
          <div className="chart-container">
            <div className="chart-title">Daily Activity (Last {Math.min(daily.length, 30)} Days)</div>
            <ActivityChart daily={daily} />
          </div>
        )}

        {/* Recent Transactions */}
        <div className="section-header">
          <h2 className="section-title" style={{ fontSize: '1.1rem' }}>// RECENT TRANSACTIONS</h2>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>TX Hash</th>
                <th>From</th>
                <th>To</th>
                <th style={{ textAlign: 'right' }}>Value</th>
                <th style={{ textAlign: 'right' }}>Gas</th>
              </tr>
            </thead>
            <tbody>
              {transactions && transactions.map(tx => (
                <tr key={tx.tx_hash}>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    {formatTime(tx.block_timestamp)}
                  </td>
                  <td>
                    <a
                      href={`https://basescan.org/tx/${tx.tx_hash}`}
                      target="_blank"
                      rel="noopener"
                      style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem' }}
                    >
                      {tx.tx_hash.slice(0, 10)}...{tx.tx_hash.slice(-6)}
                    </a>
                  </td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    {formatAddress(tx.from_addr)}
                  </td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    {formatAddress(tx.to_addr)}
                  </td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', textAlign: 'right' }}>
                    {formatEth(tx.value_wei)}
                  </td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', textAlign: 'right', color: 'var(--text-dim)' }}>
                    {tx.gas_used ? formatNumber(tx.gas_used) : '—'}
                  </td>
                </tr>
              ))}
              {(!transactions || transactions.length === 0) && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '2rem' }}>
                    No transactions found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Footer />
    </>
  );
}
