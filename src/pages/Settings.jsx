import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { getLocalProfile, saveLocalProfile, updateProfile } from '../services/api';

/* ── 12-hour format helper ──────────────────────────── */
const format12Hour = (time) => {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${suffix}`;
};

/* ── Compute gap ────────────────────────────────────── */
const computeGap = (t1, t2) => {
  if (!t1 || !t2) return null;
  const [h1, m1] = t1.split(':').map(Number);
  const [h2, m2] = t2.split(':').map(Number);
  let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (diff < 0) diff += 24 * 60;
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  return { hours, mins, total: diff };
};

const gapLabel = (gap) => {
  if (!gap) return '';
  return `${gap.hours}h ${gap.mins > 0 ? gap.mins + 'm' : ''}`.trim();
};

const gapColor = (gap) => {
  if (!gap) return 'var(--cream-dark)';
  const h = gap.total / 60;
  if (h >= 3 && h <= 5) return 'var(--sage)';
  if (h < 3) return 'var(--amber)';
  if (h > 7) return 'var(--rose)';
  return 'var(--cream-dark)';
};

const gapMessage = (gap) => {
  if (!gap) return '';
  const h = gap.total / 60;
  if (h >= 3 && h <= 5) return 'Good spacing';
  if (h < 3) return 'Short gap';
  if (h > 7) return 'Long gap';
  return 'OK';
};

const mealSlots = [
  { key: 'breakfast', emoji: '🌅', label: 'Breakfast', default: '08:00' },
  { key: 'lunch', emoji: '☀️', label: 'Lunch', default: '13:00' },
  { key: 'dinner', emoji: '🌙', label: 'Dinner', default: '20:00' },
];

const conditions = [
  { key: 'diabetic', emoji: '🍬', label: 'Diabetic' },
  { key: 'hypertension', emoji: '❤️', label: 'Hypertension' },
  { key: 'pcod', emoji: '🌸', label: 'PCOD' },
  { key: 'healthy', emoji: '✅', label: 'Healthy' },
];

export default function Settings() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [mealTimes, setMealTimes] = useState({});
  const [hasSnack, setHasSnack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [notifications, setNotifications] = useState(true);

  useEffect(() => {
    const p = getLocalProfile();
    if (!p) { navigate('/'); return; }
    setProfile({ ...p });
    const mt = p.meal_times || { breakfast: '08:00', lunch: '13:00', dinner: '20:00' };
    setMealTimes(mt);
    setHasSnack(!!mt.snack);
    setNotifications(localStorage.getItem('nn_notifications') !== 'false');
  }, [navigate]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 2500);
  };

  const handleProfileSave = async () => {
    setSaving(true);
    try {
      const updates = {
        name: profile.name,
        weight_kg: parseFloat(profile.weight_kg),
        height_cm: parseFloat(profile.height_cm),
        daily_calorie_target: parseInt(profile.daily_calorie_target),
        health_condition: profile.health_condition,
      };
      await updateProfile(profile.id, updates);
      saveLocalProfile(profile);
      showToast('✓ Profile updated');
    } catch {
      saveLocalProfile(profile);
      showToast('Saved locally', 'error');
    }
    setSaving(false);
  };

  const handleMealTimesSave = async () => {
    setSaving(true);
    const updatedProfile = { ...profile, meal_times: mealTimes };
    try {
      await updateProfile(profile.id, { meal_times: mealTimes });
      setProfile(updatedProfile);
      saveLocalProfile(updatedProfile);
      showToast('✓ Meal times updated — nudges will adjust');
    } catch {
      setProfile(updatedProfile);
      saveLocalProfile(updatedProfile);
      showToast('Saved locally', 'error');
    }
    setSaving(false);
  };

  const handleConditionChange = async (condition) => {
    const updated = { ...profile, health_condition: condition };
    setProfile(updated);
    try {
      await updateProfile(profile.id, { health_condition: condition });
      saveLocalProfile(updated);
      showToast('✓ Health condition updated');
    } catch {
      saveLocalProfile(updated);
    }
  };

  const addSnack = () => {
    setMealTimes(mt => ({ ...mt, snack: '16:00' }));
    setHasSnack(true);
  };

  const removeSnack = () => {
    const { snack: _, ...rest } = mealTimes;
    setMealTimes(rest);
    setHasSnack(false);
  };

  if (!profile) return null;

  // Sorted meals for gap computation
  const allMealKeys = [...mealSlots.map(s => s.key), ...(hasSnack ? ['snack'] : [])];
  const sortedMeals = allMealKeys
    .map(k => ({ key: k, time: mealTimes[k] }))
    .filter(m => m.time)
    .sort((a, b) => {
      const [ha, ma] = a.time.split(':').map(Number);
      const [hb, mb] = b.time.split(':').map(Number);
      return (ha * 60 + ma) - (hb * 60 + mb);
    });

  // Timeline constants
  const START = 5 * 60, END = 23 * 60, RANGE = END - START;

  return (
    <div style={{ background: 'var(--cream)', minHeight: '100vh', maxWidth: 420, margin: '0 auto', padding: '48px 20px 40px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
        <button onClick={() => navigate('/dashboard')} style={{
          background: 'var(--white)', border: '1px solid var(--border)', borderRadius: '50%',
          width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', fontSize: 16,
        }}>←</button>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 600 }}>Settings</h1>
      </div>

      {/* ── Section 1: Profile ──────────────────────────── */}
      <div className="card-flat" style={{ padding: 24, marginBottom: 16 }}>
        <p style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--sage-dark)', marginBottom: 16, fontWeight: 600 }}>Profile</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', marginBottom: 4, display: 'block' }}>Name</label>
            <input className="input-field" value={profile.name || ''} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} />
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', marginBottom: 4, display: 'block' }}>Weight (kg)</label>
              <input className="input-field" type="number" value={profile.weight_kg || ''} onChange={e => setProfile(p => ({ ...p, weight_kg: e.target.value }))} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', marginBottom: 4, display: 'block' }}>Height (cm)</label>
              <input className="input-field" type="number" value={profile.height_cm || ''} onChange={e => setProfile(p => ({ ...p, height_cm: e.target.value }))} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', marginBottom: 4, display: 'block' }}>Daily Calorie Target</label>
            <input className="input-field" type="number" value={profile.daily_calorie_target || 1800} onChange={e => setProfile(p => ({ ...p, daily_calorie_target: e.target.value }))} />
          </div>
        </div>
        <button className="btn-primary" onClick={handleProfileSave} disabled={saving} style={{ width: '100%', marginTop: 16, fontSize: 14 }}>
          {saving ? '⏳ Saving...' : 'Save Profile'}
        </button>
      </div>

      {/* ── Section 2: Meal Timings ────────────────────── */}
      <div className="card-flat" style={{ padding: 24, marginBottom: 16 }}>
        <p style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--sage-dark)', marginBottom: 16, fontWeight: 600 }}>Meal Timings</p>

        {/* Visual 24-hour timeline */}
        <div style={{ position: 'relative', marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 9, color: 'var(--ink-muted)' }}>5 AM</span>
            <span style={{ fontSize: 9, color: 'var(--ink-muted)' }}>11 PM</span>
          </div>
          <div style={{ position: 'relative', height: 8, background: 'var(--cream-dark)', borderRadius: 4 }}>
            {/* Gap segments */}
            {sortedMeals.map((entry, i) => {
              if (i === 0) return null;
              const prevTime = sortedMeals[i - 1].time;
              const curTime = entry.time;
              const gap = computeGap(prevTime, curTime);
              const [ph, pm] = prevTime.split(':').map(Number);
              const [ch, cm] = curTime.split(':').map(Number);
              const startPct = ((ph * 60 + pm - START) / RANGE) * 100;
              const endPct = ((ch * 60 + cm - START) / RANGE) * 100;
              return (
                <div key={`gap-${i}`} style={{
                  position: 'absolute', top: 0, bottom: 0,
                  left: `${Math.max(startPct, 0)}%`, width: `${Math.max(endPct - startPct, 0)}%`,
                  background: gapColor(gap), opacity: 0.3, borderRadius: 4,
                }} />
              );
            })}
            {/* Dots */}
            {sortedMeals.map(({ key, time }) => {
              const [h, m] = time.split(':').map(Number);
              const pct = ((h * 60 + m - START) / RANGE) * 100;
              const slot = mealSlots.find(s => s.key === key);
              const emoji = slot?.emoji || (key === 'snack' ? '🍎' : '🍽️');
              return (
                <div key={key} style={{ position: 'absolute', top: '50%', left: `${Math.max(Math.min(pct, 98), 2)}%`, transform: 'translate(-50%, -50%)' }}>
                  <div style={{
                    width: 16, height: 16, borderRadius: '50%',
                    background: 'var(--sage)', border: '2.5px solid white',
                    boxShadow: '0 2px 8px rgba(76,175,125,0.35)',
                  }} />
                  <div style={{
                    position: 'absolute', top: -28, left: '50%', transform: 'translateX(-50%)',
                    fontSize: 9, fontWeight: 600, color: 'var(--sage-dark)', whiteSpace: 'nowrap',
                  }}>{emoji} {format12Hour(time)}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Meal time rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sortedMeals.map(({ key, time }, idx) => {
            const slot = mealSlots.find(s => s.key === key);
            const emoji = slot?.emoji || (key === 'snack' ? '🍎' : '🍽️');
            const label = slot?.label || (key === 'snack' ? 'Snack' : key);

            // Gap to next meal
            const nextMeal = idx < sortedMeals.length - 1 ? sortedMeals[idx + 1] : null;
            const gap = nextMeal ? computeGap(time, nextMeal.time) : null;

            return (
              <div key={key}>
                <div style={{
                  background: 'var(--white)', borderRadius: 'var(--radius-sm)',
                  padding: '14px 16px', border: '1px solid var(--border)',
                  display: 'flex', alignItems: 'center', gap: 12,
                }}>
                  <span style={{ fontSize: 22 }}>{emoji}</span>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 14, fontWeight: 600 }}>{label}</p>
                    <p style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{format12Hour(time)}</p>
                  </div>
                  <input
                    type="time" value={time}
                    onChange={(e) => setMealTimes(mt => ({ ...mt, [key]: e.target.value }))}
                    style={{
                      border: '1.5px solid var(--border)', borderRadius: 8, padding: '6px 10px',
                      fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--ink)',
                      outline: 'none', background: 'var(--cream)',
                    }}
                  />
                  {key === 'snack' && (
                    <button onClick={removeSnack} style={{
                      background: 'none', border: 'none', color: 'var(--rose)', cursor: 'pointer', fontSize: 16,
                    }}>✕</button>
                  )}
                </div>
                {/* Gap indicator */}
                {gap && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '4px 0' }}>
                    <span style={{
                      fontSize: 10, fontWeight: 500, color: gapColor(gap),
                      background: gapColor(gap) + '15', padding: '2px 10px', borderRadius: 999,
                    }}>
                      ⟷ {gapLabel(gap)} to {(mealSlots.find(s => s.key === nextMeal.key)?.label || nextMeal.key)} · {gapMessage(gap)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!hasSnack && (
          <button className="btn-ghost" onClick={addSnack} style={{ width: '100%', marginTop: 12 }}>
            + Add Snack Time
          </button>
        )}

        <button className="btn-primary" onClick={handleMealTimesSave} disabled={saving} style={{ width: '100%', marginTop: 16, fontSize: 14 }}>
          {saving ? '⏳ Saving...' : 'Save Meal Times'}
        </button>
      </div>

      {/* ── Section 3: Health Condition ─────────────────── */}
      <div className="card-flat" style={{ padding: 24, marginBottom: 16 }}>
        <p style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--sage-dark)', marginBottom: 16, fontWeight: 600 }}>Health Condition</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {conditions.map(c => {
            const selected = profile.health_condition === c.key;
            return (
              <motion.button key={c.key} whileTap={{ scale: 0.95 }}
                onClick={() => handleConditionChange(c.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 16px', borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer', border: selected ? '2px solid var(--sage)' : '1px solid var(--border)',
                  background: selected ? 'var(--sage-light)' : 'var(--white)',
                  transition: 'all 0.2s',
                }}>
                <span style={{ fontSize: 18 }}>{c.emoji}</span>
                <span style={{ fontSize: 13, fontWeight: 500, color: selected ? 'var(--sage-dark)' : 'var(--ink-soft)' }}>{c.label}</span>
                {selected && <span style={{ fontSize: 14, color: 'var(--sage)' }}>✓</span>}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* ── Section 4: Notifications ───────────────────── */}
      <div className="card-flat" style={{ padding: 24, marginBottom: 16 }}>
        <p style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--sage-dark)', marginBottom: 16, fontWeight: 600 }}>Notifications</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ fontSize: 14, fontWeight: 500 }}>Nudge Alerts</p>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Get notified when near risky outlets</p>
          </div>
          <button onClick={() => {
            const next = !notifications;
            setNotifications(next);
            localStorage.setItem('nn_notifications', next.toString());
          }} style={{
            width: 52, height: 28, borderRadius: 14, border: 'none', cursor: 'pointer',
            background: notifications ? 'var(--sage)' : 'var(--cream-dark)',
            position: 'relative', transition: 'background 0.3s',
          }}>
            <motion.div animate={{ x: notifications ? 24 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              style={{
                width: 24, height: 24, borderRadius: '50%', background: 'white',
                position: 'absolute', top: 2,
                boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
              }} />
          </button>
        </div>
      </div>

      {/* ── App Info ───────────────────────────────────── */}
      <div style={{ textAlign: 'center', marginTop: 24, marginBottom: 20 }}>
        <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>NutriNudge v2.0</p>
        <p style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 4 }}>Geo-behavioral food intelligence for India</p>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}
            className={`toast toast-${toast.type}`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
