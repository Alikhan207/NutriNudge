import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getLocalProfile, saveLocalProfile, logMeal, getMealSuggestion,
  getCurrentLocation, getTodayMeals,
} from '../services/api';

const QUICK_FOODS = [
  { name: 'Roti', emoji: '🫓', cal: 120, protein: 4, carbs: 24, fat: 2 },
  { name: 'Dal', emoji: '🫘', cal: 180, protein: 9, carbs: 30, fat: 3 },
  { name: 'Rice', emoji: '🍚', cal: 206, protein: 4, carbs: 45, fat: 1 },
  { name: 'Samosa', emoji: '🥟', cal: 262, protein: 4, carbs: 28, fat: 14 },
  { name: 'Chai', emoji: '☕', cal: 80, protein: 2, carbs: 14, fat: 2 },
  { name: 'Idli', emoji: '🫔', cal: 58, protein: 2, carbs: 12, fat: 0 },
  { name: 'Dosa', emoji: '🥞', cal: 168, protein: 4, carbs: 30, fat: 4 },
  { name: 'Paneer', emoji: '🧀', cal: 265, protein: 18, carbs: 3, fat: 20 },
  { name: 'Poha', emoji: '🥣', cal: 158, protein: 3, carbs: 28, fat: 4 },
  { name: 'Upma', emoji: '🍲', cal: 177, protein: 4, carbs: 30, fat: 5 },
  { name: 'Chole', emoji: '🍲', cal: 269, protein: 13, carbs: 42, fat: 5 },
  { name: 'Rajma', emoji: '🫘', cal: 144, protein: 9, carbs: 25, fat: 1 },
  { name: 'Sabzi', emoji: '🥬', cal: 80, protein: 3, carbs: 10, fat: 3 },
  { name: 'Lassi', emoji: '🥛', cal: 150, protein: 5, carbs: 22, fat: 4 },
  { name: 'Buttermilk', emoji: '🥛', cal: 40, protein: 2, carbs: 5, fat: 1 },
  { name: 'Sprouts', emoji: '🌱', cal: 62, protein: 5, carbs: 8, fat: 1 },
];

