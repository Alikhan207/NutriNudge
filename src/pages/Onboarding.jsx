import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { createProfile, saveLocalProfile } from '../services/api';

const STEPS = 5;

/* ── Fork + Leaf SVG icon ───────────────────────────── */
function ForkLeafIcon() {
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
      <path d="M30 12 C30 12 28 32 30 38 C32 44 36 44 38 40 L38 68 C38 70 36 72 34 72 L26 72 C24 72 22 70 22 68 L22 40 C24 44 28 44 30 38 C32 32 30 12 30 12Z" fill="var(--sage)" opacity="0.9"/>
      <path d="M50 14 C50 14 44 24 44 34 C44 40 48 44 52 44 C52 44 52 68 52 68 C52 70 50 72 48 72 L48 72" stroke="var(--sage)" strokeWidth="3" fill="none" strokeLinecap="round"/>
      <path d="M52 14 C56 20 62 28 58 38 C56 42 52 44 52 44" stroke="var(--sage-dark)" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
      <path d="M56 16 Q66 26 60 40" stroke="var(--sage)" strokeWidth="2" fill="var(--sage-light)" opacity="0.5"/>
      <circle cx="58" cy="18" r="3" fill="var(--sage-light)"/>
    </svg>
  );
}

/* ── Step indicator dots ────────────────────────────── */
function StepDots({ current }) {
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 32 }}>
      {Array.from({ length: STEPS }).map((_, i) => (
        <motion.div
          key={i}
          animate={{
            width: i === current ? 28 : 8,
            background: i <= current ? 'var(--sage)' : 'var(--cream-dark)',
          }}
          style={{ height: 8, borderRadius: 4 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        />
      ))}
    </div>
  );
}

/* ── Slide animation variants ───────────────────────── */
const slideVariants = {
  enter: (dir) => ({ x: dir > 0 ? 300 : -300, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir > 0 ? -300 : 300, opacity: 0 }),
};

