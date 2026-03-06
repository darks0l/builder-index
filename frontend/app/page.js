'use client';
import { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/Navbar';
import StatsBar from '../components/StatsBar';
import BubbleMap from '../components/BubbleMap';
import Leaderboard from '../components/Leaderboard';
import LiveFeed from '../components/LiveFeed';
import Footer from '../components/Footer';
import { fetchStats, fetchBuilders, fetchLeaderboard, fetchLive } from '../lib/api';

export default function Home() {
  const [stats, setStats] = useState(null);
  const [builders, setBuilders] = useState([]);
  const [leaderboard, setLeaderboard] = useState(null);
  const [live, setLive] = useState([]);
  const [period, setPeriod] = useState('7d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [statsData, buildersData, leaderData, liveData] = await Promise.allSettled([
        fetchStats(),
        fetchBuilders({ sort: 'tx_count', order: 'desc', limit: 100 }),
        fetchLeaderboard(period, 25),
        fetchLive(50),
      ]);

      if (statsData.status === 'fulfilled') setStats(statsData.value);
      if (buildersData.status === 'fulfilled') setBuilders(buildersData.value.items || buildersData.value);
      if (leaderData.status === 'fulfilled') setLeaderboard(leaderData.value);
      if (liveData.status === 'fulfilled') setLive(liveData.value);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadData();
    // Refresh live feed every 30s
    const interval = setInterval(async () => {
      try {
        const [liveData, statsData] = await Promise.allSettled([
          fetchLive(50),
          fetchStats(),
        ]);
        if (liveData.status === 'fulfilled') setLive(liveData.value);
        if (statsData.status === 'fulfilled') setStats(statsData.value);
      } catch {}
    }, 30000);
    return () => clearInterval(interval);
  }, [loadData]);

  const handlePeriodChange = async (newPeriod) => {
    setPeriod(newPeriod);
    try {
      const data = await fetchLeaderboard(newPeriod, 25);
      setLeaderboard(data);
    } catch {}
  };

  return (
    <>
      <Navbar />

      {/* Hero */}
      <section className="hero">
        <h1>BUILDER INDEX</h1>
        <p className="subtitle">ERC-8021 Builder Codes on Base — Real-Time</p>
        <StatsBar stats={stats} />
      </section>

      {/* Bubble Map */}
      <section className="section" id="map">
        <div className="section-header">
          <h2 className="section-title">// ECOSYSTEM MAP</h2>
        </div>
        {loading ? (
          <div className="loading"><div className="spinner" /> Loading builder data...</div>
        ) : builders.length > 0 ? (
          <BubbleMap builders={builders} />
        ) : (
          <div className="bubble-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
            <div style={{ textAlign: 'center', fontFamily: 'var(--mono)', color: 'var(--text-dim)' }}>
              <p style={{ fontSize: '1.2rem', marginBottom: '0.5rem' }}>No builders indexed yet</p>
              <p style={{ fontSize: '0.8rem' }}>Scanner is processing blocks — check back soon</p>
            </div>
          </div>
        )}
      </section>

      {/* Leaderboard + Live Feed */}
      <section className="section">
        <div className="two-col">
          <div>
            <Leaderboard
              data={leaderboard}
              period={period}
              onPeriodChange={handlePeriodChange}
            />
          </div>
          <div>
            <div className="section-header">
              <h2 className="section-title" style={{ fontSize: '1.1rem' }}>// LIVE FEED</h2>
            </div>
            <LiveFeed transactions={live} />
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