const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export default function MealLog() {
  const navigate = useNavigate();
  const [mealType, setMealType] = useState('Lunch');
  const [items, setItems] = useState([]);
  const [input, setInput] = useState('');
  const [showCelebration, setShowCelebration] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [todayLog, setTodayLog] = useState(null);
  const [todayDismissed, setTodayDismissed] = useState(false);

  const profile = getLocalProfile();
  const calT = profile?.daily_calorie_target || 1800;

  const totals = items.reduce((a, b) => ({
    cal: a.cal + b.cal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + (b.fat || 0),
  }), { cal: 0, protein: 0, carbs: 0, fat: 0 });

  const addFood = (food) => setItems(prev => [...prev, { ...food, id: Date.now() + Math.random() }]);
  const removeFood = (id) => setItems(prev => prev.filter(f => f.id !== id));

  const addCustom = () => {
    if (!input.trim()) return;
    const match = QUICK_FOODS.find(f => f.name.toLowerCase() === input.trim().toLowerCase());
    addFood(match || { name: input.trim(), emoji: '🍽️', cal: 200, protein: 6, carbs: 30, fat: 5 });
    setInput('');
  };

  const handleSave = async () => {
    if (items.length === 0 || saving) return;
    setSaving(true);

    const mealData = {
      profile_id: profile?.id,
      meal_type: mealType.toLowerCase(),
      food_items: items.map(i => ({
        name: i.name, calories: i.cal, protein: i.protein, carbs: i.carbs, fat: i.fat || 0,
      })),
      items: items.map(i => ({
        name: i.name, calories: i.cal, protein_g: i.protein, carbs_g: i.carbs,
      })),
      total_calories: totals.cal,
      total_protein: totals.protein,
      total_carbs: totals.carbs,
      notes: '',
    };
    await logMeal(mealData);

    // Update XP locally
    if (profile) { profile.xp = (profile.xp || 0) + 25; saveLocalProfile(profile); }

    setShowCelebration(true);
    setTimeout(() => {
      setShowCelebration(false);
      setSaved(true);
      setSaving(false);
    }, 1800);

    // Fetch AI suggestion
    setAiLoading(true);
    try {
      const loc = await getCurrentLocation();
      const suggestion = await getMealSuggestion(profile?.id, loc.lat, loc.lon);
      if (suggestion) setAiSuggestion(suggestion);
    } catch {}
    setAiLoading(false);
  };

  // Auto-detect meal type based on time
  useEffect(() => {
    const h = new Date().getHours();
    if (h < 11) setMealType('Breakfast');
    else if (h < 15) setMealType('Lunch');
    else if (h < 18) setMealType('Snack');
    else setMealType('Dinner');
  }, []);

  // Fetch today's meals
  useEffect(() => {
    (async () => {
      if (!profile?.id) return;
      const data = await getTodayMeals(profile.id);
      if (data) setTodayLog(data);
    })();
  }, []);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  // Nutrition score (simple 1-10)
  const nutritionScore = items.length > 0
    ? Math.min(10, Math.round((totals.protein / 15) * 3 + (totals.cal > 0 && totals.cal < 800 ? 3 : 1) + (totals.carbs < 80 ? 3 : 1) + 1))
    : 0;
  const scoreColor = nutritionScore >= 8 ? 'var(--sage)' : nutritionScore >= 5 ? 'var(--amber)' : 'var(--rose)';

  return (
    <div style={{ background: 'var(--white)', maxWidth: 420, margin: '0 auto', minHeight: '100vh', padding: '52px 20px 100px' }}>
      <span onClick={() => navigate('/dashboard')} style={{ fontSize: 14, color: 'var(--sage)', cursor: 'pointer' }}>← Dashboard</span>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, marginTop: 8 }}>Log Your Meal</h1>
      <p style={{ fontSize: 13, color: 'var(--ink-muted)', marginTop: 4 }}>{today}</p>

      {/* Today's summary */}
      {todayLog && !todayDismissed && (todayLog.meals?.length > 0 || todayLog.total_calories > 0) && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          style={{
            marginTop: 12, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
            padding: '10px 14px', background: 'var(--sage-light)', borderRadius: 'var(--radius-sm)',
          }}>
          <span style={{ fontSize: 12, color: 'var(--sage-dark)', fontWeight: 500 }}>Today:</span>
          {todayLog.meals?.map((m, i) => (
            <span key={i} className="pill pill-sage" style={{ fontSize: 10 }}>
              {m.meal_type} ({m.total_calories || '–'} cal)
            </span>
          ))}
          {todayLog.total_calories > 0 && (
            <span style={{ fontSize: 11, color: 'var(--sage-dark)', fontFamily: 'var(--font-mono)' }}>
              · {todayLog.total_calories} cal total
            </span>
          )}
          <button onClick={() => setTodayDismissed(true)} style={{
            background: 'none', border: 'none', color: 'var(--sage-dark)', cursor: 'pointer', fontSize: 14, marginLeft: 'auto',
          }}>×</button>
        </motion.div>
      )}

      {/* Meal type selector */}
      <div style={{ display: 'flex', gap: 8, marginTop: 24, overflowX: 'auto', paddingBottom: 4 }}>
        {MEAL_TYPES.map(t => (
          <button key={t} onClick={() => setMealType(t)} style={{
            padding: '9px 20px', borderRadius: 999, fontSize: 14, fontWeight: 500,
            border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
            background: mealType === t ? 'var(--sage)' : 'var(--cream-dark)',
            color: mealType === t ? 'white' : 'var(--ink-soft)', transition: 'all 0.2s',
          }}>{t}</button>
        ))}
      </div>

      {/* Food input card */}
      <div className="card" style={{ padding: 22, marginTop: 16 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input-field" placeholder="Type a food item..." value={input}
            onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addCustom()} style={{ flex: 1 }} />
          <button onClick={addCustom} style={{
            width: 44, height: 44, borderRadius: '50%', background: 'var(--sage)', color: 'white',
            border: 'none', fontSize: 20, cursor: 'pointer', flexShrink: 0, boxShadow: '0 3px 0 var(--sage-dark)',
          }}>+</button>
        </div>
        <p style={{ fontSize: 12, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 18 }}>Quick Add</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {QUICK_FOODS.map(f => (
            <motion.button key={f.name} whileTap={{ scale: 0.9 }} whileHover={{ scale: 1.05 }} onClick={() => addFood(f)}
              style={{
                background: 'var(--cream-dark)', borderRadius: 999, padding: '7px 14px',
                fontSize: 13, border: 'none', cursor: 'pointer', color: 'var(--ink-soft)',
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
              <span style={{ fontSize: 14 }}>{f.emoji}</span> {f.name}
            </motion.button>
          ))}
        </div>

        {/* Items list */}
        <div style={{ marginTop: 16 }}>
          <AnimatePresence>
            {items.map(item => (
              <motion.div key={item.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
                style={{ display: 'flex', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--cream-dark)' }}>
                <span style={{ fontSize: 16, marginRight: 8 }}>{item.emoji || '🍽️'}</span>
                <span style={{ fontSize: 14, fontWeight: 500, flex: 1 }}>{item.name}</span>
                {/* Mini macro bars */}
                <div style={{ display: 'flex', gap: 3, marginRight: 10, alignItems: 'flex-end' }}>
                  <div title={`${item.cal} cal`} style={{ width: 3, height: Math.min(item.cal / 15, 20), background: 'var(--sage)', borderRadius: 2 }} />
                  <div title={`${item.protein}g protein`} style={{ width: 3, height: Math.min(item.protein * 2, 20), background: 'var(--sky)', borderRadius: 2 }} />
                  <div title={`${item.carbs}g carbs`} style={{ width: 3, height: Math.min(item.carbs / 3, 20), background: 'var(--amber)', borderRadius: 2 }} />
                </div>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)', marginRight: 8 }}>{item.cal} cal</span>
                <span onClick={() => removeFood(item.id)} style={{ fontSize: 16, color: 'var(--rose)', cursor: 'pointer' }}>✕</span>
              </motion.div>
            ))}
          </AnimatePresence>
          {items.length === 0 && <p style={{ fontSize: 14, color: 'var(--ink-muted)', textAlign: 'center', padding: 20 }}>Tap a food above to add it</p>}
        </div>
        {items.length > 0 && (
          <p style={{ borderTop: '1px solid var(--cream-dark)', paddingTop: 12, marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--sage-dark)', textAlign: 'center' }}>
            {totals.cal} cal · {totals.protein}g protein · {totals.carbs}g carbs
          </p>
        )}
      </div>

      {/* Live nutrition stats + score */}
      {items.length > 0 && (
        <div className="card-flat" style={{ padding: 20, marginTop: 16 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            {/* Nutrition score donut */}
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <svg width="60" height="60" viewBox="0 0 60 60">
                <circle cx="30" cy="30" r="24" fill="none" stroke="var(--cream-dark)" strokeWidth="6" />
                <circle cx="30" cy="30" r="24" fill="none" stroke={scoreColor} strokeWidth="6"
                  strokeDasharray={2 * Math.PI * 24} strokeDashoffset={2 * Math.PI * 24 * (1 - nutritionScore / 10)}
                  strokeLinecap="round" style={{ transform: 'rotate(-90deg)', transformOrigin: 'center', transition: 'stroke-dashoffset 0.5s ease' }} />
                <text x="30" y="34" textAnchor="middle" style={{ fontFamily: 'var(--font-display)', fontSize: 18, fill: scoreColor, fontWeight: 700 }}>{nutritionScore}</text>
              </svg>
              <p style={{ fontSize: 9, color: 'var(--ink-muted)', textAlign: 'center', marginTop: 2 }}>Score</p>
            </div>
            {/* Macro bars */}
            <div style={{ flex: 1 }}>
              {[
                { label: 'Calories', val: totals.cal, max: calT, unit: 'cal', color: 'var(--sage)' },
                { label: 'Protein', val: totals.protein, max: 60, unit: 'g', color: '#0EA5E9' },
                { label: 'Carbs', val: totals.carbs, max: 250, unit: 'g', color: 'var(--amber)' },
              ].map(b => (
                <div key={b.label} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <span style={{ fontSize: 11, fontWeight: 500 }}>{b.label}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-muted)' }}>{b.val}{b.unit}/{b.max}{b.unit}</span>
                  </div>
                  <div style={{ height: 6, background: 'var(--cream-dark)', borderRadius: 999, overflow: 'hidden' }}>
                    <div style={{ height: '100%', background: b.color, borderRadius: 999, width: `${Math.min((b.val / b.max) * 100, 100)}%`, transition: 'width 0.5s ease' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Save button */}
      {!saved && (
        <button className="btn-primary" onClick={handleSave} disabled={saving || items.length === 0}
          style={{ marginTop: 24, width: '100%' }}>
          {saving ? '⏳ Saving...' : 'Save Meal · +25 XP ✦'}
        </button>
      )}

      {/* Celebration overlay */}
      <AnimatePresence>
        {showCelebration && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(255,255,255,0.96)', zIndex: 200, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <motion.div initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300 }}>
              <p style={{ fontFamily: 'var(--font-display)', fontSize: 72, fontWeight: 700, color: 'var(--sage)', textAlign: 'center' }}>+25 XP</p>
              <p style={{ fontSize: 32, textAlign: 'center', color: 'var(--amber)', marginTop: 8 }}>✦</p>
              <p style={{ fontSize: 16, color: 'var(--ink-muted)', marginTop: 16, textAlign: 'center' }}>Great choice! Keep the streak alive 🔥</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Suggestion Card */}
      <AnimatePresence>
        {saved && (
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            className="card-flat" style={{ borderLeft: '4px solid var(--sage)', padding: 20, marginTop: 20 }}>
            <p style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', color: 'var(--sage)', letterSpacing: '0.04em', marginBottom: 12 }}>🧠 AI Meal Analysis</p>
            {aiLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="skeleton" style={{ height: 16, width: '90%' }} />
                <div className="skeleton" style={{ height: 16, width: '70%' }} />
                <div className="skeleton" style={{ height: 16, width: '50%' }} />
              </div>
            ) : aiSuggestion ? (
              <div>
                {/* Daily score */}
                {aiSuggestion.daily_score != null && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <span style={{
                      fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 700,
                      color: aiSuggestion.daily_score >= 8 ? 'var(--sage)' : aiSuggestion.daily_score >= 5 ? 'var(--amber)' : 'var(--rose)',
                    }}>{aiSuggestion.daily_score}</span>
                    <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>/10 daily score</span>
                  </div>
                )}
                {/* Nutritional gaps */}
                {aiSuggestion.nutritional_gaps?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    {aiSuggestion.nutritional_gaps.map((g, i) => (
                      <span key={i} className="pill pill-rose" style={{ fontSize: 10 }}>⚠️ {g}</span>
                    ))}
                  </div>
                )}
                {/* Next meal suggestion */}
                {aiSuggestion.next_meal_suggestion && (
                  <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 15, lineHeight: 1.7, marginBottom: 10 }}>
                    {aiSuggestion.next_meal_suggestion}
                  </p>
                )}
                {/* Avoid today */}
                {aiSuggestion.avoid_today && (
                  <div style={{ background: 'var(--rose-light)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', marginBottom: 10 }}>
                    <p style={{ fontSize: 12, color: 'var(--rose)', fontWeight: 600 }}>🚫 Avoid today: {aiSuggestion.avoid_today}</p>
                  </div>
                )}
                {/* Calories bar */}
                {aiSuggestion.calories_consumed != null && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-muted)', marginBottom: 4 }}>
                      <span>{aiSuggestion.calories_consumed} consumed</span>
                      <span>{aiSuggestion.calories_remaining || 0} remaining</span>
                    </div>
                    <div style={{ height: 6, background: 'var(--cream-dark)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', background: 'var(--sage)', borderRadius: 999,
                        width: `${Math.min((aiSuggestion.calories_consumed / (aiSuggestion.calories_consumed + (aiSuggestion.calories_remaining || 0))) * 100, 100)}%`,
                      }} />
                    </div>
                  </div>
                )}
                {/* Fallback text */}
                {!aiSuggestion.next_meal_suggestion && (aiSuggestion.suggestion || aiSuggestion.message) && (
                  <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 15, lineHeight: 1.7 }}>
                    {aiSuggestion.suggestion || aiSuggestion.message}
                  </p>
                )}
              </div>
            ) : (
              <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 15, lineHeight: 1.7 }}>
                Meal logged successfully! Your nutrition data is being analyzed for personalized insights.
              </p>
            )}
            <span className="pill pill-amber" style={{ marginTop: 14, display: 'inline-flex' }}>+10 XP bonus for reading your analysis</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
