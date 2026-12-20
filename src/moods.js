// Live Graphics Mood Filters (8 distinct real-time GPU visual moods + intensity 0-100% + localStorage persistence).
// Applied exclusively to the 3D WebGL viewport post-shader (and a pointer-events:none viewport rim layer below menus)
// so menu typography and HUD controls remain 100% razor-sharp with zero FPS drop.
import { postU } from './render.js';

export const MOOD_STORAGE_KEY = 'woz.mood.v1';

export const MOOD_FILTERS = [
  {
    id: 'clean',
    idx: 0,
    name: 'Clean Crisp',
    short: 'Crisp',
    vibe: 'Balanced neutral clarity',
    accent: '#f5b82e',
    swatch: 'linear-gradient(135deg, #1b1710 0%, #8a6514 55%, #f5b82e 100%)',
    bloom: 0.38,
    sat: 1.12,
    scan: 0.06,
    vig: 0.32,
  },
  {
    id: 'cyberpunk',
    idx: 1,
    name: 'Cyberpunk Neon',
    short: 'Neon',
    vibe: 'Electric cyan / magenta bloom',
    accent: '#00f0ff',
    swatch: 'linear-gradient(135deg, #09061a 0%, #00e5ff 48%, #ff2bd6 100%)',
    bloom: 0.78,
    sat: 1.44,
    scan: 0.12,
    vig: 0.42,
  },
  {
    id: 'noir',
    idx: 2,
    name: 'Noir Monochrome',
    short: 'Noir',
    vibe: 'Silver-gelatin B&W + film grain',
    accent: '#e5e7eb',
    swatch: 'linear-gradient(135deg, #09090b 0%, #52525b 52%, #f4f4f5 100%)',
    bloom: 0.28,
    sat: 0.0,
    scan: 0.04,
    vig: 0.62,
  },
  {
    id: 'golden',
    idx: 3,
    name: 'Golden Hour',
    short: 'Golden',
    vibe: 'Warm amber sunset glow',
    accent: '#fb923c',
    swatch: 'linear-gradient(135deg, #271206 0%, #ea580c 52%, #fde047 100%)',
    bloom: 0.62,
    sat: 1.24,
    scan: 0.05,
    vig: 0.38,
  },
  {
    id: 'crt',
    idx: 4,
    name: 'CRT Phosphor',
    short: 'CRT',
    vibe: 'Retro scanlines + phosphor glow',
    accent: '#4ade80',
    swatch: 'linear-gradient(135deg, #05160b 0%, #15803d 52%, #bef264 100%)',
    bloom: 0.52,
    sat: 1.10,
    scan: 0.32,
    vig: 0.56,
  },
  {
    id: 'dreamy',
    idx: 5,
    name: 'Dreamy Ethereal',
    short: 'Dreamy',
    vibe: 'Soft pastel lift + misty halo',
    accent: '#c084fc',
    swatch: 'linear-gradient(135deg, #1d1533 0%, #a855f7 52%, #fbcfe8 100%)',
    bloom: 0.86,
    sat: 1.18,
    scan: 0.03,
    vig: 0.24,
  },
  {
    id: 'nvg',
    idx: 6,
    name: 'Night Vision',
    short: 'NVG',
    vibe: 'Tactical emerald NVG luminance',
    accent: '#22c55e',
    swatch: 'linear-gradient(135deg, #021208 0%, #16a34a 55%, #86efac 100%)',
    bloom: 0.48,
    sat: 1.0,
    scan: 0.24,
    vig: 0.72,
  },
  {
    id: 'crimson',
    idx: 7,
    name: 'Crimson Fury',
    short: 'Crimson',
    vibe: 'High-contrast dark scarlet',
    accent: '#f43f5e',
    swatch: 'linear-gradient(135deg, #160407 0%, #b91c1c 55%, #fb7185 100%)',
    bloom: 0.58,
    sat: 1.32,
    scan: 0.14,
    vig: 0.58,
  },
];

