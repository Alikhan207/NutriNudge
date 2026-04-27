import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getLocalProfile, saveLocalProfile, getTodayMeals, checkNudge,
  acceptNudge, submitNudgeFeedback, predictCraving, getCurrentLocation,
  getNearbyOutlets,
} from '../services/api';

const stagger = (i) => ({
  initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 },
  transition: { delay: i * 0.08, duration: 0.4 },
});

const getGreeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [todayMeals, setTodayMeals] = useState(null);
  const [nudge, setNudge] = useState(null);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [craving, setCraving] = useState(null);
  const [nearbyOutlets, setNearbyOutlets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [xpFloat, setXpFloat] = useState(false);

  useEffect(() => {
    const p = getLocalProfile();
    if (!p) { navigate('/'); return; }
    setProfile(p);
  }, [navigate]);

  useEffect(() => {
    if (!profile?.id) return;
    (async () => {
      setLoading(true);
      const [meals, crav] = await Promise.all([
        getTodayMeals(profile.id), predictCraving(profile.id),
      ]);
      setTodayMeals(meals);
      if (crav) setCraving(crav);
      setLoading(false);
    })();
  }, [profile?.id]);

  const pollNudge = useCallback(async () => {
    if (!profile?.id) return;
    try {
      const loc = await getCurrentLocation();
      const d = await checkNudge(profile.id, loc.lat, loc.lon);
      if (d?.should_nudge || d?.triggered) { setNudge(d); setNudgeDismissed(false); }
      // Also fetch nearby outlets
      const outletData = await getNearbyOutlets(loc.lat, loc.lon, profile.health_condition, 300);
      if (outletData?.outlets) setNearbyOutlets(outletData.outlets);
      else if (Array.isArray(outletData)) setNearbyOutlets(outletData);
    } catch {}
  }, [profile?.id, profile?.health_condition]);

  useEffect(() => {
    pollNudge();
    const id = setInterval(pollNudge, 30000);
    return () => clearInterval(id);
  }, [pollNudge]);

  const handleAcceptNudge = async () => {
    if (nudge?.nudge_id) {
      await acceptNudge(nudge.nudge_id);
      await submitNudgeFeedback(nudge.nudge_id, true);
    }
    // XP animation
    const p = getLocalProfile();
    if (p) { p.xp = (p.xp || 0) + 20; saveLocalProfile(p); setProfile({ ...p }); }
    setXpFloat(true);
    setTimeout(() => setXpFloat(false), 1500);
    setNudgeDismissed(true);
  };

  const handleDismissNudge = async () => {
    if (nudge?.nudge_id) await submitNudgeFeedback(nudge.nudge_id, false);
    setNudgeDismissed(true);
  };

  if (!profile) return null;

  const xp = profile.xp || 0, XP_T = 500, level = Math.floor(xp / XP_T) + 1;
  const streak = profile.streak || 0;
  const totalCal = todayMeals?.total_calories ?? todayMeals?.total_calories_today ?? 0;
  const totalPro = todayMeals?.total_protein ?? 0;
  const calT = profile.daily_calorie_target || 1800;
  const pct = Math.min((totalCal / calT) * 100, 100);
  const R = 54, C = 2 * Math.PI * R, off = C * (1 - pct / 100);
  const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const todayIdx = (new Date().getDay() + 6) % 7;

  const riskColor = { high: 'var(--rose)', medium: 'var(--amber)', low: 'var(--sage)' };
  const riskPill = { high: 'pill-rose', medium: 'pill-amber', low: 'pill-sage' };

  // Nudge risk bar width
  const nudgeRisk = nudge?.risk_score ?? 0.5;

  return (
    <div style={{
      background: 'radial-gradient(ellipse at 30% 20%, rgba(76,175,125,0.10) 0%, transparent 60%), radial-gradient(ellipse at 70% 80%, rgba(245,158,11,0.06) 0%, transparent 60%), var(--cream)',
      minHeight: '100vh', maxWidth: 420, margin: '0 auto', padding: '52px 20px 100px',
    }}>
      {/* Header */}
      <motion.div {...stagger(0)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <p style={{ fontSize: 14, color: 'var(--ink-muted)' }}>{getGreeting()},</p>
          <p style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>{profile.name || 'Friend'}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="pill pill-amber" style={{ fontSize: 13 }}>🔥 {streak} days</span>
          <button onClick={() => navigate('/settings')} style={{
            background: 'var(--white)', border: '1px solid var(--border)', borderRadius: '50%',
            width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', fontSize: 16,
          }}>⚙️</button>
        </div>
      </motion.div>

      {/* XP Bar */}
      <motion.div {...stagger(0.5)} className="card-flat" style={{ padding: '14px 18px', marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Level {level}</span>
          <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--sage)' }}>{xp % XP_T}/{XP_T} XP</span>
        </div>
        <div style={{ height: 7, background: 'var(--cream-dark)', borderRadius: 999, marginTop: 8, overflow: 'hidden' }}>
          <motion.div initial={{ width: 0 }} animate={{ width: `${(xp % XP_T) / XP_T * 100}%` }} transition={{ duration: 1, delay: 0.3 }}
            style={{ height: '100%', background: 'var(--sage)', borderRadius: 999 }} />
        </div>
      </motion.div>

      {/* Calorie Progress Ring */}
      <motion.div {...stagger(1)} className="card" style={{
        padding: 28, background: 'var(--sage-light)', border: 'none', marginTop: 20, textAlign: 'center',
      }}>
        <p style={{ fontSize: 13, color: 'var(--ink-muted)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 20 }}>Today's Progress</p>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div className="skeleton" style={{ width: 140, height: 140, borderRadius: '50%' }} />
            <div className="skeleton" style={{ width: 180, height: 20 }} />
          </div>
        ) : (
          <>
            <svg width="140" height="140" viewBox="0 0 140 140" style={{ display: 'block', margin: '0 auto', filter: 'drop-shadow(0 0 12px rgba(76,175,125,0.25))' }}>
              <circle cx="70" cy="70" r={R} fill="none" stroke="#D4EAE0" strokeWidth="10" />
              <circle cx="70" cy="70" r={R} fill="none" stroke="var(--sage)" strokeWidth="10"
                strokeDasharray={C} strokeDashoffset={off} strokeLinecap="round"
                style={{ transform: 'rotate(-90deg)', transformOrigin: 'center', transition: 'stroke-dashoffset 1.2s ease' }} />
              <text x="70" y="60" textAnchor="middle" style={{ fontFamily: 'var(--font-display)', fontSize: 32, fill: 'var(--sage-dark)', fontWeight: 700 }}>{totalCal}</text>
              <text x="70" y="78" textAnchor="middle" style={{ fontFamily: 'var(--font-body)', fontSize: 11, fill: 'var(--ink-muted)' }}>/ {calT} cal</text>
              <text x="70" y="96" textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fill: 'var(--sage)' }}>{Math.round(pct)}%</text>
            </svg>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 20 }}>
              <span className="pill pill-sage">🔥 {totalCal} cal</span>
              <span className="pill pill-sky">💪 {totalPro}g protein</span>
              <span className="pill pill-amber">🍽️ {todayMeals?.meals?.length || 0} meals</span>
            </div>
          </>
        )}
      </motion.div>

      {/* Craving Window Prediction */}
      {craving && (
        <motion.div {...stagger(1.5)} style={{
          padding: '14px 18px', marginTop: 16, display: 'flex', alignItems: 'center', gap: 12,
          borderLeft: '4px solid var(--amber)', borderRadius: 'var(--radius-sm)',
          background: 'linear-gradient(135deg, var(--amber-light) 0%, var(--white) 100%)',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <motion.span animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 2 }} style={{ fontSize: 22 }}>🔮</motion.span>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--amber)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Craving window</p>
            <p style={{ fontSize: 14, marginTop: 2 }}>
              {craving.active_craving_type || craving.predicted_time || craving.message || 'Around 3:00 PM — stay prepared!'}
            </p>
          </div>
        </motion.div>
      )}

      {/* Nudge Alert Card */}
      <AnimatePresence>
        {nudge && !nudgeDismissed && (
          <motion.div
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
            style={{
              borderLeft: '4px solid var(--rose)', padding: 18,
              background: 'linear-gradient(135deg, var(--rose-light) 0%, var(--white) 100%)',
              marginTop: 16, borderRadius: 'var(--radius-sm)',
              boxShadow: '0 4px 20px rgba(244,63,94,0.12)',
              animation: 'nudge-pulse 3s ease infinite',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--rose)' }}>⚠️ Nudge Alert</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {nudge.craving_window_active && <span className="pill pill-amber" style={{ fontSize: 9 }}>🔮 Craving Window</span>}
                {nudge.is_anomaly && <span className="pill pill-rose" style={{ fontSize: 9 }}>⚡ Anomaly</span>}
              </div>
            </div>
            {nudge.outlet_name && <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{nudge.outlet_name}</p>}
            <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--ink-soft)' }}>
              {nudge.nudge_message || nudge.message || "You're near a risky outlet."}
            </p>
            {/* Risk bar */}
            <div style={{ marginTop: 12, marginBottom: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 10, color: 'var(--ink-muted)' }}>Risk Score</span>
                <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: nudgeRisk > 0.7 ? 'var(--rose)' : nudgeRisk > 0.4 ? 'var(--amber)' : 'var(--sage)' }}>
                  {(nudgeRisk * 100).toFixed(0)}%
                </span>
              </div>
              <div style={{ height: 6, background: 'var(--cream-dark)', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: 999,
                  width: `${nudgeRisk * 100}%`,
                  background: nudgeRisk > 0.7 ? 'var(--rose)' : nudgeRisk > 0.4 ? 'var(--amber)' : 'var(--sage)',
                  transition: 'width 0.6s ease',
                }} />
              </div>
            </div>
            {nudge.alternative_suggestion && (
              <p style={{ fontSize: 13, color: 'var(--sage-dark)', marginTop: 8, fontStyle: 'italic' }}>
                💡 {nudge.alternative_suggestion}
              </p>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button className="btn-primary" onClick={handleAcceptNudge} style={{
                background: 'var(--sage)', width: 'auto', padding: '10px 18px', fontSize: 13,
                boxShadow: '0 4px 0 var(--sage-dark), 0 6px 16px rgba(76,175,125,0.3)',
              }}>🍊 Show Alternative</button>
              <button onClick={handleDismissNudge} style={{
                background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: 10, fontSize: 13,
              }}>Dismiss</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* XP Float animation */}
      <AnimatePresence>
        {xpFloat && (
          <motion.div
            initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -60 }} exit={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
            style={{
              position: 'fixed', top: '40%', left: '50%', transform: 'translateX(-50%)',
              fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 700, color: 'var(--sage)',
              zIndex: 200, textShadow: '0 2px 12px rgba(76,175,125,0.4)',
            }}
          >+20 XP</motion.div>
        )}
      </AnimatePresence>

      {/* This Week */}
      <motion.div {...stagger(3)} className="card-flat" style={{ padding: 20, marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>This Week</span>
          {streak >= 5 && <span className="pill pill-amber" style={{ fontSize: 10 }}>🏆 Perfect week incoming</span>}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
          {DAYS.map((d, i) => { const done = i < todayIdx, isToday = i === todayIdx; return (
            <div key={d} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{ position: 'relative' }}>
                {isToday && <div style={{ position: 'absolute', inset: -4, borderRadius: '50%', border: '2px solid var(--amber)', opacity: 0.4, animation: 'pulse-ring 2s ease infinite' }} />}
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: done ? 'var(--sage)' : isToday ? 'var(--white)' : 'var(--cream-dark)',
                  border: isToday ? '2px solid var(--amber)' : 'none',
                  color: done ? 'white' : isToday ? 'var(--amber)' : 'transparent',
                  fontSize: 14, fontWeight: 600,
                }}>{done ? '✓' : isToday ? '•' : ''}</div>
              </div>
              <span style={{ fontSize: 10, color: 'var(--ink-muted)' }}>{d}</span>
            </div>
          ); })}
        </div>
      </motion.div>

      {/* Nearby Outlets Preview */}
      {nearbyOutlets.length > 0 && (
        <motion.div {...stagger(3.5)} className="card-flat" style={{ padding: 20, marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Nearby Outlets</span>
            <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{nearbyOutlets.length} in 300m</span>
          </div>
          {nearbyOutlets.slice(0, 4).map((o, i) => {
            const risk = o.risk_level || o.risk || 'medium';
            return (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0',
                borderBottom: i < 3 ? '1px solid var(--cream-dark)' : 'none',
              }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: riskColor[risk], flexShrink: 0 }} />
                <span style={{ fontSize: 13, flex: 1 }}>{o.name}</span>
                {o.distance_meters && <span style={{ fontSize: 11, color: 'var(--ink-muted)', fontFamily: 'var(--font-mono)' }}>{Math.round(o.distance_meters)}m</span>}
                <span className={`pill ${riskPill[risk]}`} style={{ fontSize: 9 }}>{risk}</span>
              </div>
            );
          })}
          <button onClick={() => navigate('/map')} style={{
            background: 'none', border: 'none', color: 'var(--sage)', cursor: 'pointer',
            fontSize: 13, fontWeight: 500, marginTop: 10, padding: 0,
          }}>Open full radar →</button>
        </motion.div>
      )}

      {/* Log Meal CTA */}
      <motion.div {...stagger(4)} className="card" style={{ padding: 20, marginTop: 16, cursor: 'pointer' }} onClick={() => navigate('/meal-log')}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><span style={{ fontSize: 24 }}>🍽️</span><p style={{ fontSize: 15, fontWeight: 500, marginTop: 4 }}>Log what you just ate</p><span className="pill pill-sage" style={{ marginTop: 6 }}>+25 XP per meal</span></div>
          <span style={{ fontSize: 20, color: 'var(--sage)' }}>→</span>
        </div>
      </motion.div>

      {/* Risk Radar CTA (if no outlets loaded yet) */}
      {nearbyOutlets.length === 0 && (
        <motion.div {...stagger(5)} className="card-flat" style={{ padding: 20, marginTop: 16, cursor: 'pointer' }} onClick={() => navigate('/map')}>
          <p style={{ fontSize: 14, fontWeight: 600 }}>Nearby Risk Radar</p>
          <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>Tap to see live map with outlets</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <span className="pill pill-rose" style={{ fontSize: 10 }}>🔴 High Risk</span>
            <span className="pill pill-amber" style={{ fontSize: 10 }}>🟡 Medium</span>
            <span className="pill pill-sage" style={{ fontSize: 10 }}>🟢 Safe</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--sage)', marginTop: 14 }}>Open live map →</p>
        </motion.div>
      )}
    </div>
  );
}
