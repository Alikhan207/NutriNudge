import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getLocalProfile, getPatterns, getWeeklyReport } from '../services/api';

const BADGES = [
  { emoji: '🥗', label: 'Veggie Day', color: '#4CAF7D', desc: 'Logged vegetables 3 days in a row' },
  { emoji: '🔥', label: '7 Day Streak', color: '#F59E0B', desc: 'Perfect 7-day eating streak' },
  { emoji: '⚡', label: 'Nudge Champ', color: '#0EA5E9', desc: 'Accepted 10 nudge suggestions' },
  { emoji: '🎯', label: 'Pattern Breaker', color: '#A855F7', desc: 'Broke your 3PM snack habit' },
  { emoji: '???', label: '???', color: '#C8C4BC', desc: 'Keep going to unlock', locked: true },
  { emoji: '???', label: '???', color: '#C8C4BC', desc: 'Keep going to unlock', locked: true },
];

function stagger(i) {
  return { initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.1, duration: 0.4 } };
}

function SkeletonCard({ height = 120 }) {
  return <div className="skeleton" style={{ height, borderRadius: 'var(--radius-md)', marginBottom: 12 }} />;
}

export default function Report() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [patterns, setPatterns] = useState(null);
  const [weekStats, setWeekStats] = useState({ weekMeals: 0, weekVisits: 0, weekNudges: 0, nudgesAccepted: 0 });
  const [checked, setChecked] = useState({});
  const [floats, setFloats] = useState({});
  const [hoveredBadge, setHoveredBadge] = useState(null);

  const profile = getLocalProfile();

  useEffect(() => {
    (async () => {
      setLoading(true);
      if (!profile?.id) { setLoading(false); return; }
      try {
        const [patternsData, reportData] = await Promise.all([
          getPatterns(profile.id),
          getWeeklyReport(profile.id),
        ]);
        setPatterns(patternsData);
        setReport(reportData?.report || reportData?.weekly_report || null);
        setWeekStats({
          weekMeals: reportData?.week_meals ?? reportData?.total_meals ?? 0,
          weekVisits: reportData?.week_visits ?? 0,
          weekNudges: reportData?.week_nudges ?? reportData?.total_nudges ?? 0,
          nudgesAccepted: reportData?.nudges_accepted ?? 0,
        });
      } catch (e) { console.error('Report fetch error:', e); }
      setLoading(false);
    })();
  }, []);

  const toggleGoal = (id, xp) => {
    if (checked[id]) return;
    setChecked(prev => ({ ...prev, [id]: true }));
    setFloats(prev => ({ ...prev, [id]: true }));
    const p = getLocalProfile();
    if (p) { p.xp = (p.xp || 0) + xp; localStorage.setItem('nn_profile', JSON.stringify(p)); }
    setTimeout(() => setFloats(prev => ({ ...prev, [id]: false })), 1200);
  };

  // Extract goals from patterns or use defaults
  const coachingTip = patterns?.grok_enrichment?.coaching_tip || patterns?.coaching_tip || '';
  const goals = coachingTip
    ? coachingTip.split('\n').filter(l => l.trim()).map((text, i) => ({ id: i + 1, text: text.replace(/^[-•\d.]+\s*/, ''), xp: 15 }))
    : [
        { id: 1, text: 'Drink water before every 3 PM craving', xp: 15 },
        { id: 2, text: 'Log meals within 30 minutes of eating', xp: 15 },
        { id: 3, text: 'Choose the fruit cart over the stall twice', xp: 20 },
      ];

  // Craving windows from patterns
  const cravingWindows = patterns?.craving_windows || patterns?.grok_enrichment?.craving_windows || [];
  const highRiskOutlets = patterns?.high_risk_outlets || patterns?.grok_enrichment?.high_risk_outlets || [];
  const streakOutlets = patterns?.streak_outlets || patterns?.grok_enrichment?.streak_outlets || [];

  const xp = profile?.xp || 0;
  const XP_T = 500;
  const level = Math.floor(xp / XP_T) + 1;

  // Date range for header
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - now.getDay() + 1);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  // Ring for next check-in
  const daysLeft = 7 - now.getDay();
  const ringR = 18, ringC = 2 * Math.PI * ringR;
  const ringOff = ringC * (1 - (7 - daysLeft) / 7);

  return (
    <div style={{ background: 'var(--cream)', minHeight: '100vh', maxWidth: 420, margin: '0 auto', paddingBottom: 100 }}>

      {/* ── Hero Section ──────────────────────────────── */}
      <motion.div {...stagger(0)} style={{
        background: 'linear-gradient(135deg, var(--sage-light) 0%, #E0F4E8 100%)',
        borderRadius: '0 0 32px 32px', padding: '52px 24px 32px', marginBottom: 24,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 36 }}>Your Week</h1>
            <p style={{ fontSize: 13, color: 'var(--ink-muted)', marginTop: 4 }}>{fmt(weekStart)} – {fmt(weekEnd)}</p>
          </div>
          <button onClick={() => navigate('/settings')} style={{
            background: 'var(--white)', border: '1px solid var(--border)', borderRadius: '50%',
            width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', fontSize: 16,
          }}>⚙️</button>
        </div>
        <div style={{ marginTop: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 20 }}>⭐</span>
            <span style={{ fontSize: 15, fontWeight: 500 }}>{xp} XP earned · Level {level}</span>
          </div>
          <div style={{ height: 6, background: 'var(--cream-dark)', borderRadius: 999, marginTop: 10, overflow: 'hidden' }}>
            <motion.div initial={{ width: 0 }} animate={{ width: `${(xp % XP_T) / XP_T * 100}%` }} transition={{ duration: 1 }}
              style={{ height: '100%', background: 'var(--sage)', borderRadius: 999 }} />
          </div>
          <p style={{ fontSize: 12, color: 'var(--ink-muted)', textAlign: 'right', marginTop: 4 }}>{XP_T - (xp % XP_T)} XP to Level {level + 1}</p>
        </div>
      </motion.div>

      {/* Loading skeleton */}
      {loading && (
        <div style={{ padding: '0 20px' }}>
          <SkeletonCard height={80} />
          <SkeletonCard height={200} />
          <SkeletonCard height={120} />
        </div>
      )}

      {!loading && (
        <>
          {/* ── Stats Row ─────────────────────────────────── */}
          <div style={{ padding: '0 20px', display: 'flex', gap: 10 }}>
            {[
              { num: weekStats.weekMeals || profile?.streak || '0', label: 'Meals Logged' },
              { num: `${weekStats.nudgesAccepted}/${weekStats.weekNudges || '–'}`, label: 'Nudges Accepted' },
              { num: weekStats.weekVisits || '0', label: 'Visits Tracked' },
            ].map((s, i) => (
              <motion.div key={s.label} {...stagger(i + 1)} className="card-flat"
                style={{ flex: 1, padding: '16px 12px', textAlign: 'center' }}>
                <p style={{ fontFamily: 'var(--font-display)', fontSize: 28, color: 'var(--sage)' }}>{s.num}</p>
                <p style={{ fontSize: 10, color: 'var(--ink-muted)', marginTop: 4 }}>{s.label}</p>
              </motion.div>
            ))}
          </div>

          {/* ── Craving Windows (ML Patterns) ──────────────── */}
          {cravingWindows.length > 0 && (
            <motion.div {...stagger(3)} style={{ padding: '0 20px', marginTop: 20 }}>
              <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>🔮 Craving Patterns</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {cravingWindows.map((cw, i) => (
                  <div key={i} className="card-flat" style={{
                    padding: '14px 16px', borderLeft: '3px solid var(--amber)',
                    display: 'flex', alignItems: 'center', gap: 12,
                  }}>
                    <span style={{ fontSize: 20 }}>🧠</span>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 13, fontWeight: 500 }}>
                        {cw.day || 'Daily'} {cw.start_time || cw.time_range || ''}–{cw.end_time || ''}
                      </p>
                      <p style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {cw.type || cw.craving_type || 'snack'} · {cw.confidence ? `${Math.round(cw.confidence * 100)}% confidence` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* ── High Risk Outlets ───────────────────────────── */}
          {highRiskOutlets.length > 0 && (
            <motion.div {...stagger(3.5)} style={{ padding: '0 20px', marginTop: 20 }}>
              <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>⚠️ High Risk Outlets</p>
              {highRiskOutlets.map((o, i) => (
                <div key={i} className="card-flat" style={{
                  padding: '12px 16px', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10,
                }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--rose)' }} />
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 13, fontWeight: 500 }}>{o.name || o.outlet_name}</p>
                    {o.visit_count && <p style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{o.visit_count} visits this week</p>}
                  </div>
                  {o.swap_suggestion && <span className="pill pill-sage" style={{ fontSize: 9 }}>💡 {o.swap_suggestion}</span>}
                </div>
              ))}
            </motion.div>
          )}

          {/* ── Streak Outlet Warning ───────────────────────── */}
          {streakOutlets.length > 0 && (
            <motion.div {...stagger(3.7)} style={{ padding: '0 20px', marginTop: 16 }}>
              {streakOutlets.map((so, i) => (
                <div key={i} style={{
                  background: 'var(--amber-light)', borderRadius: 'var(--radius-sm)',
                  padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8,
                }}>
                  <span style={{ fontSize: 18 }}>⚠️</span>
                  <p style={{ fontSize: 13, color: '#92400E' }}>
                    You've visited <strong>{so.name || so.outlet_name}</strong> for {so.streak_days || so.consecutive_days || 'multiple'} days in a row
                  </p>
                </div>
              ))}
            </motion.div>
          )}

          {/* ── Behavioral Insight (AI Report) ────────────── */}
          <motion.div {...stagger(4)} style={{ padding: '0 20px', marginTop: 20 }}>
            <div className="card" style={{ padding: 28 }}>
              <p style={{ fontSize: 10, letterSpacing: '0.12em', color: 'var(--sage-dark)', marginBottom: 16, textTransform: 'uppercase' }}>
                YOUR WEEKLY INTELLIGENCE
              </p>
              {report ? (
                <div>
                  {(typeof report === 'string' ? report.split('\n\n') : [report]).map((para, i) => (
                    <p key={i} style={{
                      fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 16, lineHeight: 1.85,
                      marginBottom: 12,
                    }}>{para}</p>
                  ))}
                </div>
              ) : (
                <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 17, lineHeight: 1.85 }}>
                  Your weekly intelligence report is being generated. Log more meals and interact with nudges to get personalized insights here.
                </p>
              )}

              <div style={{ height: 1, background: 'var(--cream-dark)', margin: '20px 0' }} />

              <p style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--sage-dark)', marginBottom: 14, textTransform: 'uppercase' }}>
                GOALS FOR NEXT WEEK
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {goals.slice(0, 3).map(g => (
                  <motion.div key={g.id} whileTap={{ scale: 0.98 }}
                    className="card-flat" onClick={() => toggleGoal(g.id, g.xp)}
                    style={{
                      borderLeft: `3px solid var(--sage)`, padding: '14px 16px',
                      display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', position: 'relative',
                    }}>
                    <div style={{
                      width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                      border: checked[g.id] ? 'none' : '2px solid var(--border)',
                      background: checked[g.id] ? 'var(--sage)' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: 'white', fontSize: 12, fontWeight: 700, transition: 'all 0.2s',
                    }}>
                      {checked[g.id] && '✓'}
                    </div>
                    <span style={{
                      fontSize: 14, flex: 1,
                      textDecoration: checked[g.id] ? 'line-through' : 'none',
                      color: checked[g.id] ? 'var(--ink-muted)' : 'var(--ink)',
                    }}>{g.text}</span>
                    <span className="pill pill-amber" style={{ fontSize: 10 }}>+{g.xp} XP</span>
                    {floats[g.id] && (
                      <span style={{
                        position: 'absolute', right: 16, top: -8,
                        fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700,
                        color: 'var(--sage)', animation: 'float-up 1s ease forwards',
                      }}>+{g.xp} XP</span>
                    )}
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* ── Badges ────────────────────────────────────── */}
          <motion.div {...stagger(5)} style={{ padding: '0 20px', marginTop: 24 }}>
            <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 16 }}>Badges Earned</p>
            <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 8 }}>
              {BADGES.map((b, i) => (
                <div key={i} style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', width: 76, flexShrink: 0, position: 'relative',
                }}
                  onMouseEnter={() => setHoveredBadge(i)} onMouseLeave={() => setHoveredBadge(null)}
                >
                  <div style={{
                    width: 64, height: 64, borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: b.locked ? '#F0EDE5' : b.color + '22',
                    border: `2px solid ${b.locked ? '#E0DDD8' : b.color + '44'}`,
                  }}>
                    <span style={{ fontSize: 28, filter: b.locked ? 'grayscale(1)' : 'none' }}>{b.emoji}</span>
                  </div>
                  <span style={{ fontSize: 10, color: 'var(--ink-muted)', textAlign: 'center', marginTop: 6 }}>{b.label}</span>
                  {hoveredBadge === i && (
                    <div className="card-flat" style={{
                      position: 'absolute', bottom: 80, left: '50%', transform: 'translateX(-50%)',
                      padding: '10px 14px', width: 160, fontSize: 12, zIndex: 50, textAlign: 'center',
                      color: 'var(--ink-soft)',
                    }}>{b.desc}</div>
                  )}
                </div>
              ))}
            </div>
          </motion.div>

          {/* ── Next Check-in ─────────────────────────────── */}
          <motion.div {...stagger(6)} style={{ padding: '0 20px', marginTop: 24 }}>
            <div className="card-flat" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
              <svg width="52" height="52" viewBox="0 0 52 52">
                <circle cx="26" cy="26" r={ringR} fill="none" stroke="var(--cream-dark)" strokeWidth="4" />
                <circle cx="26" cy="26" r={ringR} fill="none" stroke="var(--sage)" strokeWidth="4"
                  strokeDasharray={ringC} strokeDashoffset={ringOff} strokeLinecap="round"
                  style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }} />
                <text x="26" y="30" textAnchor="middle"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fill: 'var(--sage)' }}>{daysLeft}</text>
              </svg>
              <div>
                <p style={{ fontSize: 13, fontWeight: 500 }}>Next check-in</p>
                <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {new Date(Date.now() + daysLeft * 86400000).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
                <span className="pill pill-amber" style={{ marginTop: 6, fontSize: 10 }}>🔥 Keep streak for +50 XP bonus</span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </div>
  );
}