const listeners = new Set();

const state = {
  id: 'clean',
  intensity: 0.85,
};

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(MOOD_STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (MOOD_FILTERS.some((m) => m.id === raw.id)) state.id = raw.id;
      if (typeof raw.intensity === 'number' && Number.isFinite(raw.intensity)) {
        state.intensity = Math.max(0, Math.min(1, raw.intensity));
      }
    }
  } catch (e) {}
}

function saveState() {
  try {
    localStorage.setItem(MOOD_STORAGE_KEY, JSON.stringify({ id: state.id, intensity: state.intensity }));
  } catch (e) {}
}

export function getMood(id = state.id) {
  return MOOD_FILTERS.find((m) => m.id === id) || MOOD_FILTERS[0];
}

export function getMoodState() {
  const m = getMood(state.id);
  return { id: m.id, idx: m.idx, name: m.name, short: m.short, accent: m.accent, intensity: state.intensity };
}

export function onMoodChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function applyMoodToRenderer() {
  const m = getMood(state.id);
  const k = Math.max(0, Math.min(1, state.intensity));
  const base = MOOD_FILTERS[0];
  try {
    const u = postU();
    if (u) {
      if (u.moodId) u.moodId.value = m.idx;
      if (u.moodIntensity) u.moodIntensity.value = k;
      if (u.bloomAmt) u.bloomAmt.value = base.bloom + (m.bloom - base.bloom) * k;
      if (u.satAmt) u.satAmt.value = base.sat + (m.sat - base.sat) * k;
      if (u.scanAmt) u.scanAmt.value = base.scan + (m.scan - base.scan) * k;
      if (u.vigAmt) u.vigAmt.value = base.vig + (m.vig - base.vig) * k;
    }
  } catch (e) {}

  // Sync optional pointer-events:none viewport rim overlay strictly underneath UI/menus
  const ov = document.getElementById('woz-mood-overlay');
  if (ov) {
    ov.dataset.mood = m.id;
    ov.dataset.intensity = String(Math.round(k * 100));
    ov.style.setProperty('--mood-k', k.toFixed(3));
  }

  const snap = getMoodState();
  listeners.forEach((fn) => {
    try { fn(snap); } catch (e) {}
  });
  return snap;
}

export function setMood(id, intensity) {
  const target = MOOD_FILTERS.find((m) => m.id === id || m.name.toLowerCase() === String(id || '').toLowerCase());
  if (target) state.id = target.id;
  if (typeof intensity === 'number' && Number.isFinite(intensity)) {
    state.intensity = Math.max(0, Math.min(1, intensity));
  }
  saveState();
  return applyMoodToRenderer();
}

export function setMoodIntensity(intensity) {
  if (typeof intensity === 'number' && Number.isFinite(intensity)) {
    state.intensity = Math.max(0, Math.min(1, intensity));
    saveState();
  }
  return applyMoodToRenderer();
}

export function cycleMood(G, sfx) {
  const curIdx = MOOD_FILTERS.findIndex((m) => m.id === state.id);
  const next = MOOD_FILTERS[(curIdx + 1) % MOOD_FILTERS.length];
  const snap = setMood(next.id);
  if (G && G.toast) {
    G.toast(`> MOOD FILTER: ${next.name.toUpperCase()} (${Math.round(snap.intensity * 100)}%)`, next.accent);
  }
  if (sfx) sfx('blip');
  return snap;
}

export function initMoods(G, sfx) {
  loadState();
  applyMoodToRenderer();
  if (G) {
    G.moods = MOOD_FILTERS;
    G.getMoodState = getMoodState;
    G.setMood = setMood;
    G.setMoodIntensity = setMoodIntensity;
    G.cycleMood = () => cycleMood(G, sfx);
    G.cycleGfxMode = () => cycleMood(G, sfx);
  }
}
