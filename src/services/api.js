/**
 * NutriNudge API Service — v2
 * Connects to FastAPI backend at localhost:8000
 */
import axios from 'axios';

const BASE = process.env.REACT_APP_API_URL || 'http://localhost:8000';
const api = axios.create({ baseURL: BASE, timeout: 15000 });

// ── localStorage helpers ────────────────────────────────────────────────────
export const PROFILE_KEY = 'nn_profile';

export const getLocalProfile = () => {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); }
  catch { return null; }
};

export const saveLocalProfile = (profile) => {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
};

// ── Profile ─────────────────────────────────────────────────────────────────
export const createProfile = async (data) => {
  try { const r = await api.post('/profile/', data); return r.data; }
  catch (e) { console.error('createProfile:', e); return null; }
};

export const getProfile = async (profileId) => {
  try { const r = await api.get(`/profile/${profileId}`); return r.data; }
  catch (e) { console.error('getProfile:', e); return null; }
};

export const updateProfile = async (profileId, updates) => {
  try { const r = await api.put(`/profile/${profileId}`, updates); return r.data; }
  catch (e) { console.error('updateProfile:', e); return null; }
};

// ── Outlets ─────────────────────────────────────────────────────────────────
export const getNearbyOutlets = async (lat, lon, healthCondition, radius = 500) => {
  try {
    const r = await api.post('/outlets/nearby', {
      lat, lon, radius_meters: radius, health_condition: healthCondition,
    });
    return r.data;
  } catch (e) { console.error('getNearbyOutlets:', e); return null; }
};

export const logVisit = async (visitData) => {
  try { const r = await api.post('/outlets/visit', visitData); return r.data; }
  catch (e) { console.error('logVisit:', e); return null; }
};

// ── Nudge ───────────────────────────────────────────────────────────────────
export const checkNudge = async (profileId, lat, lon) => {
  try {
    const r = await api.post('/nudge/check', {
      profile_id: profileId, user_lat: lat, user_lon: lon,
    });
    return r.data;
  } catch (e) { console.error('checkNudge:', e); return null; }
};

export const acceptNudge = async (nudgeId) => {
  try { const r = await api.post('/nudge/accepted', { nudge_id: nudgeId }); return r.data; }
  catch (e) { console.error('acceptNudge:', e); return null; }
};

export const submitNudgeFeedback = async (nudgeId, wasHelpful, actualRisk = null) => {
  try {
    const r = await api.post('/nudge/feedback', {
      nudge_id: nudgeId, was_helpful: wasHelpful, actual_risk: actualRisk,
    });
    return r.data;
  } catch (e) { console.error('submitNudgeFeedback:', e); return null; }
};

// ── Meals ───────────────────────────────────────────────────────────────────
export const logMeal = async (mealData) => {
  try { const r = await api.post('/meals/log', mealData); return r.data; }
  catch (e) { console.error('logMeal:', e); return null; }
};

export const getTodayMeals = async (profileId) => {
  try { const r = await api.get(`/meals/today/${profileId}`); return r.data; }
  catch (e) { console.error('getTodayMeals:', e); return null; }
};

// ── Intelligence ────────────────────────────────────────────────────────────
export const getPatterns = async (profileId) => {
  try { const r = await api.get(`/intel/patterns/${profileId}`); return r.data; }
  catch (e) { console.error('getPatterns:', e); return null; }
};

export const predictCraving = async (profileId) => {
  try { const r = await api.get(`/intel/predict/${profileId}`); return r.data; }
  catch (e) { console.error('predictCraving:', e); return null; }
};

export const getMealSuggestion = async (profileId, lat, lon) => {
  try {
    const r = await api.post('/intel/meal-suggest', {
      profile_id: profileId, user_lat: lat, user_lon: lon,
    });
    return r.data;
  } catch (e) { console.error('getMealSuggestion:', e); return null; }
};

export const getWeeklyReport = async (profileId) => {
  try {
    const r = await api.post('/intel/report', { profile_id: profileId });
    return r.data;
  } catch (e) { console.error('getWeeklyReport:', e); return null; }
};

// ── Location ────────────────────────────────────────────────────────────────
export const getCurrentLocation = () => new Promise((resolve) => {
  if (!navigator.geolocation) {
    resolve({ lat: 12.9716, lon: 77.5946 }); // Bangalore fallback
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
    () => resolve({ lat: 12.9716, lon: 77.5946 }), // fallback on denied
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

export default api;
