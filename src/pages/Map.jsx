import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getLocalProfile, getNearbyOutlets, getCurrentLocation, logVisit } from '../services/api';

/* Fix default Leaflet marker icons */
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const riskColor = { high: '#F43F5E', medium: '#F59E0B', low: '#4CAF7D' };
const riskLabel = { high: 'High Risk', medium: 'Medium', low: 'Safe' };
const riskPill = { high: 'pill-rose', medium: 'pill-amber', low: 'pill-sage' };

function makeIcon(risk) {
  const c = riskColor[risk] || '#999';
  return L.divIcon({
    className: '',
    html: `<div style="width:22px;height:22px;border-radius:50%;background:${c};border:3px solid white;box-shadow:0 2px 10px ${c}55;"></div>`,
    iconSize: [22, 22], iconAnchor: [11, 11],
  });
}

const userIcon = L.divIcon({
  className: '',
  html: `<div class="location-dot" style="width:18px;height:18px;"></div>`,
  iconSize: [18, 18], iconAnchor: [9, 9],
});

function FlyTo({ center }) {
  const map = useMap();
  useEffect(() => { if (center) map.flyTo(center, 16, { duration: 1.2 }); }, [center, map]);
  return null;
}

export default function MapScreen() {
  const navigate = useNavigate();
  const [pos, setPos] = useState(null);
  const [outlets, setOutlets] = useState([]);
  const [sel, setSel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOutlets = async () => {
    const loc = await getCurrentLocation();
    setPos([loc.lat, loc.lon]);
    const profile = getLocalProfile();
    const data = await getNearbyOutlets(loc.lat, loc.lon, profile?.health_condition || 'healthy', 500);
    if (data?.outlets) setOutlets(data.outlets);
    else if (Array.isArray(data)) setOutlets(data);
  };

  useEffect(() => {
    (async () => {
      await fetchOutlets();
      setLoading(false);
    })();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchOutlets();
    setRefreshing(false);
  };

  const handleLogVisit = async (outlet) => {
    const profile = getLocalProfile();
    if (!profile?.id) return;
    await logVisit({ profile_id: profile.id, outlet_name: outlet.name, risk_level: outlet.risk_level || outlet.risk });
    setSel(null);
  };

  return (
    <div style={{ background: 'var(--white)', maxWidth: 420, margin: '0 auto', position: 'relative', height: '100vh', overflow: 'hidden' }}>
      {/* Floating Header */}
      <div className="card-glass" style={{
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50,
        padding: '48px 20px 16px',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span onClick={() => navigate('/dashboard')} style={{ fontSize: 13, color: 'var(--sage)', cursor: 'pointer', fontWeight: 500 }}>← Back</span>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, marginTop: 4 }}>Live Risk Map</h1>
          </div>
          <button onClick={handleRefresh} disabled={refreshing} style={{
            background: 'var(--sage)', color: 'white', border: 'none', borderRadius: 999,
            padding: '8px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(76,175,125,0.3)',
            opacity: refreshing ? 0.6 : 1,
          }}>{refreshing ? '↻ ...' : '↻ Refresh'}</button>
        </div>
        {/* Legend pills */}
        <div style={{ display: 'flex', gap: 10, marginTop: 10, alignItems: 'center' }}>
          {[['high', 'High Risk'], ['medium', 'Medium'], ['low', 'Safe']].map(([r, l]) => (
            <div key={r} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: riskColor[r] }} />
              <span style={{ fontSize: 11, color: 'var(--ink-soft)' }}>{l}</span>
            </div>
          ))}
          <span style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto' }}>{outlets.length} outlets</span>
        </div>
      </div>

      {/* Full Screen Map */}
      <div style={{ height: 'calc(100vh - 72px)', width: '100%' }}>
        {loading || !pos ? (
          <div className="skeleton" style={{
            width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{ textAlign: 'center' }}>
              <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1.5 }}>
                <span style={{ fontSize: 40 }}>📍</span>
              </motion.div>
              <p style={{ color: 'var(--ink-muted)', fontSize: 14, marginTop: 12 }}>Locating you...</p>
            </div>
          </div>
        ) : (
          <MapContainer center={pos} zoom={16} style={{ height: '100%', width: '100%' }} zoomControl={false}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
            <FlyTo center={pos} />
            <Marker position={pos} icon={userIcon}>
              <Popup>You are here</Popup>
            </Marker>
            <Circle center={pos} radius={300} pathOptions={{
              color: 'var(--sage)', fillColor: 'var(--sage)', fillOpacity: 0.06, weight: 1.5, dashArray: '6 4',
            }} />
            <Circle center={pos} radius={500} pathOptions={{
              color: 'var(--cream-dark)', fillColor: 'transparent', fillOpacity: 0, weight: 1, dashArray: '4 6',
            }} />
            {outlets.map((o, i) => {
              const lat = o.lat || o.latitude;
              const lon = o.lon || o.longitude;
              if (!lat || !lon) return null;
              const risk = o.risk_level || o.risk || 'medium';
              return (
                <Marker key={i} position={[lat, lon]} icon={makeIcon(risk)}
                  eventHandlers={{ click: () => setSel({ ...o, risk }) }}>
                  <Popup>
                    <div style={{ minWidth: 160 }}>
                      <p style={{ fontWeight: 600, marginBottom: 4 }}>{o.name}</p>
                      <p style={{ fontSize: 12, color: '#666' }}>{o.type || o.cuisine || 'Food outlet'}</p>
                      {o.inferred_menu && <p style={{ fontSize: 11, color: '#888', marginTop: 4 }}>🍽️ {o.inferred_menu}</p>}
                      <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
                        <span style={{
                          fontSize: 10, padding: '2px 8px', borderRadius: 999,
                          background: riskColor[risk] + '20', color: riskColor[risk], fontWeight: 600,
                        }}>{riskLabel[risk]}</span>
                        {o.distance_meters && <span style={{ fontSize: 11, color: '#888' }}>{Math.round(o.distance_meters)}m</span>}
                      </div>
                      {risk === 'high' && o.nudge_message && (
                        <p style={{ fontSize: 11, color: '#F43F5E', marginTop: 6, fontStyle: 'italic' }}>⚠️ {o.nudge_message}</p>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        )}
      </div>

      {/* Bottom Sheet */}
      <AnimatePresence>
        {sel && (
          <motion.div initial={{ y: 300, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 300, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            style={{
              position: 'fixed', bottom: 72, left: 0, right: 0,
              background: 'var(--white)', borderRadius: '28px 28px 0 0',
              borderTop: '1px solid var(--border)', padding: '24px 20px 32px',
              boxShadow: '0 -8px 32px rgba(0,0,0,0.12)', maxWidth: 420, margin: '0 auto', zIndex: 90,
            }}>
            <div style={{ width: 36, height: 4, background: 'var(--cream-dark)', borderRadius: 2, margin: '0 auto 20px' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>{sel.name}</h3>
              <span className={`pill ${riskPill[sel.risk]}`}>{riskLabel[sel.risk]}</span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--ink-muted)', marginTop: 4 }}>
              {sel.distance_meters ? `${Math.round(sel.distance_meters)}m away · ` : ''}{sel.type || sel.cuisine || 'Food outlet'}
            </p>
            {sel.inferred_menu && (
              <p style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 6 }}>🍽️ Menu: {sel.inferred_menu}</p>
            )}
            {sel.nudge_message && (
              <div style={{ background: 'var(--sage-light)', borderRadius: 'var(--radius-sm)', padding: '14px 16px', marginTop: 16 }}>
                <p style={{ fontSize: 11, color: 'var(--sage-dark)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>💡 NutriNudge says:</p>
                <p style={{ fontSize: 14, lineHeight: 1.6 }}>{sel.nudge_message}</p>
              </div>
            )}
            {/* Risk level bar */}
            {sel.risk_score != null && (
              <div style={{ marginTop: 12 }}>
                <div style={{ height: 5, background: 'var(--cream-dark)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: 999, width: `${sel.risk_score * 100}%`,
                    background: riskColor[sel.risk],
                  }} />
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button className="btn-primary" onClick={() => handleLogVisit(sel)} style={{ width: 'auto', padding: '12px 24px' }}>Log Visit</button>
              <button className="btn-ghost" onClick={() => setSel(null)} style={{ width: 'auto' }}>Close</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
