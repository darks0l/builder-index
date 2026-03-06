'use client';
import Link from 'next/link';

export default function Navbar() {
  return (
    <nav className="navbar">
      <div className="nav-inner">
        <Link href="/" className="nav-logo">
          <span className="logo-icon">◆</span>
          BUILDER INDEX
        </Link>
        <ul className="nav-links">
          <li><Link href="/#map">Map</Link></li>
          <li><Link href="/#leaderboard">Leaderboard</Link></li>
          <li><Link href="/#live">Live Feed</Link></li>
          <li>
            <span className="nav-badge">
              <span className="pulse-dot"></span>
              INDEXING
            </span>
          </li>
          <li><a href="https://darksol.net" target="_blank" rel="noopener">DARKSOL</a></li>
        </ul>
      </div>
    </nav>
  );
}
