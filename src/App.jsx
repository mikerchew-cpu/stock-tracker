import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import './storage.js';

// Import all modules
import MasterDashboard from './components/master-dashboard.jsx';
import PortfolioTracker from './components/portfolio-tracker.jsx';
import DividendTracker from './components/dividend-tracker.jsx';
import SwingTraderPro from './components/swing-trader-pro.jsx';
import LongtermInvestor from './components/longterm-investor.jsx';
import MarketCrashAlerts from './components/market-crash-alerts.jsx';
import EconomicCalendar from './components/economic-calendar.jsx';
import EarningsQuality from './components/earnings-quality.jsx';
import NewsSentiment from './components/news-sentiment.jsx';
import OptionsHedging from './components/options-hedging.jsx';
import RiskCorrelation from './components/risk-correlation.jsx';
import RebalancingAdvisor from './components/rebalancing-advisor.jsx';
import ValuationScreener from './components/valuation-screener.jsx';

// Navigation component
function Navigation() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: '🏠' },
    { path: '/portfolio', label: 'Portfolio', icon: '💼' },
    { path: '/dividends', label: 'Dividends', icon: '💰' },
    { path: '/swing', label: 'Swing Trader', icon: '📈' },
    { path: '/longterm', label: 'LT Monitor', icon: '🏦' },
    { path: '/crash', label: 'Crash Alert', icon: '📉' },
    { path: '/calendar', label: 'Eco. Calendar', icon: '📡' },
    { path: '/earnings', label: 'Earnings', icon: '📊' },
    { path: '/news', label: 'News', icon: '📰' },
    { path: '/options', label: 'Options', icon: '🎯' },
    { path: '/risk', label: 'Risk & Corr.', icon: '🛡️' },
    { path: '/rebalance', label: 'Rebalance', icon: '⚖️' },
    { path: '/screener', label: 'Screener', icon: '🔍' },
  ];

  return (
    <nav style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      background: '#03050f',
      borderBottom: '1px solid #131b38',
      zIndex: 1000,
      padding: '0 20px'
    }}>
      <div style={{
        maxWidth: 1400,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 56
      }}>
        <Link to="/" style={{
          fontSize: 16,
          fontWeight: 900,
          color: '#f0f4ff',
          textDecoration: 'none',
          letterSpacing: -0.5
        }}>
          <span style={{ color: '#06b6d4' }}>Portfolio</span> Intelligence
        </Link>

        {/* Mobile menu button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          style={{
            display: 'none',
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            fontSize: 24,
            cursor: 'pointer'
          }}
          className="mobile-menu-btn"
        >
          ☰
        </button>

        {/* Desktop nav */}
        <div style={{
          display: 'flex',
          gap: 4,
          overflowX: 'auto',
          flexWrap: 'nowrap'
        }} className="desktop-nav">
          {navItems.map(item => (
            <Link
              key={item.path}
              to={item.path}
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 700,
                color: location.pathname === item.path ? '#06b6d4' : '#94a3b8',
                background: location.pathname === item.path ? '#06b6d411' : 'transparent',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s'
              }}
            >
              {item.icon} {item.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Mobile nav dropdown */}
      {isOpen && (
        <div style={{
          position: 'absolute',
          top: 56,
          left: 0,
          right: 0,
          background: '#080c1a',
          borderBottom: '1px solid #131b38',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }} className="mobile-nav">
          {navItems.map(item => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setIsOpen(false)}
              style={{
                padding: '12px 16px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                color: location.pathname === item.path ? '#06b6d4' : '#94a3b8',
                background: location.pathname === item.path ? '#06b6d411' : 'transparent',
                textDecoration: 'none'
              }}
            >
              {item.icon} {item.label}
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}

// Main App component
function App() {
  return (
    <Router>
      <div style={{
        minHeight: '100vh',
        background: '#03050f',
        color: '#f0f4ff',
        fontFamily: "'Inter',-apple-system,sans-serif"
      }}>
        <Navigation />
        <main style={{ paddingTop: 56 }}>
          <Routes>
            <Route path="/" element={<MasterDashboard />} />
            <Route path="/portfolio" element={<PortfolioTracker />} />
            <Route path="/dividends" element={<DividendTracker />} />
            <Route path="/swing" element={<SwingTraderPro />} />
            <Route path="/longterm" element={<LongtermInvestor />} />
            <Route path="/crash" element={<MarketCrashAlerts />} />
            <Route path="/calendar" element={<EconomicCalendar />} />
            <Route path="/earnings" element={<EarningsQuality />} />
            <Route path="/news" element={<NewsSentiment />} />
            <Route path="/options" element={<OptionsHedging />} />
            <Route path="/risk" element={<RiskCorrelation />} />
            <Route path="/rebalance" element={<RebalancingAdvisor />} />
            <Route path="/screener" element={<ValuationScreener />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