/* ── 12-hour format helper ──────────────────────────── */
const format12Hour = (time) => {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${suffix}`;
};

/* ── Compute gap between two HH:MM times ────────────── */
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
  return '';
};

/* ── Meal Timeline Component ────────────────────────── */
function MealTimeline({ mealTimes }) {
  const entries = Object.entries(mealTimes).sort((a, b) => {
    const [ha, ma] = a[1].split(':').map(Number);
    const [hb, mb] = b[1].split(':').map(Number);
    return (ha * 60 + ma) - (hb * 60 + mb);
  });

  const START = 5 * 60;  // 5 AM
  const END = 23 * 60;   // 11 PM
  const RANGE = END - START;

  const emojiMap = { breakfast: '🌅', lunch: '☀️', dinner: '🌙', snack: '🍎' };

  return (
    <div style={{ position: 'relative', marginTop: 24, marginBottom: 16 }}>
      {/* Time labels */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 9, color: 'var(--ink-muted)' }}>5 AM</span>
        <span style={{ fontSize: 9, color: 'var(--ink-muted)' }}>11 PM</span>
      </div>
      {/* Bar */}
      <div style={{ position: 'relative', height: 8, background: 'var(--cream-dark)', borderRadius: 4 }}>
        {/* Gap segments */}
        {entries.map((entry, i) => {
          if (i === 0) return null;
          const [, prevTime] = entries[i - 1];
          const [, curTime] = entry;
          const gap = computeGap(prevTime, curTime);
          const [ph, pm] = prevTime.split(':').map(Number);
          const [ch, cm] = curTime.split(':').map(Number);
          const startPct = ((ph * 60 + pm - START) / RANGE) * 100;
          const endPct = ((ch * 60 + cm - START) / RANGE) * 100;
          return (
            <div key={`gap-${i}`} style={{
              position: 'absolute', top: 0, bottom: 0,
              left: `${Math.max(startPct, 0)}%`,
              width: `${Math.max(endPct - startPct, 0)}%`,
              background: gapColor(gap),
              opacity: 0.3,
              borderRadius: 4,
            }} />
          );
        })}
        {/* Dots */}
        {entries.map(([key, time]) => {
          const [h, m] = time.split(':').map(Number);
          const mins = h * 60 + m;
          const pct = ((mins - START) / RANGE) * 100;
          return (
            <div key={key} style={{ position: 'absolute', top: '50%', left: `${Math.max(Math.min(pct, 98), 2)}%`, transform: 'translate(-50%, -50%)' }}>
              <div style={{
                width: 16, height: 16, borderRadius: '50%',
                background: 'var(--sage)', border: '2.5px solid white',
                boxShadow: '0 2px 8px rgba(76,175,125,0.35)',
              }} />
              <div style={{
                position: 'absolute', top: -30, left: '50%', transform: 'translateX(-50%)',
                fontSize: 9, fontWeight: 600, color: 'var(--sage-dark)', whiteSpace: 'nowrap',
              }}>
                {emojiMap[key] || '🍽️'} {format12Hour(time)}
              </div>
            </div>
          );
        })}
      </div>
      {/* Gap labels */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
        {entries.map((entry, i) => {
          if (i === 0) return null;
          const [prevKey] = entries[i - 1];
          const [curKey, curTime] = entry;
          const gap = computeGap(entries[i - 1][1], curTime);
          return (
            <span key={`gl-${i}`} style={{
              fontSize: 10, fontWeight: 500,
              color: gapColor(gap),
              background: gapColor(gap) + '18',
              padding: '3px 10px', borderRadius: 999,
            }}>
              {prevKey.charAt(0).toUpperCase() + prevKey.slice(1)} → {curKey.charAt(0).toUpperCase() + curKey.slice(1)}: {gapLabel(gap)} {gapMessage(gap) && `· ${gapMessage(gap)}`}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState({
    name: '', age: '', weight_kg: '', height_cm: '',
    health_condition: 'healthy',
    meal_times: { breakfast: '08:00', lunch: '13:00', dinner: '20:00' },
  });

  const next = () => { setDirection(1); setStep((s) => Math.min(s + 1, STEPS - 1)); };
  const update = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const bmi = form.weight_kg && form.height_cm
    ? (parseFloat(form.weight_kg) / ((parseFloat(form.height_cm) / 100) ** 2)).toFixed(1)
    : null;
  const bmiLabel = bmi
    ? bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese'
    : '';
  const bmiColor = bmi
    ? bmi < 18.5 ? 'var(--sky)' : bmi < 25 ? 'var(--sage)' : bmi < 30 ? 'var(--amber)' : 'var(--rose)'
    : 'var(--ink-muted)';

  const finish = async () => {
    setLoading(true);
    try {
      const backendProfile = await createProfile({
        name: form.name,
        age: parseInt(form.age),
        weight_kg: parseFloat(form.weight_kg),
        height_cm: parseFloat(form.height_cm),
        health_condition: form.health_condition,
        meal_times: form.meal_times,
        daily_calorie_target: 1800,
      });
      const localProfile = {
        ...(backendProfile || {}),
        ...form,
        id: backendProfile?.id || Date.now().toString(),
        xp: 50, streak: 0, daily_calorie_target: 1800,
      };
      saveLocalProfile(localProfile);
      navigate('/dashboard');
    } catch (e) {
      console.error('Profile creation failed', e);
      setToast({ type: 'error', message: 'Offline mode — saved locally.' });
      const localProfile = {
        ...form,
        id: Date.now().toString(),
        xp: 50, streak: 0, daily_calorie_target: 1800,
      };
      saveLocalProfile(localProfile);
      setTimeout(() => navigate('/dashboard'), 800);
    } finally {
      setLoading(false);
    }
  };

  const conditions = [
    { key: 'diabetic', emoji: '🍬', label: 'Diabetic' },
    { key: 'hypertension', emoji: '❤️', label: 'Hypertension' },
    { key: 'pcod', emoji: '🌸', label: 'PCOD' },
    { key: 'healthy', emoji: '✅', label: 'Healthy' },
  ];

  const mealKeys = ['breakfast', 'lunch', 'dinner', ...(form.meal_times.snack ? ['snack'] : [])];
  const emojiMap = { breakfast: '🌅', lunch: '☀️', dinner: '🌙', snack: '🍎' };

  // Sorted meals for gap computation
  const sortedMeals = mealKeys.map(k => ({ key: k, time: form.meal_times[k] }))
    .filter(m => m.time)
    .sort((a, b) => {
      const [ha, ma] = a.time.split(':').map(Number);
      const [hb, mb] = b.time.split(':').map(Number);
      return (ha * 60 + ma) - (hb * 60 + mb);
    });

  const renderStep = () => {
    switch (step) {
      /* ── Welcome ──────────────────────────────────── */
      case 0:
        return (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
            <motion.div
              className="card-3d"
              style={{ width: 160, height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}
              animate={{ y: [0, -8, 0] }}
              transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
            >
              <ForkLeafIcon />
            </motion.div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32, lineHeight: 1.2, fontWeight: 700 }}>
              Your food.<br />Your body.<br />Your rules.
            </h1>
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, lineHeight: 1.6, maxWidth: 300 }}>
              NutriNudge learns how you eat and stops bad decisions before they happen.
            </p>
            <button className="btn-primary" onClick={next} style={{ width: '100%', marginTop: 16, padding: '16px 28px', fontSize: 16 }}>
              Get Started
            </button>
          </div>
        );

      /* ── Name + Age ───────────────────────────────── */
      case 1:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 600 }}>Let's get to know you</h2>
            <p style={{ color: 'var(--ink-soft)', fontSize: 14 }}>We'll personalize your nudges based on this.</p>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' }}>Full Name</label>
              <input className="input-field" placeholder="e.g. Arjun Sharma" value={form.name} onChange={(e) => update('name', e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' }}>Age</label>
              <input className="input-field" type="number" placeholder="24" value={form.age} onChange={(e) => update('age', e.target.value)} />
            </div>
            <button className="btn-primary" onClick={next} style={{ width: '100%', marginTop: 12 }}
              disabled={!form.name || !form.age}>
              Continue →
            </button>
          </div>
        );

      /* ── Body metrics ─────────────────────────────── */
      case 2:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 600 }}>Your body profile</h2>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' }}>Weight (kg)</label>
              <input className="input-field" type="number" placeholder="72" value={form.weight_kg} onChange={(e) => update('weight_kg', e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' }}>Height (cm)</label>
              <input className="input-field" type="number" placeholder="175" value={form.height_cm} onChange={(e) => update('height_cm', e.target.value)} />
            </div>
            {bmi && (
              <motion.div
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                style={{
                  background: 'var(--white)', borderRadius: 'var(--radius-md)',
                  padding: '20px 24px', boxShadow: 'var(--shadow-sm)',
                  textAlign: 'center', border: '1px solid var(--border)',
                }}
              >
                <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>Your BMI</p>
                <p style={{ fontFamily: 'var(--font-display)', fontSize: 42, fontWeight: 700, color: bmiColor }}>{bmi}</p>
                <p style={{ fontSize: 14, fontWeight: 600, color: bmiColor }}>{bmiLabel}</p>
              </motion.div>
            )}
            <button className="btn-primary" onClick={next} style={{ width: '100%' }}
              disabled={!form.weight_kg || !form.height_cm}>
              Continue →
            </button>
          </div>
        );

      /* ── Health condition ──────────────────────────── */
      case 3:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 600 }}>Any health considerations?</h2>
            <p style={{ color: 'var(--ink-soft)', fontSize: 14, marginBottom: 4 }}>This helps us calibrate your risk levels.</p>
            {conditions.map((c) => {
              const selected = form.health_condition === c.key;
              return (
                <motion.button
                  key={c.key}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => update('health_condition', c.key)}
                  style={{
                    width: '100%', height: 80, display: 'flex', alignItems: 'center', gap: 16,
                    padding: '0 24px', borderRadius: 'var(--radius-md)', cursor: 'pointer',
                    background: selected ? 'var(--sage-light)' : 'var(--white)',
                    border: selected ? '2px solid var(--sage)' : '1px solid var(--border)',
                    boxShadow: selected ? '0 4px 0 #c4ddd0, 0 6px 16px rgba(76,175,125,0.15)' : 'var(--shadow-3d)',
                    transform: selected ? 'perspective(1000px) rotateX(0deg)' : 'perspective(1000px) rotateX(1deg)',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <span style={{ fontSize: 28 }}>{c.emoji}</span>
                  <span style={{ fontSize: 16, fontWeight: 500, flex: 1, textAlign: 'left' }}>{c.label}</span>
                  {selected && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ fontSize: 20, color: 'var(--sage)' }}>
                      ✓
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
            <button className="btn-primary" onClick={next} style={{ width: '100%', marginTop: 8 }}>
              Continue →
            </button>
          </div>
        );

      /* ── Meal timing ──────────────────────────────── */
      case 4:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 600 }}>When do you usually eat?</h2>
            <p style={{ color: 'var(--ink-soft)', fontSize: 14 }}>We'll time your nudges around these windows.</p>

            {mealKeys.map((meal, idx) => {
              // Find next meal for gap display
              const curIdx = sortedMeals.findIndex(m => m.key === meal);
              const nextMeal = curIdx >= 0 && curIdx < sortedMeals.length - 1 ? sortedMeals[curIdx + 1] : null;
              const gap = nextMeal ? computeGap(form.meal_times[meal], nextMeal.time) : null;

              return (
                <div key={meal}>
                  <div style={{
                    background: 'var(--white)', borderRadius: 'var(--radius-md)',
                    padding: '18px 20px', border: '1px solid var(--border)',
                    boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'center', gap: 14,
                  }}>
                    <span style={{ fontSize: 24 }}>{emojiMap[meal] || '🍽️'}</span>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 14, fontWeight: 600, textTransform: 'capitalize' }}>{meal}</p>
                      <p style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {format12Hour(form.meal_times[meal])}
                      </p>
                    </div>
                    <input
                      type="time"
                      value={form.meal_times[meal] || ''}
                      onChange={(e) => setForm((f) => ({
                        ...f,
                        meal_times: { ...f.meal_times, [meal]: e.target.value },
                      }))}
                      style={{
                        border: '1.5px solid var(--border)', borderRadius: 8, padding: '8px 12px',
                        fontFamily: 'var(--font-body)', fontSize: 15, color: 'var(--ink)',
                        outline: 'none', background: 'var(--cream)',
                      }}
                    />
                    {meal === 'snack' && (
                      <button onClick={() => {
                        const { snack: _, ...rest } = form.meal_times;
                        setForm((f) => ({ ...f, meal_times: rest }));
                      }} style={{ background: 'none', border: 'none', color: 'var(--rose)', cursor: 'pointer', fontSize: 16 }}>✕</button>
                    )}
                  </div>
                  {/* Gap indicator */}
                  {gap && (
                    <div style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      gap: 6, padding: '6px 0',
                    }}>
                      <div style={{ width: 1, height: 12, background: gapColor(gap) }} />
                      <span style={{
                        fontSize: 10, fontWeight: 500, color: gapColor(gap),
                        background: gapColor(gap) + '15', padding: '2px 10px', borderRadius: 999,
                      }}>
                        ⟷ {gapLabel(gap)} to {nextMeal.key.charAt(0).toUpperCase() + nextMeal.key.slice(1)} · {gapMessage(gap)}
                      </span>
                      <div style={{ width: 1, height: 12, background: gapColor(gap) }} />
                    </div>
                  )}
                </div>
              );
            })}

            {!form.meal_times.snack && (
              <button className="btn-ghost" onClick={() => setForm((f) => ({ ...f, meal_times: { ...f.meal_times, snack: '16:00' } }))}
                style={{ width: '100%' }}>
                + Add Snack Time
              </button>
            )}

            {/* 24-hour timeline visualization */}
            <MealTimeline mealTimes={form.meal_times} />

            <button className="btn-primary" onClick={finish} disabled={loading}
              style={{ width: '100%', marginTop: 8, padding: '16px 28px', fontSize: 16, position: 'relative' }}>
              {loading ? (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} style={{ display: 'inline-block' }}>⏳</motion.span>
                  Setting up...
                </span>
              ) : 'Start My Journey →'}
            </button>
            <div style={{ textAlign: 'center', marginTop: 4 }}>
              <span className="xp-pill">🎯 +50 XP for completing setup</span>
            </div>
          </div>
        );

      default: return null;
    }
  };

  return (
    <div style={{
      minHeight: '100vh', background: 'var(--white)',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: '48px 24px 32px',
    }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <StepDots current={step} />
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            {renderStep()}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Toast notification */}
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
