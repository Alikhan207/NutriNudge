import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import MapScreen from './pages/Map';
import MealLog from './pages/MealLog';
import Report from './pages/Report';
import Settings from './pages/Settings';
import './index.css';

/* ── Bottom Navigation ──────────────────────────────── */
function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;

  if (path === '/' || path === '/settings') return null; // hide on onboarding & settings

  const tabs = [
    { icon: '🏠', label: 'Home', to: '/dashboard' },
    { icon: '🗺', label: 'Map', to: '/map' },
    { icon: '+', label: 'Log', to: '/meal-log', isCenter: true },
    { icon: '📊', label: 'Report', to: '/report' },
  ];

  return (
    <nav style={{
      position: 'fixed', bottom: 0, left: 0, right: 0,
      height: 72, background: 'var(--white)',
      boxShadow: '0 -4px 24px rgba(0,0,0,0.08)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-around',
      paddingBottom: 'env(safe-area-inset-bottom, 0)',
      zIndex: 100,
    }}>
      {tabs.map((tab) => {
        const active = path === tab.to;
        if (tab.isCenter) {
          return (
            <button key={tab.to} onClick={() => navigate(tab.to)} style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'var(--sage)', color: 'white',
              border: 'none', fontSize: 28, fontWeight: 700,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 4px 0 var(--sage-dark), 0 6px 16px rgba(76,175,125,0.35)',
              transform: 'translateY(-12px)',
              transition: 'all 0.15s ease',
            }}>
              {tab.icon}
            </button>
          );
        }
        return (
          <button key={tab.to} onClick={() => navigate(tab.to)} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
            color: active ? 'var(--sage)' : 'var(--ink-muted)',
            transition: 'color 0.2s',
          }}>
            <span style={{ fontSize: 22 }}>{tab.icon}</span>
            <span style={{ fontSize: 10, fontWeight: 600 }}>{tab.label}</span>
            {active && (
              <motion.div layoutId="nav-dot" style={{
                width: 5, height: 5, borderRadius: '50%',
                background: 'var(--sage)', marginTop: 1,
              }} />
            )}
          </button>
        );
      })}
    </nav>
  );
}

/* ── App ────────────────────────────────────────────── */
function AppContent() {
  const location = useLocation();

  // Request GPS permission early on app load
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(() => {}, () => {});
    }
  }, []);

  return (
    <>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<Onboarding />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/map" element={<MapScreen />} />
          <Route path="/meal-log" element={<MealLog />} />
          <Route path="/report" element={<Report />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </AnimatePresence>
      <BottomNav />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
