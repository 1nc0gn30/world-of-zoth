// Unified Escapable UI Chrome, Safe-Area Top HUD / Close Bar, Ergonomic Touch Rig,
// Live Mood Filters Drawer (8 GPU moods + intensity slider), and Controls Settings Modal.
import { IN, CTL, saveControls, resetControls, onControlsChange, haptic, press, resetInputLocks, isTouchActive } from './input.js';
import { MOOD_FILTERS, getMoodState, setMood, setMoodIntensity, onMoodChange } from './moods.js';
import { asking, cancelAsk } from './askui.js';
import { sfx, music, toggleAudio, isAudioMuted, onAudioChange, armAudioGestureUnlock } from './audio.js';
import { QUESTS, ENEMIES, ITEMS, SPAWNS } from './data.js';
import { ENEMY_WEAK } from './battle.js';

let GRef = null;
let openModal = null; // null | 'moods' | 'controls' | 'battle_pause' | 'fast_travel' | 'codex'
let codexTab = 'quests'; // 'quests' | 'bestiary' | 'districts'
let photoMode = false;
let photoEnterMs = 0;
let photoHintTimer = null;
let uiEls = {};
let lastSyncSig = '';
let lastObjSig = '';
let lastActSig = '';
let lastHealSig = '';
let lastFtSig = '';
let objExpanded = false;
let onboardShown = false;
let onboardVisible = false;
let onboardTimer = null;
let savePillTimer = null;

// =========================================================================
// Context-Sensitive Smart ACT Classifier (shared with main.js HUD prompt)
// =========================================================================
const ACT_SVGS = {
  idle: 'A',
  talk: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H6l-3 3v-6.5A8 8 0 1 1 21 12Z"/><circle cx="9.5" cy="12" r="1" fill="currentColor"/><circle cx="13" cy="12" r="1" fill="currentColor"/><circle cx="16.5" cy="12" r="1" fill="currentColor"/></svg>',
  open: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9Z"/><path d="M2 10l3-5h14l3 5"/><path d="M10 14h4"/></svg>',
  enter: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M3 12h12"/><path d="m11 8 4 4-4 4"/></svg>',
  scan: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  act: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z"/></svg>',
};

export function classifyInteract(it) {
  if (!it) {
    return { mode: 'idle', label: 'ACT', active: false, aria: 'Action / Sonar Scan' };
  }
  const lbl = String(it.label || '').toLowerCase();
  if (it.npc || /\b(talk|confront|banter)\b/.test(lbl)) {
    return { mode: 'talk', label: 'TALK', active: true, aria: 'Talk: ' + (it.label || 'NPC') };
  }
  if (/\b(open|cache|chest|door|loot|catch|laptop)\b/.test(lbl)) {
    return { mode: 'open', label: 'OPEN', active: true, aria: 'Open: ' + (it.label || 'Object') };
  }
  if (it.kind === 'portal' || /\b(enter|portal|gate|safehouse|stairs)\b/.test(lbl)) {
    return { mode: 'enter', label: 'ENTER', active: true, aria: 'Enter: ' + (it.label || 'Portal') };
  }
  if (/\b(terminal|node|scan|pylon|bench|matrix|lattice|cube|lamp|tag|mirror|read|cut|ops|academy|stack|bounties|trial|daily|showcase|collapse|orrery|pets|theater|triad|fame|rhythm|blueprint|gauntlet|arena|asteroids|creator|commercials|watch|stare|rest)\b/.test(lbl) || lbl.includes('???')) {
    return { mode: 'scan', label: 'SCAN', active: true, aria: 'Scan / Use: ' + (it.label || 'Node') };
  }
  return { mode: 'act', label: 'ACT', active: true, aria: 'Interact: ' + (it.label || 'Target') };
}

export function isModalOpen() {
  return !!openModal || asking();
}

function injectStyles() {
  if (document.getElementById('woz-ux-styles')) return;
  const st = document.createElement('style');
  st.id = 'woz-ux-styles';
  st.textContent = `
:root {
  --woz-gold: #f5b82e;
  --woz-gold-dim: #8a6514;
  --woz-cyan: #22d3ee;
  --woz-bg: rgba(9, 8, 6, 0.94);
  --woz-surface: rgba(18, 15, 11, 0.96);
  --woz-bone: #ece4d2;
  --woz-muted: #b5a78d;
  --woz-danger: #f43f5e;
  --woz-safe-t: max(8px, env(safe-area-inset-top));
  --woz-safe-r: max(10px, env(safe-area-inset-right));
  --woz-safe-b: max(10px, env(safe-area-inset-bottom));
  --woz-safe-l: max(10px, env(safe-area-inset-left));
  --woz-ctl-scale: 1;
}

/* Viewport atmosphere frame strictly UNDER all menus/HUD so text stays 100% razor-sharp */
#woz-mood-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 4;
  opacity: calc(var(--mood-k, 0.85) * 0.55);
  transition: opacity 180ms ease, box-shadow 220ms ease, background 220ms ease;
}
#woz-mood-overlay[data-mood="clean"] { opacity: 0; }
#woz-mood-overlay[data-mood="cyberpunk"] {
  box-shadow: inset 0 0 80px rgba(0, 240, 255, 0.16), inset 0 0 140px rgba(255, 43, 214, 0.12);
}
#woz-mood-overlay[data-mood="noir"] {
  box-shadow: inset 0 0 120px rgba(0, 0, 0, 0.65);
}
#woz-mood-overlay[data-mood="golden"] {
  box-shadow: inset 0 0 90px rgba(251, 146, 60, 0.22);
}
#woz-mood-overlay[data-mood="crt"] {
  box-shadow: inset 0 0 110px rgba(34, 197, 94, 0.18), inset 0 0 160px rgba(0, 0, 0, 0.55);
}
#woz-mood-overlay[data-mood="dreamy"] {
  box-shadow: inset 0 0 100px rgba(192, 132, 252, 0.20);
}
#woz-mood-overlay[data-mood="nvg"] {
  box-shadow: inset 0 0 120px rgba(16, 185, 129, 0.28), inset 0 0 200px rgba(0, 0, 0, 0.72);
}
#woz-mood-overlay[data-mood="crimson"] {
  box-shadow: inset 0 0 110px rgba(244, 63, 94, 0.26), inset 0 0 170px rgba(0, 0, 0, 0.62);
}

/* Top-Right Safe-Area Utility & Universal Escape Chrome */
#woz-hud-top {
  position: fixed;
  top: var(--woz-safe-t);
  right: var(--woz-safe-r);
  z-index: 42;
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: calc(100vw - 20px);
  pointer-events: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
#woz-hud-top > * { pointer-events: auto; }

.woz-pill-btn {
  appearance: none;
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 11px;
  border: 1.5px solid rgba(245, 184, 46, 0.52);
  background: rgba(8, 7, 5, 0.86);
  color: var(--woz-bone);
  font: 700 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.03em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
  transition: transform 80ms ease;
  white-space: nowrap;
}
.woz-pill-btn:hover { border-color: var(--woz-gold); background: rgba(28, 21, 10, 0.96); color: #fff6db; }
.woz-pill-btn:active { transform: scale(0.95); }
.woz-pill-btn .woz-ico { font-size: 15px; line-height: 1; }
.woz-pill-btn.woz-mood-chip { border-color: rgba(34, 211, 238, 0.55); }
.woz-pill-btn.woz-close-pill {
  background: #1e1508;
  border: 2px solid var(--woz-gold);
  color: #ffd369;
  padding: 0 15px;
  font-size: 13px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(245, 184, 46, 0.35);
}
.woz-pill-btn.woz-close-pill:hover {
  background: #33220a;
  border-color: #ffe699;
  color: #fff8e1;
}
@media (max-width: 560px) {
  .woz-pill-btn .woz-lbl-hide-sm { display: none; }
  .woz-pill-btn { padding: 0 10px; }
  .woz-pill-btn.woz-close-pill { padding: 0 13px; }
}

/* Collapsible Top-Left Safe-Area Objective & Waypoint Distance Tracker */
#woz-objective-tracker {
  position: fixed;
  top: var(--woz-safe-t);
  left: var(--woz-safe-l);
  z-index: 41;
  width: clamp(228px, 26vw, 254px);
  max-width: calc(100vw - 20px);
  display: none;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
#woz-objective-tracker.visible { display: flex; }
#woz-objective-tracker > * { pointer-events: auto; }
@media (min-width: 1120px) {
  #woz-objective-tracker { width: 284px; }
}
@media (max-width: 560px) {
  #woz-objective-tracker {
    top: calc(var(--woz-safe-t) + 52px);
    width: calc(100vw - var(--woz-safe-l) - var(--woz-safe-r));
    max-width: 355px;
  }
}

#woz-obj-pill {
  appearance: none;
  width: 100%;
  min-height: 44px;
  padding: 5px 10px 5px 8px;
  border-radius: 11px;
  border: 1.5px solid rgba(245, 184, 46, 0.62);
  background: rgba(8, 7, 5, 0.88);
  color: var(--woz-bone);
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6);
  transition: border-color 120ms ease, background 120ms ease, transform 80ms ease;
  box-sizing: border-box;
  font-family: inherit;
}
#woz-obj-pill:hover { border-color: var(--woz-gold); background: rgba(24, 18, 9, 0.94); }
#woz-obj-pill:active { transform: scale(0.985); }
#woz-objective-tracker.expanded #woz-obj-pill {
  border-color: var(--woz-gold);
  background: rgba(20, 15, 8, 0.96);
}

.woz-obj-compass {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1.5px solid rgba(245, 184, 46, 0.55);
  background: radial-gradient(circle, rgba(245, 184, 46, 0.16) 0%, rgba(6, 5, 4, 0.85) 75%);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--woz-gold);
}
#woz-obj-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  transition: transform 90ms linear;
  will-change: transform;
}
.woz-obj-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.woz-obj-kicker {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--woz-gold);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.15;
}
.woz-obj-main {
  font-size: 11px;
  font-weight: 700;
  color: var(--woz-bone);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}
.woz-obj-dist {
  color: var(--woz-cyan);
  font-weight: 800;
}
.woz-obj-chev {
  font-size: 11px;
  color: var(--woz-muted);
  flex-shrink: 0;
  transition: transform 140ms ease, color 140ms ease;
}
#woz-objective-tracker.expanded .woz-obj-chev {
  transform: rotate(180deg);
  color: var(--woz-gold);
}

#woz-obj-details {
  display: none;
  flex-direction: column;
  gap: 8px;
  width: min(312px, calc(100vw - 20px));
  padding: 10px 11px;
  border-radius: 11px;
  border: 1.5px solid rgba(245, 184, 46, 0.65);
  background: rgba(9, 8, 6, 0.96);
  color: var(--woz-bone);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.82);
  box-sizing: border-box;
}
#woz-objective-tracker.expanded #woz-obj-details { display: flex; }
.woz-obj-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--woz-gold);
  text-transform: uppercase;
}
.woz-obj-detail-dist {
  font-size: 10.5px;
  font-weight: 800;
  color: var(--woz-cyan);
  background: rgba(34, 211, 238, 0.12);
  border: 1px solid rgba(34, 211, 238, 0.34);
  border-radius: 999px;
  padding: 2px 7px;
  white-space: nowrap;
}
.woz-obj-detail-body {
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--woz-bone);
}
.woz-obj-detail-sub {
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--woz-muted);
}
.woz-obj-actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}
.woz-obj-act-btn {
  appearance: none;
  min-height: 36px;
  padding: 0 5px;
  border-radius: 8px;
  border: 1px solid rgba(245, 184, 46, 0.45);
  background: rgba(20, 15, 8, 0.94);
  color: var(--woz-gold);
  font: 700 10px/1 ui-monospace, monospace;
  cursor: pointer;
  touch-action: manipulation;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.woz-obj-act-btn.woz-ft-accent {
  border-color: rgba(34, 211, 238, 0.55);
  color: var(--woz-cyan);
  background: rgba(8, 22, 30, 0.94);
}
.woz-obj-act-btn:hover, .woz-obj-act-btn:active {
  background: rgba(245, 184, 46, 0.22);
  border-color: var(--woz-gold);
  color: #fff6db;
}

/* Inline Fast Travel District Strip inside Objective Tracker */
.woz-obj-ft-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 6px;
  border-top: 1px solid rgba(245, 184, 46, 0.22);
}
.woz-obj-ft-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--woz-cyan);
}
.woz-obj-ft-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  max-height: 112px;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.woz-obj-ft-chip {
  appearance: none;
  min-height: 34px;
  padding: 4px 7px;
  border-radius: 8px;
  border: 1px solid rgba(34, 211, 238, 0.42);
  background: rgba(10, 16, 22, 0.94);
  color: var(--woz-bone);
  font: 700 10px/1.15 ui-monospace, monospace;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  cursor: pointer;
  touch-action: manipulation;
  min-width: 0;
}
.woz-obj-ft-chip span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.woz-obj-ft-chip .woz-ft-lv {
  font-size: 9px;
  color: var(--woz-cyan);
  flex-shrink: 0;
}
.woz-obj-ft-chip:hover, .woz-obj-ft-chip:active {
  border-color: var(--woz-cyan);
  background: rgba(34, 211, 238, 0.18);
  color: #fff;
}
.woz-obj-ft-chip.is-here {
  border-color: rgba(245, 184, 46, 0.55);
  background: rgba(245, 184, 46, 0.12);
  color: var(--woz-gold);
  cursor: default;
}

/* Fast Travel Modal Grid */
.woz-ft-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 560px) {
  .woz-ft-grid { grid-template-columns: 1fr; }
}
.woz-ft-row-btn {
  appearance: none;
  min-height: 52px;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1.5px solid rgba(34, 211, 238, 0.42);
  background: rgba(12, 16, 22, 0.95);
  color: var(--woz-bone);
  font: 700 12px/1.25 ui-monospace, monospace;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
  transition: border-color 110ms ease, background 110ms ease, transform 80ms ease;
}
.woz-ft-row-btn:hover { border-color: var(--woz-cyan); background: rgba(18, 34, 44, 0.96); }
.woz-ft-row-btn:active { transform: scale(0.98); }
.woz-ft-row-btn.is-here {
  border-color: rgba(245, 184, 46, 0.72);
  background: rgba(32, 24, 10, 0.92);
  cursor: default;
}
.woz-ft-row-meta {
  font-size: 10px;
  color: var(--woz-muted);
  margin-top: 2px;
}
.woz-ft-row-tag {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(34, 211, 238, 0.16);
  border: 1px solid rgba(34, 211, 238, 0.45);
  color: var(--woz-cyan);
  white-space: nowrap;
  flex-shrink: 0;
}
.woz-ft-row-btn.is-here .woz-ft-row-tag {
  background: rgba(245, 184, 46, 0.18);
  border-color: rgba(245, 184, 46, 0.6);
  color: var(--woz-gold);
}

/* Emergency Quick-Heal Pill (pulsing emerald, visible ONLY when active HP < 50% & heal item in inventory) */
@keyframes woz-heal-pulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.62), 0 6px 18px rgba(0, 0, 0, 0.62);
  }
  55% {
    box-shadow: 0 0 0 9px rgba(16, 185, 129, 0), 0 6px 22px rgba(16, 185, 129, 0.4);
  }
}
#woz-quick-heal-pill {
  position: fixed;
  left: var(--woz-safe-l);
  top: calc(var(--woz-safe-t) + 128px);
  z-index: 40;
  appearance: none;
  min-height: 44px;
  padding: 0 13px;
  border-radius: 999px;
  border: 2px solid #34d399;
  background: linear-gradient(135deg, rgba(6, 52, 37, 0.96), rgba(5, 30, 22, 0.94));
  color: #ecfdf5;
  font: 800 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.05em;
  display: none;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  animation: woz-heal-pulse 1.35s ease-in-out infinite;
  transition: transform 80ms ease;
}
#woz-quick-heal-pill.visible { display: inline-flex; }
#woz-quick-heal-pill:hover { background: linear-gradient(135deg, rgba(10, 74, 52, 0.98), rgba(6, 46, 33, 0.96)); border-color: #6ee7b7; }
#woz-quick-heal-pill:active { transform: scale(0.94); }
#woz-quick-heal-pill .woz-qh-plus {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #10b981;
  color: #032217;
  font-weight: 900;
  font-size: 14px;
  line-height: 1;
}
#woz-quick-heal-pill .woz-qh-count {
  font-size: 10.5px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(52, 211, 153, 0.22);
  border: 1px solid rgba(110, 231, 183, 0.45);
  color: #a7f3d0;
}

/* Subtle Non-Blocking Auto-Save Confirmation Pill */
#woz-save-pill {
  position: fixed;
  left: 50%;
  bottom: calc(var(--woz-safe-b) + 12px);
  transform: translate(-50%, 8px);
  z-index: 44;
  pointer-events: none;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(52, 211, 153, 0.6);
  background: rgba(6, 22, 17, 0.9);
  color: #6ee7b7;
  font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.05em;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  opacity: 0;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
  transition: opacity 220ms ease, transform 220ms ease;
}
#woz-save-pill.visible {
  opacity: 1;
  transform: translate(-50%, 0);
}
#woz-save-pill.above-onboard {
  bottom: calc(var(--woz-safe-b) + 64px);
}
@media (max-width: 560px) {
  #woz-save-pill,
  #woz-save-pill.above-onboard {
    bottom: auto;
    top: calc(var(--woz-safe-t) + 6px);
    left: var(--woz-safe-l);
    transform: translateY(-6px);
  }
  #woz-save-pill.visible {
    transform: translateY(0);
  }
}

/* Floating Animated Damage / XP / Pickup / Heal Feedback Chips */
@keyframes woz-chip-rise {
  0% { opacity: 0; transform: translateY(10px) scale(0.92); }
  14% { opacity: 1; transform: translateY(0) scale(1); }
  78% { opacity: 1; transform: translateY(-10px) scale(1); }
  100% { opacity: 0; transform: translateY(-22px) scale(0.96); }
}
#woz-float-chips {
  position: fixed;
  left: 50%;
  top: calc(var(--woz-safe-t) + 58px);
  transform: translateX(-50%);
  z-index: 43;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  pointer-events: none;
  max-width: min(320px, calc(100vw - 24px));
}
@media (max-width: 560px) {
  #woz-float-chips {
    top: calc(var(--woz-safe-t) + 172px);
  }
}
.woz-float-chip {
  padding: 5px 11px;
  border-radius: 999px;
  font: 800 11.5px/1.15 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.04em;
  background: rgba(8, 7, 5, 0.92);
  border: 1.5px solid rgba(245, 184, 46, 0.65);
  color: var(--woz-gold);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.62);
  white-space: nowrap;
  animation: woz-chip-rise 1.95s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.woz-float-chip.kind-damage {
  border-color: rgba(244, 63, 94, 0.78);
  background: rgba(34, 8, 14, 0.92);
  color: #fda4af;
}
.woz-float-chip.kind-heal {
  border-color: rgba(52, 211, 153, 0.8);
  background: rgba(6, 36, 26, 0.94);
  color: #6ee7b7;
}
.woz-float-chip.kind-xp {
  border-color: rgba(245, 184, 46, 0.88);
  background: rgba(34, 24, 6, 0.94);
  color: #fde68a;
}
.woz-float-chip.kind-pickup {
  border-color: rgba(34, 211, 238, 0.78);
  background: rgba(6, 26, 34, 0.94);
  color: #a5f3fc;
}

/* Clean Non-Blocking Onboarding Toast */
#woz-onboard-toast {
  position: fixed;
  left: 50%;
  bottom: calc(var(--woz-safe-b) + 10px);
  transform: translateX(-50%);
  z-index: 36;
  max-width: min(460px, calc(100vw - 300px));
  padding: 7px 10px 7px 12px;
  border-radius: 999px;
  border: 1px solid rgba(34, 211, 238, 0.52);
  background: rgba(8, 10, 14, 0.88);
  color: var(--woz-bone);
  font: 600 11px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
  display: none;
  align-items: center;
  gap: 8px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.65);
  pointer-events: auto;
  cursor: pointer;
  transition: opacity 220ms ease, transform 220ms ease;
}
#woz-onboard-toast.visible { display: flex; }
#woz-onboard-toast b { color: var(--woz-gold); }
#woz-onboard-toast .woz-ob-cyan { color: var(--woz-cyan); font-weight: 800; }
#woz-onboard-toast .woz-ob-x {
  color: var(--woz-muted);
  font-weight: 800;
  padding: 0 2px;
  flex-shrink: 0;
}
@media (max-width: 560px) {
  #woz-onboard-toast {
    bottom: auto;
    top: calc(var(--woz-safe-t) + 106px);
    left: var(--woz-safe-l);
    right: var(--woz-safe-r);
    transform: none;
    width: auto;
    max-width: 355px;
    border-radius: 10px;
    font-size: 10.5px;
    justify-content: space-between;
  }
}

/* Modal Backdrop & Dialog Card */
.woz-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: rgba(4, 4, 6, 0.62);
  backdrop-filter: blur(4px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: var(--woz-safe-t) var(--woz-safe-r) var(--woz-safe-b) var(--woz-safe-l);
  box-sizing: border-box;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.woz-modal-backdrop.open { display: flex; }
.woz-modal-backdrop.woz-sheet-bottom {
  background: rgba(4, 4, 6, 0.28);
  backdrop-filter: none;
  align-items: flex-end;
}

.woz-card {
  width: min(680px, 100%);
  max-height: min(86dvh, calc(100dvh - 20px));
  display: flex;
  flex-direction: column;
  background: var(--woz-bg);
  border: 1.5px solid var(--woz-gold);
  border-radius: 14px;
  color: var(--woz-bone);
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.82);
  overflow: hidden;
  box-sizing: border-box;
}
.woz-sheet-bottom .woz-card {
  width: min(760px, 100%);
  max-height: min(68dvh, calc(100dvh - 24px));
  background: rgba(8, 7, 5, 0.90);
}

.woz-card-head {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px 10px 16px;
  background: rgba(14, 11, 7, 0.98);
  border-bottom: 1px solid rgba(245, 184, 46, 0.28);
  flex-shrink: 0;
}
.woz-card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--woz-gold);
  text-transform: uppercase;
  min-width: 0;
}
.woz-card-sub {
  font-size: 11px;
  font-weight: 600;
  color: var(--woz-cyan);
  background: rgba(34, 211, 238, 0.12);
  border: 1px solid rgba(34, 211, 238, 0.35);
  border-radius: 999px;
  padding: 3px 8px;
  white-space: nowrap;
}
.woz-x-btn {
  appearance: none;
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1.5px solid var(--woz-gold);
  background: rgba(28, 20, 9, 0.95);
  color: var(--woz-gold);
  font: 700 14px/1 ui-monospace, monospace;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  touch-action: manipulation;
}
.woz-x-btn:hover { background: var(--woz-gold); color: #060504; }

.woz-card-body {
  padding: 14px 16px 16px;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
}

/* Mood Filters Grid & Slider */
.woz-slider-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(245, 184, 46, 0.22);
}
.woz-slider-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--woz-bone);
  min-width: 110px;
}
.woz-slider-val {
  font-size: 12px;
  font-weight: 800;
  color: var(--woz-gold);
  min-width: 46px;
  text-align: right;
}
.woz-range {
  flex: 1;
  min-width: 120px;
  accent-color: var(--woz-gold);
  height: 28px;
  cursor: pointer;
}
.woz-preset-row {
  display: flex;
  gap: 6px;
}
.woz-mini-chip {
  appearance: none;
  min-width: 44px;
  min-height: 34px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid rgba(245, 184, 46, 0.35);
  background: rgba(16, 13, 9, 0.9);
  color: var(--woz-muted);
  font: 700 11px ui-monospace, monospace;
  cursor: pointer;
}
.woz-mini-chip:hover, .woz-mini-chip.active {
  border-color: var(--woz-gold);
  color: var(--woz-gold);
  background: rgba(245, 184, 46, 0.14);
}

.woz-mood-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 640px) {
  .woz-mood-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.woz-mood-card {
  appearance: none;
  text-align: left;
  padding: 9px 10px;
  min-height: 70px;
  border-radius: 10px;
  border: 1.5px solid rgba(138, 101, 20, 0.45);
  background: rgba(14, 12, 9, 0.94);
  color: var(--woz-bone);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: transform 80ms ease;
  font-family: inherit;
  position: relative;
}
.woz-mood-card:hover { border-color: rgba(245, 184, 46, 0.85); transform: translateY(-1px); }
.woz-mood-card.active {
  border: 2px solid var(--card-accent, var(--woz-gold));
  background: rgba(34, 26, 15, 0.98);
  box-shadow: 0 0 0 1px var(--card-accent, var(--woz-gold)), 0 6px 20px rgba(0, 0, 0, 0.6);
}
.woz-mood-card.active::after {
  content: 'ON';
  position: absolute;
  top: 7px;
  right: 8px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2px 5px;
  border-radius: 5px;
  background: var(--card-accent, var(--woz-gold));
  color: #060504;
}
.woz-mood-swatch {
  height: 12px;
  width: 100%;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
}
.woz-mood-name {
  font-size: 12px;
  font-weight: 800;
  color: #fff;
  line-height: 1.2;
}
.woz-mood-vibe {
  font-size: 10.5px;
  color: var(--woz-muted);
  line-height: 1.25;
}

/* Controls Settings Grid */
.woz-ctl-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 600px) {
  .woz-ctl-grid { grid-template-columns: 1fr; }
}
.woz-ctl-item {
  padding: 8px 11px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(138, 101, 20, 0.35);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.woz-ctl-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
}
.woz-seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.woz-seg button, .woz-toggle-btn {
  appearance: none;
  min-height: 44px;
  border-radius: 9px;
  border: 1.5px solid rgba(138, 101, 20, 0.45);
  background: rgba(14, 12, 9, 0.92);
  color: var(--woz-muted);
  font: 700 12px ui-monospace, monospace;
  cursor: pointer;
  padding: 0 10px;
}
.woz-seg button.active, .woz-toggle-btn.active {
  border-color: var(--woz-gold);
  background: rgba(245, 184, 46, 0.18);
  color: var(--woz-gold);
}
.woz-ctl-footer {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.woz-kbd-ref {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(6, 5, 4, 0.72);
  border: 1px solid rgba(138, 101, 20, 0.32);
  font-size: 11px;
  line-height: 1.55;
  color: var(--woz-muted);
}
.woz-kbd-ref b { color: var(--woz-gold); }

/* Battle Pause Menu Actions */
.woz-action-stack {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.woz-big-btn {
  appearance: none;
  min-height: 48px;
  padding: 0 16px;
  border-radius: 11px;
  border: 1.5px solid rgba(245, 184, 46, 0.5);
  background: rgba(18, 14, 9, 0.95);
  color: var(--woz-bone);
  font: 700 13px ui-monospace, monospace;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}
.woz-big-btn:hover { border-color: var(--woz-gold); color: var(--woz-gold); }
.woz-big-btn.primary { background: var(--woz-gold); color: #060504; border-color: var(--woz-gold); }
.woz-big-btn.danger { border-color: rgba(244, 63, 94, 0.65); color: #fda4af; }

/* Ergonomic Multi-Touch Rig (Safe-Area Pinned, Left-Handed Flippable, Scalable) */
#woz-touch-rig {
  position: fixed;
  inset: 0;
  z-index: 25;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  display: none;
}
#woz-touch-rig.visible { display: block; }
#woz-touch-rig.hints-dim .woz-stick-ring:not(.active),
#woz-touch-rig.hints-dim .woz-t-sub {
  opacity: 0.24;
}

#woz-stick-zone, #woz-cam-stick-zone {
  position: fixed;
  bottom: var(--woz-safe-b);
  width: min(35vw, 250px);
  height: min(56vh, 226px);
  pointer-events: auto;
  touch-action: none;
  z-index: 25;
}
#woz-stick-zone {
  left: var(--woz-safe-l);
}
#woz-cam-stick-zone {
  right: var(--woz-safe-r);
}
#woz-touch-rig.left-handed #woz-stick-zone {
  left: auto;
  right: var(--woz-safe-r);
}
#woz-touch-rig.left-handed #woz-cam-stick-zone {
  right: auto;
  left: var(--woz-safe-l);
}

.woz-stick-ring {
  position: fixed;
  width: calc(110px * var(--woz-ctl-scale));
  height: calc(110px * var(--woz-ctl-scale));
  margin-left: calc(-55px * var(--woz-ctl-scale));
  margin-top: calc(-55px * var(--woz-ctl-scale));
  border-radius: 50%;
  border: 2px solid rgba(245, 184, 46, 0.48);
  background: radial-gradient(circle, rgba(245, 184, 46, 0.09) 0%, rgba(6, 5, 4, 0.44) 72%);
  box-shadow: 0 0 22px rgba(0, 0, 0, 0.48), inset 0 0 14px rgba(245, 184, 46, 0.12);
  pointer-events: none;
  transition: opacity 220ms ease, border-color 120ms ease;
}
.woz-stick-ring.active {
  border-color: rgba(245, 184, 46, 0.94);
  box-shadow: 0 0 26px rgba(245, 184, 46, 0.30), inset 0 0 18px rgba(245, 184, 46, 0.22);
}
.woz-stick-ring.sprinting {
  border-color: #22d3ee;
  box-shadow: 0 0 28px rgba(34, 211, 238, 0.42);
}
.woz-stick-ring.woz-cam-ring {
  border-color: rgba(34, 211, 238, 0.48);
  background: radial-gradient(circle, rgba(34, 211, 238, 0.09) 0%, rgba(6, 8, 12, 0.46) 72%);
  box-shadow: 0 0 22px rgba(0, 0, 0, 0.48), inset 0 0 14px rgba(34, 211, 238, 0.14);
}
.woz-stick-ring.woz-cam-ring.active {
  border-color: rgba(34, 211, 238, 0.96);
  box-shadow: 0 0 26px rgba(34, 211, 238, 0.36), inset 0 0 18px rgba(34, 211, 238, 0.24);
}
.woz-stick-ring.woz-cam-ring.recenter-flash {
  border-color: #ffffff;
  box-shadow: 0 0 34px rgba(34, 211, 238, 0.85), inset 0 0 24px rgba(165, 243, 252, 0.45);
}
.woz-stick-tag {
  position: absolute;
  left: 50%;
  bottom: -18px;
  transform: translateX(-50%);
  font: 800 9.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.14em;
  color: rgba(245, 184, 46, 0.86);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.92);
  pointer-events: none;
  white-space: nowrap;
}
.woz-cam-ring .woz-stick-tag {
  color: rgba(34, 211, 238, 0.9);
}
.woz-stick-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(42px * var(--woz-ctl-scale));
  height: calc(42px * var(--woz-ctl-scale));
  margin-left: calc(-21px * var(--woz-ctl-scale));
  margin-top: calc(-21px * var(--woz-ctl-scale));
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffe28a, #f5b82e 60%, #8a6514 100%);
  border: 2px solid rgba(255, 248, 224, 0.85);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.65);
  transform: translate3d(0, 0, 0);
}
.woz-cam-ring .woz-stick-knob {
  background: radial-gradient(circle at 35% 30%, #a5f3fc, #22d3ee 60%, #0e7490 100%);
  border: 2px solid rgba(236, 254, 255, 0.88);
}

#woz-arc-cluster {
  position: fixed;
  right: calc(var(--woz-safe-r) + 4px);
  bottom: calc(var(--woz-safe-b) + 4px);
  width: calc(236px * var(--woz-ctl-scale));
  height: calc(210px * var(--woz-ctl-scale));
  pointer-events: none;
  z-index: 27;
}
#woz-touch-rig.left-handed #woz-arc-cluster {
  right: auto;
  left: calc(var(--woz-safe-l) + 4px);
}

.woz-t-btn {
  position: absolute;
  border-radius: 50%;
  border: 2px solid rgba(245, 184, 46, 0.72);
  background: radial-gradient(circle at 35% 28%, rgba(36, 27, 12, 0.9), rgba(8, 7, 5, 0.84));
  color: var(--woz-gold);
  font: 800 calc(12px * var(--woz-ctl-scale))/1 ui-monospace, monospace;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  pointer-events: auto;
  touch-action: none;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.58);
  transition: transform 70ms ease, background 120ms ease, border-color 120ms ease;
}
.woz-t-btn:active, .woz-t-btn.pressed {
  transform: scale(0.9);
  background: rgba(245, 184, 46, 0.34);
  border-color: #fff4d2;
}
.woz-t-btn .woz-t-sub {
  font-size: calc(8.5px * var(--woz-ctl-scale));
  letter-spacing: 0.06em;
  color: var(--woz-bone);
  opacity: 0.86;
}
@keyframes woz-act-pulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(245, 184, 46, 0.55), 0 6px 18px rgba(0, 0, 0, 0.58);
  }
  55% {
    box-shadow: 0 0 0 8px rgba(245, 184, 46, 0), 0 6px 22px rgba(245, 184, 46, 0.36);
  }
}
.woz-t-act {
  width: calc(58px * var(--woz-ctl-scale));
  height: calc(58px * var(--woz-ctl-scale));
  right: calc(156px * var(--woz-ctl-scale));
  bottom: calc(22px * var(--woz-ctl-scale));
  border-color: var(--woz-gold);
}
.woz-t-act .woz-t-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.woz-t-act.context-ready {
  border-color: #ffe28a;
  background: radial-gradient(circle at 35% 28%, rgba(76, 54, 14, 0.96), rgba(26, 18, 6, 0.92));
  color: #ffe28a;
  animation: woz-act-pulse 1.5s ease-in-out infinite;
}
.woz-t-act.context-ready .woz-t-sub {
  color: #fff8e1;
  font-weight: 800;
  opacity: 1;
}
.woz-t-jump {
  width: calc(50px * var(--woz-ctl-scale));
  height: calc(50px * var(--woz-ctl-scale));
  right: calc(146px * var(--woz-ctl-scale));
  bottom: calc(92px * var(--woz-ctl-scale));
}
.woz-t-dash {
  width: calc(50px * var(--woz-ctl-scale));
  height: calc(50px * var(--woz-ctl-scale));
  right: calc(88px * var(--woz-ctl-scale));
  bottom: calc(142px * var(--woz-ctl-scale));
  border-color: rgba(34, 211, 238, 0.78);
  color: var(--woz-cyan);
}
.woz-t-dash.cooling { opacity: 0.45; }
.woz-t-run {
  width: calc(46px * var(--woz-ctl-scale));
  height: calc(46px * var(--woz-ctl-scale));
  right: calc(22px * var(--woz-ctl-scale));
  bottom: calc(144px * var(--woz-ctl-scale));
}
.woz-t-run.active {
  background: rgba(245, 184, 46, 0.32);
  border-color: #ffe28a;
  box-shadow: 0 0 18px rgba(245, 184, 46, 0.45);
}

#woz-touch-rig.left-handed .woz-t-act { right: auto; left: calc(156px * var(--woz-ctl-scale)); }
#woz-touch-rig.left-handed .woz-t-jump { right: auto; left: calc(146px * var(--woz-ctl-scale)); }
#woz-touch-rig.left-handed .woz-t-dash { right: auto; left: calc(88px * var(--woz-ctl-scale)); }
#woz-touch-rig.left-handed .woz-t-run { right: auto; left: calc(22px * var(--woz-ctl-scale)); }

@media (max-width: 520px) {
  .woz-t-act { right: calc(134px * var(--woz-ctl-scale)); bottom: calc(16px * var(--woz-ctl-scale)); }
  .woz-t-jump { right: calc(122px * var(--woz-ctl-scale)); bottom: calc(84px * var(--woz-ctl-scale)); }
  .woz-t-dash { right: calc(74px * var(--woz-ctl-scale)); bottom: calc(138px * var(--woz-ctl-scale)); }
  .woz-t-run { right: calc(16px * var(--woz-ctl-scale)); bottom: calc(138px * var(--woz-ctl-scale)); }
  #woz-touch-rig.left-handed .woz-t-act { right: auto; left: calc(134px * var(--woz-ctl-scale)); }
  #woz-touch-rig.left-handed .woz-t-jump { right: auto; left: calc(122px * var(--woz-ctl-scale)); }
  #woz-touch-rig.left-handed .woz-t-dash { right: auto; left: calc(74px * var(--woz-ctl-scale)); }
  #woz-touch-rig.left-handed .woz-t-run { right: auto; left: calc(16px * var(--woz-ctl-scale)); }
}

/* Compact battle confirm/dodge touch helper */
#woz-battle-touch {
  position: fixed;
  right: calc(var(--woz-safe-r) + 8px);
  bottom: calc(var(--woz-safe-b) + 8px);
  z-index: 26;
  display: none;
  gap: 10px;
  pointer-events: none;
}
#woz-battle-touch.visible { display: flex; }
#woz-battle-touch button { pointer-events: auto; position: static; width: 62px; height: 62px; }

/* v0.8.0 · Audio Toggle Pill, Codex Drawer & Full-Screen Photo Mode */
.woz-pill-btn.woz-audio-pill {
  border-color: rgba(245, 184, 46, 0.55);
  min-width: 44px;
  padding: 0 10px;
}
.woz-pill-btn.woz-audio-pill.muted {
  border-color: rgba(244, 63, 94, 0.55);
  color: #fda4af;
}
.woz-pill-btn.woz-codex-chip {
  border-color: rgba(245, 184, 46, 0.6);
}
.woz-photo-btn-accent {
  border-color: rgba(34, 211, 238, 0.7) !important;
  background: rgba(10, 36, 48, 0.92) !important;
  color: #67e8f9 !important;
}
.woz-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
@media (max-width: 520px) {
  .woz-card-head {
    flex-wrap: wrap;
    row-gap: 8px;
  }
  .woz-head-actions {
    margin-left: auto;
  }
}

/* Codex Tabbed Drawer */
.woz-codex-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 12px;
}
.woz-codex-tab {
  min-height: 44px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid rgba(245, 184, 46, 0.25);
  background: rgba(14, 12, 9, 0.9);
  color: var(--woz-muted);
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: border-color 140ms ease, background 140ms ease, color 140ms ease;
}
.woz-codex-tab.active {
  border-color: var(--woz-gold);
  background: rgba(245, 184, 46, 0.16);
  color: var(--woz-gold);
}
.woz-codex-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 11.5px;
  color: var(--woz-muted);
  flex-wrap: wrap;
}
.woz-progress-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  margin-bottom: 12px;
}
.woz-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f5b82e, #22d3ee);
  transition: width 220ms ease;
}
.woz-codex-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 640px) {
  .woz-codex-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
.woz-codex-card {
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(245, 184, 46, 0.22);
  background: rgba(14, 12, 9, 0.92);
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.woz-codex-card.is-done {
  border-color: rgba(52, 211, 153, 0.32);
  opacity: 0.84;
}
.woz-codex-card.is-locked {
  border-color: rgba(255, 255, 255, 0.1);
  opacity: 0.65;
}
.woz-codex-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.woz-codex-card-title {
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 13px;
  font-weight: 700;
  color: var(--woz-bone);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.woz-codex-tag {
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(245, 184, 46, 0.35);
  color: var(--woz-gold);
  white-space: nowrap;
  flex-shrink: 0;
}
.woz-codex-tag.is-done {
  border-color: rgba(52, 211, 153, 0.45);
  color: #34d399;
}
.woz-codex-tag.is-boss {
  border-color: rgba(244, 63, 94, 0.55);
  color: #fda4af;
}
.woz-codex-desc {
  font-size: 12px;
  line-height: 1.45;
  color: var(--woz-muted);
  word-break: break-word;
}
.woz-bestiary-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 10.5px;
  color: var(--woz-bone);
}
.woz-stat-chip {
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.09);
}
.woz-weak-badge {
  color: #67e8f9;
  border-color: rgba(34, 211, 238, 0.35);
  background: rgba(34, 211, 238, 0.1);
}
.woz-drop-badge {
  color: #fcd34d;
  border-color: rgba(245, 184, 46, 0.35);
  background: rgba(245, 184, 46, 0.1);
}
.woz-codex-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
}

/* Full-Screen Photo Mode */
body.woz-photo-mode #woz-hud-top,
body.woz-photo-mode #woz-objective-tracker,
body.woz-photo-mode #woz-quick-heal-pill,
body.woz-photo-mode #woz-touch-rig,
body.woz-photo-mode #woz-battle-touch,
body.woz-photo-mode #woz-onboard-toast,
body.woz-photo-mode #woz-save-pill,
body.woz-photo-mode #woz-float-chips {
  display: none !important;
  opacity: 0 !important;
  pointer-events: none !important;
}
#woz-photo-exit-shield {
  position: fixed;
  inset: 0;
  z-index: 42;
  display: none;
  background: transparent;
  cursor: pointer;
}
body.woz-photo-mode #woz-photo-exit-shield {
  display: block;
}
#woz-photo-hint {
  position: fixed;
  left: 50%;
  bottom: calc(var(--woz-safe-b) + 18px);
  transform: translateX(-50%);
  z-index: 45;
  display: none;
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid rgba(245, 184, 46, 0.55);
  background: rgba(8, 7, 5, 0.84);
  color: var(--woz-bone);
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
  max-width: calc(100vw - 24px);
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.55);
  transition: opacity 420ms ease;
}
body.woz-photo-mode #woz-photo-hint {
  display: block;
  opacity: 1;
}
body.woz-photo-mode #woz-photo-hint.faded {
  opacity: 0;
}
`;
  document.head.appendChild(st);
}

// =========================================================================
// Unified 100%-Escapable Top-Menu Closer (wired to Escape, x buttons, Android Back)
// =========================================================================
export function closeTopMenu() {
  const G = GRef;
  // 0. Photo Mode always exits cleanly on Back / Escape / tap
  if (photoMode) {
    exitPhotoMode();
    return true;
  }
  // 1. Highest priority: DOM text input dialog (askui)
  if (asking()) {
    cancelAsk();
    resetInputLocks();
    return true;
  }
  // 1.5 Collapsible Objective Drawer in explore
  if (objExpanded && G && G.mode === 'explore') {
    setObjectiveExpanded(false);
    sfx('cancel');
    return true;
  }

  // 2. DOM modals (Mood Filters, Controls Settings, Battle Pause)
  if (openModal) {
    closeDomModal();
    return true;
  }
  if (!G) return false;

  // 3. Title sub-overlay
  if (G.mode === 'title' && G.showCtl) {
    G.showCtl = false;
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 4. Pause/Main Menu
  if (G.mode === 'menu') {
    G.menu = null;
    G.mode = 'explore';
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 5. Shop
  if (G.mode === 'shop') {
    G.shop = null;
    G.mode = 'explore';
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 6. Full-screen Atlas Map
  if (G.mode === 'map') {
    G.mode = 'explore';
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 7. GhostByte AI Guide
  if (G.mode === 'ghost') {
    G.mode = (G.ghostbyte && G.ghostbyte.prevMode) || 'explore';
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 8. Hidden Terminal Shell
  if (G.mode === 'terminal') {
    G.closeTerm = 0;
    G.mode = 'explore';
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 9. Cinematics (Intro / Act Cutscenes)
  if (G.mode === 'cine') {
    if (G.skipCine) G.skipCine();
    else {
      G.mode = 'explore';
      if (G.zone) music(G.zone.music);
    }
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 10. Dialogue
  if (G.mode === 'dialog') {
    if (G.closeDialog) G.closeDialog();
    else {
      const prev = G.prevMode === 'battle' && G.B ? 'battle' : 'explore';
      G.D = null;
      G.mode = prev;
    }
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 11. All 95+ Mini panels, Labs, Forge, Ops, Studios, Mini-games
  if (G.mode === 'mini') {
    const prevMini = G.mini;
    try {
      if (prevMini && typeof prevMini.onClose === 'function') {
        prevMini.onClose();
      } else if (prevMini && typeof prevMini.update === 'function') {
        IN.pressed.add('back');
        prevMini.update(0.016);
      }
    } catch (e) {}
    // Safety net: if the mini panel ignored back/pause, force-close cleanly!
    if (G.mode === 'mini' && G.mini === prevMini) {
      if (G.player) G.player.pose = null;
      G.mini = null;
      G.mode = 'explore';
      if (G.zone) music(G.zone.music);
    }
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 12. Ending / Final credits
  if (G.mode === 'ending' || G.mode === 'final') {
    if (G.player) G.player.pose = null;
    G.mode = 'explore';
    if (G.zone) music(G.zone.music);
    sfx('cancel');
    resetInputLocks();
    syncUxShell(G);
    return true;
  }

  // 13. Battle: back out of sub-menu / target, or open Battle Pause sheet
  if (G.mode === 'battle' && G.B) {
    if (G.B.state === 'target') {
      G.B.go('menu');
      sfx('cancel');
      resetInputLocks();
      return true;
    }
    if (G.B.state === 'menu' && G.B.sub) {
      G.B.sub = null;
      G.B.menu = 0;
      sfx('cancel');
      resetInputLocks();
      return true;
    }
    openBattlePauseModal();
    return true;
  }

  return false;
}

function setModal(name) {
  openModal = name;
  IN.modalBlocked = !!name || asking();
  if (name) {
    IN.held.clear();
    IN.pressed.clear();
    IN.clicks.length = 0;
    IN.stick = { x: 0, y: 0, active: false, id: null, ox: 0, oy: 0 };
    IN.camStick = { x: 0, y: 0, active: false, id: null, ox: 0, oy: 0 };
  }
  uiEls.moodModal.classList.toggle('open', name === 'moods');
  uiEls.ctlModal.classList.toggle('open', name === 'controls');
  uiEls.battleModal.classList.toggle('open', name === 'battle_pause');
  if (uiEls.ftModal) uiEls.ftModal.classList.toggle('open', name === 'fast_travel');
  if (uiEls.codexModal) uiEls.codexModal.classList.toggle('open', name === 'codex');
  if (name === 'moods') refreshMoodUI();
  if (name === 'controls') refreshControlsUI();
  if (name === 'battle_pause') refreshBattlePauseUI();
  if (name === 'fast_travel') refreshFastTravelModalUI();
  if (name === 'codex') refreshCodexUI();
  syncUxShell(GRef);
}

export function closeDomModal() {
  if (!openModal) return;
  openModal = null;
  IN.modalBlocked = asking();
  uiEls.moodModal.classList.remove('open');
  uiEls.ctlModal.classList.remove('open');
  uiEls.battleModal.classList.remove('open');
  if (uiEls.ftModal) uiEls.ftModal.classList.remove('open');
  if (uiEls.codexModal) uiEls.codexModal.classList.remove('open');
  sfx('cancel');
  resetInputLocks();
  syncUxShell(GRef);
}

export function openCodexModal(tab = null) {
  if (photoMode) exitPhotoMode();
  if (tab && ['quests', 'bestiary', 'districts'].includes(tab)) codexTab = tab;
  setObjectiveExpanded(false);
  haptic(8);
  sfx('ui_tap');
  setModal('codex');
}

export function isPhotoMode() {
  return photoMode;
}

export function enterPhotoMode() {
  if (openModal) {
    openModal = null;
    IN.modalBlocked = false;
    uiEls.moodModal?.classList.remove('open');
    uiEls.ctlModal?.classList.remove('open');
    uiEls.battleModal?.classList.remove('open');
    uiEls.ftModal?.classList.remove('open');
    uiEls.codexModal?.classList.remove('open');
  }
  if (GRef && GRef.mode === 'menu') {
    GRef.menu = null;
    GRef.mode = 'explore';
  }
  setObjectiveExpanded(false);
  photoMode = true;
  photoEnterMs = performance.now();
  if (GRef) GRef.photoModeClean = true;
  document.body.classList.add('woz-photo-mode');
  if (uiEls.photoHint) {
    uiEls.photoHint.classList.remove('faded');
  }
  if (photoHintTimer) clearTimeout(photoHintTimer);
  photoHintTimer = setTimeout(() => {
    if (uiEls.photoHint) uiEls.photoHint.classList.add('faded');
  }, 2000);
  haptic(10);
  sfx('ui_tap');
  resetInputLocks();
  syncUxShell(GRef);
}

export function exitPhotoMode() {
  if (!photoMode) return;
  photoMode = false;
  if (photoHintTimer) {
    clearTimeout(photoHintTimer);
    photoHintTimer = null;
  }
  if (GRef) GRef.photoModeClean = false;
  document.body.classList.remove('woz-photo-mode');
  if (uiEls.photoHint) uiEls.photoHint.classList.remove('faded');
  haptic(8);
  sfx('ui_tap');
  resetInputLocks();
  syncUxShell(GRef);
}

export function openMoodModal() {
  haptic(8);
  sfx('confirm');
  setModal('moods');
}

export function openControlsModal() {
  haptic(8);
  sfx('confirm');
  setModal('controls');
}

export function openBattlePauseModal() {
  haptic(8);
  sfx('blip');
  setModal('battle_pause');
}

export function openFastTravelModal() {
  setObjectiveExpanded(false);
  haptic(8);
  sfx('confirm');
  setModal('fast_travel');
}

export function showSavePill(label = 'Saved') {
  if (!uiEls.savePill) return;
  uiEls.savePill.textContent = `✓ ${label}`;
  uiEls.savePill.classList.add('visible');
  if (savePillTimer) clearTimeout(savePillTimer);
  savePillTimer = setTimeout(() => {
    if (uiEls.savePill) uiEls.savePill.classList.remove('visible');
  }, 2150);
}

export function pushFeedbackChip(text, kind = 'pickup') {
  if (!uiEls.floatChips || !text) return;
  const chip = document.createElement('div');
  chip.className = `woz-float-chip kind-${kind}`;
  chip.textContent = String(text);
  uiEls.floatChips.appendChild(chip);
  while (uiEls.floatChips.children.length > 4) {
    uiEls.floatChips.firstElementChild.remove();
  }
  setTimeout(() => {
    if (chip.parentNode) chip.remove();
  }, 2000);
}

// =========================================================================
// DOM Construction
// =========================================================================
function buildDOM() {
  injectStyles();

  // 1. Subtle pointer-events:none viewport rim layer strictly below UI chrome
  const moodOv = document.createElement('div');
  moodOv.id = 'woz-mood-overlay';
  moodOv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(moodOv);
  uiEls.moodOv = moodOv;

  // 2. Safe-area Top-Right HUD & Universal Escape Bar
  const topBar = document.createElement('div');
  topBar.id = 'woz-hud-top';
  topBar.setAttribute('role', 'toolbar');
  topBar.setAttribute('aria-label', 'Game quick actions');

  const mkPill = (cls, ico, label, aria, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-pill-btn ' + (cls || '');
    b.setAttribute('aria-label', aria);
    const spIco = document.createElement('span');
    spIco.className = 'woz-ico';
    spIco.textContent = ico;
    const spLbl = document.createElement('span');
    spLbl.className = cls && cls.includes('woz-close-pill') ? 'woz-lbl' : 'woz-lbl woz-lbl-hide-sm';
    spLbl.textContent = label;
    b.append(spIco, spLbl);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      haptic(10);
      onClick();
    });
    return { btn: b, ico: spIco, lbl: spLbl };
  };

  uiEls.btnAudio = mkPill('woz-audio-pill', isAudioMuted() ? '🔇' : '🔊', '', 'Toggle game audio', () => {
    toggleAudio();
    refreshAudioPillUI();
  });
  uiEls.btnAudio.btn.id = 'woz-audio-toggle';
  uiEls.btnAudio.lbl.style.display = 'none';

  uiEls.btnCodex = mkPill('woz-codex-chip', '📖', 'Codex', 'Open Codex and Quest Log', () => openCodexModal());
  uiEls.btnCodex.btn.id = 'woz-codex-btn';

  uiEls.btnMood = mkPill('woz-mood-chip', '◐', 'Crisp', 'Open Graphics Mood Filters', () => openMoodModal());
  uiEls.btnCtl = mkPill('', '⚙', 'Controls', 'Open Controls Settings', () => openControlsModal());
  uiEls.btnMap = mkPill('', '⌖', 'Map', 'Open World Map', () => {
    if (GRef && GRef.hud3) {
      if (GRef.mode === 'menu') GRef.menu = null;
      GRef.hud3.open();
      syncUxShell(GRef);
    }
  });
  uiEls.btnMenu = mkPill('', '☰', 'Menu', 'Open Pause Menu', () => {
    if (GRef && GRef.openMenu) {
      setObjectiveExpanded(false);
      GRef.openMenu(6);
      syncUxShell(GRef);
    }
  });
  uiEls.btnBattlePause = mkPill('', '⏸', 'Pause', 'Open Battle Options', () => openBattlePauseModal());
  uiEls.btnClose = mkPill('woz-close-pill', '×', 'Close', 'Close current menu', () => closeTopMenu());
  uiEls.btnClose.btn.id = 'woz-universal-close';

  topBar.append(
    uiEls.btnAudio.btn,
    uiEls.btnCodex.btn,
    uiEls.btnMood.btn,
    uiEls.btnCtl.btn,
    uiEls.btnMap.btn,
    uiEls.btnMenu.btn,
    uiEls.btnBattlePause.btn,
    uiEls.btnClose.btn
  );
  document.body.appendChild(topBar);
  uiEls.topBar = topBar;

  // 2.5 Top-Left Safe-Area Collapsible Objective & Waypoint Distance Tracker
  const objWrap = document.createElement('div');
  objWrap.id = 'woz-objective-tracker';
  objWrap.setAttribute('aria-label', 'Active Objective Tracker');

  const objPill = document.createElement('button');
  objPill.id = 'woz-obj-pill';
  objPill.type = 'button';
  objPill.setAttribute('aria-expanded', 'false');
  objPill.setAttribute('aria-controls', 'woz-obj-details');

  const objCompass = document.createElement('span');
  objCompass.className = 'woz-obj-compass';
  const objArrow = document.createElement('span');
  objArrow.id = 'woz-obj-arrow';
  objArrow.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 1.5 13 13.5 8 10.6 3 13.5 8 1.5Z"/></svg>';
  objCompass.appendChild(objArrow);

  const objCopy = document.createElement('span');
  objCopy.className = 'woz-obj-copy';
  const objKicker = document.createElement('span');
  objKicker.className = 'woz-obj-kicker';
  objKicker.textContent = 'OBJECTIVE';
  const objMain = document.createElement('span');
  objMain.className = 'woz-obj-main';
  objMain.textContent = 'Explore Relit City';
  objCopy.append(objKicker, objMain);

  const objChev = document.createElement('span');
  objChev.className = 'woz-obj-chev';
  objChev.textContent = '▾';

  objPill.append(objCompass, objCopy, objChev);
  objPill.addEventListener('pointerdown', (e) => e.stopPropagation());
  objPill.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    haptic(8);
    sfx('blip');
    setObjectiveExpanded(!objExpanded);
  });

  const objDetails = document.createElement('div');
  objDetails.id = 'woz-obj-details';
  objDetails.addEventListener('pointerdown', (e) => e.stopPropagation());

  const objDetHead = document.createElement('div');
  objDetHead.className = 'woz-obj-detail-head';
  const objDetTitle = document.createElement('span');
  const objDetDist = document.createElement('span');
  objDetDist.className = 'woz-obj-detail-dist';
  objDetHead.append(objDetTitle, objDetDist);

  const objDetBody = document.createElement('div');
  objDetBody.className = 'woz-obj-detail-body';
  const objDetSub = document.createElement('div');
  objDetSub.className = 'woz-obj-detail-sub';

  const objActRow = document.createElement('div');
  objActRow.className = 'woz-obj-actions';
  const mkObjAct = (label, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-obj-act-btn';
    b.textContent = label;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      haptic(10);
      fn();
    });
    objActRow.appendChild(b);
    return b;
  };
  mkObjAct('⌖ Trail', () => {
    if (GRef && GRef.pulseObjectiveTrail) GRef.pulseObjectiveTrail();
    setObjectiveExpanded(false);
  });
  mkObjAct('⌖ Map', () => {
    setObjectiveExpanded(false);
    if (GRef && GRef.hud3) {
      GRef.hud3.open();
      syncUxShell(GRef);
    }
  });
  const ftBtn = mkObjAct('⚡ Warp', () => {
    openFastTravelModal();
  });
  ftBtn.classList.add('woz-ft-accent');
  mkObjAct('☰ Quests', () => {
    setObjectiveExpanded(false);
    if (GRef && GRef.openMenu) {
      GRef.openMenu(0);
      syncUxShell(GRef);
    }
  });

  const objFtWrap = document.createElement('div');
  objFtWrap.className = 'woz-obj-ft-wrap';
  objFtWrap.id = 'woz-obj-fast-travel';
  const objFtHead = document.createElement('div');
  objFtHead.className = 'woz-obj-ft-head';
  const objFtLabel = document.createElement('span');
  objFtLabel.textContent = '⚡ Fast Travel';
  const objFtCount = document.createElement('span');
  objFtCount.id = 'woz-obj-ft-count';
  objFtCount.textContent = '1 district';
  objFtHead.append(objFtLabel, objFtCount);
  const objFtList = document.createElement('div');
  objFtList.className = 'woz-obj-ft-list';
  objFtList.id = 'woz-obj-ft-list';
  objFtWrap.append(objFtHead, objFtList);

  objDetails.append(objDetHead, objDetBody, objDetSub, objActRow, objFtWrap);
  objWrap.append(objPill, objDetails);
  document.body.appendChild(objWrap);

  uiEls.objWrap = objWrap;
  uiEls.objPill = objPill;
  uiEls.objArrow = objArrow;
  uiEls.objKicker = objKicker;
  uiEls.objMain = objMain;
  uiEls.objDetails = objDetails;
  uiEls.objDetTitle = objDetTitle;
  uiEls.objDetDist = objDetDist;
  uiEls.objDetBody = objDetBody;
  uiEls.objDetSub = objDetSub;
  uiEls.objFtCount = objFtCount;
  uiEls.objFtList = objFtList;

  // 2.55 Emergency Quick-Heal Pill (visible ONLY when active HP < 50% & heal item in inventory)
  const qHeal = document.createElement('button');
  qHeal.id = 'woz-quick-heal-pill';
  qHeal.type = 'button';
  qHeal.setAttribute('aria-label', 'Emergency Quick Heal');
  const qhPlus = document.createElement('span');
  qhPlus.className = 'woz-qh-plus';
  qhPlus.textContent = '+';
  const qhLbl = document.createElement('span');
  qhLbl.className = 'woz-qh-lbl';
  qhLbl.textContent = 'HEAL';
  const qhCount = document.createElement('span');
  qhCount.className = 'woz-qh-count';
  qhCount.textContent = '×1';
  qHeal.append(qhPlus, qhLbl, qhCount);
  qHeal.addEventListener('pointerdown', (e) => e.stopPropagation());
  qHeal.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    haptic(14);
    if (GRef && GRef.quickHeal) {
      GRef.quickHeal();
      syncUxShell(GRef);
    }
  });
  document.body.appendChild(qHeal);
  uiEls.qHeal = qHeal;
  uiEls.qhLbl = qhLbl;
  uiEls.qhCount = qhCount;

  // 2.56 Subtle Non-Blocking Auto-Save Confirmation Pill
  const savePill = document.createElement('div');
  savePill.id = 'woz-save-pill';
  savePill.setAttribute('role', 'status');
  savePill.setAttribute('aria-live', 'polite');
  savePill.textContent = '✓ Saved';
  document.body.appendChild(savePill);
  uiEls.savePill = savePill;

  // 2.57 Floating Combat / XP / Pickup Feedback Chips
  const floatChips = document.createElement('div');
  floatChips.id = 'woz-float-chips';
  floatChips.setAttribute('aria-live', 'polite');
  document.body.appendChild(floatChips);
  uiEls.floatChips = floatChips;

  // 2.6 Non-Blocking Onboarding Hint Toast
  const obToast = document.createElement('div');
  obToast.id = 'woz-onboard-toast';
  obToast.setAttribute('role', 'status');
  obToast.setAttribute('aria-live', 'polite');
  obToast.addEventListener('pointerdown', (e) => e.stopPropagation());
  obToast.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dismissOnboardingHint();
  });
  document.body.appendChild(obToast);
  uiEls.obToast = obToast;

  // 3. Mood Filters Live Drawer Modal
  const moodModal = document.createElement('div');
  moodModal.id = 'woz-mood-modal';
  moodModal.className = 'woz-modal-backdrop woz-sheet-bottom';
  moodModal.setAttribute('role', 'dialog');
  moodModal.setAttribute('aria-modal', 'true');
  moodModal.setAttribute('aria-label', 'Graphics Mood Filters');
  moodModal.addEventListener('pointerdown', (e) => {
    if (e.target === moodModal) {
      e.preventDefault();
      e.stopPropagation();
      closeDomModal();
    }
  });

  const mCard = document.createElement('div');
  mCard.className = 'woz-card';
  mCard.addEventListener('pointerdown', (e) => e.stopPropagation());

  const mHead = document.createElement('div');
  mHead.className = 'woz-card-head';
  const mTitle = document.createElement('div');
  mTitle.className = 'woz-card-title';
  const mTitleTxt = document.createElement('span');
  mTitleTxt.textContent = '◐ Mood Filters';
  const mBadge = document.createElement('span');
  mBadge.className = 'woz-card-sub';
  mBadge.id = 'woz-mood-active-badge';
  mTitle.append(mTitleTxt, mBadge);
  const mHeadActions = document.createElement('div');
  mHeadActions.className = 'woz-head-actions';
  const mPhoto = document.createElement('button');
  mPhoto.type = 'button';
  mPhoto.id = 'woz-mood-photo-btn';
  mPhoto.className = 'woz-x-btn woz-photo-btn-accent';
  mPhoto.textContent = '📸 Photo Mode';
  mPhoto.setAttribute('aria-label', 'Enter full-screen Photo Mode');
  mPhoto.onclick = () => enterPhotoMode();

  const mClose = document.createElement('button');
  mClose.type = 'button';
  mClose.className = 'woz-x-btn';
  mClose.textContent = '× Close';
  mClose.setAttribute('aria-label', 'Close Mood Filters');
  mClose.onclick = () => closeDomModal();
  mHeadActions.append(mPhoto, mClose);
  mHead.append(mTitle, mHeadActions);

  const mBody = document.createElement('div');
  mBody.className = 'woz-card-body';

  const sliderRow = document.createElement('div');
  sliderRow.className = 'woz-slider-row';
  const sLbl = document.createElement('label');
  sLbl.className = 'woz-slider-label';
  sLbl.htmlFor = 'woz-mood-intensity';
  sLbl.textContent = 'Filter Intensity';
  const sRange = document.createElement('input');
  sRange.type = 'range';
  sRange.id = 'woz-mood-intensity';
  sRange.className = 'woz-range';
  sRange.min = '0';
  sRange.max = '100';
  sRange.step = '1';
  const sVal = document.createElement('span');
  sVal.className = 'woz-slider-val';
  sVal.id = 'woz-mood-intensity-val';

  const presetRow = document.createElement('div');
  presetRow.className = 'woz-preset-row';
  [50, 75, 100].forEach((pct) => {
    const pb = document.createElement('button');
    pb.type = 'button';
    pb.className = 'woz-mini-chip';
    pb.textContent = pct + '%';
    pb.onclick = () => {
      haptic(8);
      setMoodIntensity(pct / 100);
      refreshMoodUI();
    };
    presetRow.appendChild(pb);
  });

  sRange.addEventListener('input', () => {
    const pct = Number(sRange.value);
    setMoodIntensity(pct / 100);
    sVal.textContent = pct + '%';
  });
  sliderRow.append(sLbl, sRange, sVal, presetRow);

  const mGrid = document.createElement('div');
  mGrid.className = 'woz-mood-grid';
  const moodCards = {};
  MOOD_FILTERS.forEach((m) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'woz-mood-card';
    btn.dataset.moodId = m.id;
    btn.style.setProperty('--card-accent', m.accent);

    const sw = document.createElement('div');
    sw.className = 'woz-mood-swatch';
    sw.style.background = m.swatch;

    const nm = document.createElement('div');
    nm.className = 'woz-mood-name';
    nm.textContent = m.name;

    const vb = document.createElement('div');
    vb.className = 'woz-mood-vibe';
    vb.textContent = m.vibe;

    btn.append(sw, nm, vb);
    btn.onclick = () => {
      haptic(10);
      sfx('blip');
      setMood(m.id);
      refreshMoodUI();
    };
    moodCards[m.id] = btn;
    mGrid.appendChild(btn);
  });

  mBody.append(sliderRow, mGrid);
  mCard.append(mHead, mBody);
  moodModal.appendChild(mCard);
  document.body.appendChild(moodModal);
  uiEls.moodModal = moodModal;
  uiEls.moodBadge = mBadge;
  uiEls.moodRange = sRange;
  uiEls.moodVal = sVal;
  uiEls.moodCards = moodCards;

  // 4. Controls & Touch Settings Modal
  const ctlModal = document.createElement('div');
  ctlModal.id = 'woz-controls-modal';
  ctlModal.className = 'woz-modal-backdrop';
  ctlModal.setAttribute('role', 'dialog');
  ctlModal.setAttribute('aria-modal', 'true');
  ctlModal.setAttribute('aria-label', 'Controls and Touch Settings');
  ctlModal.addEventListener('pointerdown', (e) => {
    if (e.target === ctlModal) {
      e.preventDefault();
      e.stopPropagation();
      closeDomModal();
    }
  });

  const cCard = document.createElement('div');
  cCard.className = 'woz-card';
  cCard.addEventListener('pointerdown', (e) => e.stopPropagation());

  const cHead = document.createElement('div');
  cHead.className = 'woz-card-head';
  const cTitle = document.createElement('div');
  cTitle.className = 'woz-card-title';
  cTitle.textContent = '⚙ Controls & Touch Settings';
  const cClose = document.createElement('button');
  cClose.type = 'button';
  cClose.className = 'woz-x-btn';
  cClose.textContent = '× Close';
  cClose.setAttribute('aria-label', 'Close Controls Settings');
  cClose.onclick = () => closeDomModal();
  cHead.append(cTitle, cClose);

  const cBody = document.createElement('div');
  cBody.className = 'woz-card-body';

  const cGrid = document.createElement('div');
  cGrid.className = 'woz-ctl-grid';

  // Touch Mode segmented control
  const tmBox = document.createElement('div');
  tmBox.className = 'woz-ctl-item';
  const tmTop = document.createElement('div');
  tmTop.className = 'woz-ctl-top';
  tmTop.textContent = 'On-Screen Touch Controls';
  const tmSeg = document.createElement('div');
  tmSeg.className = 'woz-seg';
  uiEls.touchModeBtns = {};
  [['auto', 'Auto'], ['on', 'Always'], ['off', 'Off']].forEach(([val, lbl]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = lbl;
    b.onclick = () => {
      haptic(8);
      CTL.touchMode = val;
      saveControls();
      refreshControlsUI();
      syncUxShell(GRef);
    };
    uiEls.touchModeBtns[val] = b;
    tmSeg.appendChild(b);
  });
  tmBox.append(tmTop, tmSeg);
  cGrid.appendChild(tmBox);

  // Slider helper
  const mkCtlSlider = (title, key, min, max, step, fmt) => {
    const item = document.createElement('div');
    item.className = 'woz-ctl-item';
    const top = document.createElement('div');
    top.className = 'woz-ctl-top';
    const l = document.createElement('span');
    l.textContent = title;
    const v = document.createElement('span');
    v.className = 'woz-slider-val';
    top.append(l, v);
    const r = document.createElement('input');
    r.type = 'range';
    r.className = 'woz-range';
    r.min = String(min);
    r.max = String(max);
    r.step = String(step);
    r.addEventListener('input', () => {
      CTL[key] = Number(r.value);
      v.textContent = fmt(CTL[key]);
      saveControls();
      applyControlScaleAndLayout();
    });
    item.append(top, r);
    cGrid.appendChild(item);
    return { range: r, val: v, fmt };
  };

  uiEls.ctlSliders = {
    stickSens: mkCtlSlider('Joystick Sensitivity', 'stickSens', 0.5, 2.0, 0.05, (x) => x.toFixed(2) + 'x'),
    lookSens: mkCtlSlider('Look / Aim Sensitivity', 'lookSens', 0.4, 2.5, 0.05, (x) => x.toFixed(2) + 'x'),
    scale: mkCtlSlider('Touch Control Scale', 'scale', 0.75, 1.35, 0.05, (x) => Math.round(x * 100) + '%'),
    stickDeadzone: mkCtlSlider('Thumbstick Deadzone', 'stickDeadzone', 0.05, 0.30, 0.01, (x) => Math.round(x * 100) + '%'),
  };

  // Toggle helper
  const mkCtlToggle = (title, key, onText, offText) => {
    const item = document.createElement('div');
    item.className = 'woz-ctl-item';
    const top = document.createElement('div');
    top.className = 'woz-ctl-top';
    top.textContent = title;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-toggle-btn';
    b.onclick = () => {
      CTL[key] = !CTL[key];
      haptic(10);
      saveControls();
      refreshControlsUI();
      applyControlScaleAndLayout();
      syncUxShell(GRef);
    };
    item.append(top, b);
    cGrid.appendChild(item);
    return { btn: b, onText, offText };
  };

  uiEls.ctlToggles = {
    leftHanded: mkCtlToggle('Handedness Layout', 'leftHanded', 'Left-Handed (Flipped)', 'Right-Handed (Standard)'),
    haptics: mkCtlToggle('Haptic Vibration', 'haptics', 'Vibration ON', 'Vibration OFF'),
    autoHideHints: mkCtlToggle('Control Hints', 'autoHideHints', 'Auto-Hide When Idle', 'Always Visible'),
    invertY: mkCtlToggle('Camera Pitch Y', 'invertY', 'Inverted Y', 'Normal Y'),
  };

  const cFooter = document.createElement('div');
  cFooter.className = 'woz-ctl-footer';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'woz-pill-btn';
  resetBtn.textContent = '↺ Reset Defaults';
  resetBtn.onclick = () => {
    haptic(12);
    resetControls();
    refreshControlsUI();
    applyControlScaleAndLayout();
    syncUxShell(GRef);
  };
  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'woz-pill-btn woz-close-pill';
  doneBtn.textContent = '✓ Save & Resume';
  doneBtn.onclick = () => closeDomModal();
  cFooter.append(resetBtn, doneBtn);

  const kbdRef = document.createElement('div');
  kbdRef.className = 'woz-kbd-ref';
  kbdRef.innerHTML =
    '<b>Touch (Dual Sticks):</b> Left gold stick moves · Right cyan stick pans camera (<b>2× tap CAM</b> centers behind player) · Smart <b>ACT</b> adapts (TALK/OPEN/ENTER/SCAN) · System Back / × closes any menu.<br>' +
    '<b>Desktop:</b> <b>WASD/Arrows</b> Move · <b>Shift</b> Sprint · <b>Space</b> Jump · <b>E</b> Interact · <b>C</b> Dash · <b>Mouse Drag / Q / R</b> Look · <b>H</b> Cycle Mood · <b>M</b> Map · <b>Esc</b> Close / Pause Menu.';

  cBody.append(cGrid, cFooter, kbdRef);
  cCard.append(cHead, cBody);
  ctlModal.appendChild(cCard);
  document.body.appendChild(ctlModal);
  uiEls.ctlModal = ctlModal;

  // 5. Battle Pause Sheet Modal (prevents feeling stuck inside combat)
  const battleModal = document.createElement('div');
  battleModal.id = 'woz-battle-pause-modal';
  battleModal.className = 'woz-modal-backdrop';
  battleModal.setAttribute('role', 'dialog');
  battleModal.setAttribute('aria-modal', 'true');
  battleModal.setAttribute('aria-label', 'Battle Options');
  battleModal.addEventListener('pointerdown', (e) => {
    if (e.target === battleModal) {
      e.preventDefault();
      e.stopPropagation();
      closeDomModal();
    }
  });
  const bCard = document.createElement('div');
  bCard.className = 'woz-card';
  bCard.style.width = 'min(420px, 100%)';
  bCard.addEventListener('pointerdown', (e) => e.stopPropagation());
  const bHead = document.createElement('div');
  bHead.className = 'woz-card-head';
  const bTitle = document.createElement('div');
  bTitle.className = 'woz-card-title';
  bTitle.textContent = '⏸ Battle Options';
  const bClose = document.createElement('button');
  bClose.type = 'button';
  bClose.className = 'woz-x-btn';
  bClose.textContent = '× Resume';
  bClose.onclick = () => closeDomModal();
  bHead.append(bTitle, bClose);
  const bBody = document.createElement('div');
  bBody.className = 'woz-card-body';
  const bStack = document.createElement('div');
  bStack.className = 'woz-action-stack';

  const mkBAct = (cls, left, right, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-big-btn ' + (cls || '');
    const s1 = document.createElement('span');
    s1.textContent = left;
    const s2 = document.createElement('span');
    s2.textContent = right;
    b.append(s1, s2);
    b.onclick = () => { haptic(10); fn(); };
    bStack.appendChild(b);
    return b;
  };
  mkBAct('primary', 'Resume Battle', '↵', () => closeDomModal());
  mkBAct('', '📖 Codex & Bestiary', 'Intel', () => openCodexModal('bestiary'));
  mkBAct('', '◐ Graphics Mood Filters', '8 moods', () => openMoodModal());
  mkBAct('', '⚙ Controls & Touch Settings', 'Tune', () => openControlsModal());
  uiEls.btnBattleFlee = mkBAct('', 'Disconnect / Flee Battle', 'Escape', () => {
    closeDomModal();
    if (GRef && GRef.B && !GRef.B.opts.boss) {
      GRef.B.result = 'run';
      GRef.B.finish();
    }
  });
  mkBAct('danger', 'Quit to Title Screen', 'Title', () => {
    closeDomModal();
    if (GRef) {
      if (GRef.B) { GRef.B.result = 'run'; GRef.B = null; }
      GRef.menu = null;
      GRef.mode = 'title';
      GRef.titleT = 0;
      music('title');
      resetInputLocks();
    }
  });
  bBody.appendChild(bStack);
  bCard.append(bHead, bBody);
  battleModal.appendChild(bCard);
  document.body.appendChild(battleModal);
  uiEls.battleModal = battleModal;

  // 5.5 Sleek Fast Travel District Drawer Modal (100% escapable)
  const ftModal = document.createElement('div');
  ftModal.id = 'woz-fast-travel-modal';
  ftModal.className = 'woz-modal-backdrop woz-sheet-bottom';
  ftModal.setAttribute('role', 'dialog');
  ftModal.setAttribute('aria-modal', 'true');
  ftModal.setAttribute('aria-label', 'Fast Travel Districts');
  ftModal.addEventListener('pointerdown', (e) => {
    if (e.target === ftModal) {
      e.preventDefault();
      e.stopPropagation();
      closeDomModal();
    }
  });

  const ftCard = document.createElement('div');
  ftCard.className = 'woz-card';
  ftCard.addEventListener('pointerdown', (e) => e.stopPropagation());

  const ftHead = document.createElement('div');
  ftHead.className = 'woz-card-head';
  const ftTitle = document.createElement('div');
  ftTitle.className = 'woz-card-title';
  const ftTitleTxt = document.createElement('span');
  ftTitleTxt.textContent = '⚡ Fast Travel';
  const ftBadge = document.createElement('span');
  ftBadge.className = 'woz-card-sub';
  ftBadge.id = 'woz-ft-modal-badge';
  ftBadge.textContent = 'Discovered';
  ftTitle.append(ftTitleTxt, ftBadge);
  const ftClose = document.createElement('button');
  ftClose.type = 'button';
  ftClose.className = 'woz-x-btn';
  ftClose.textContent = '× Close';
  ftClose.setAttribute('aria-label', 'Close Fast Travel');
  ftClose.onclick = () => closeDomModal();
  ftHead.append(ftTitle, ftClose);

  const ftBody = document.createElement('div');
  ftBody.className = 'woz-card-body';
  const ftGrid = document.createElement('div');
  ftGrid.className = 'woz-ft-grid';
  ftGrid.id = 'woz-ft-modal-grid';

  const ftFoot = document.createElement('div');
  ftFoot.className = 'woz-ctl-footer';
  const ftAtlasBtn = document.createElement('button');
  ftAtlasBtn.type = 'button';
  ftAtlasBtn.className = 'woz-pill-btn';
  ftAtlasBtn.textContent = '⌖ Full World Map';
  ftAtlasBtn.onclick = () => {
    closeDomModal();
    if (GRef && GRef.hud3) {
      GRef.hud3.open();
      syncUxShell(GRef);
    }
  };
  const ftDoneBtn = document.createElement('button');
  ftDoneBtn.type = 'button';
  ftDoneBtn.className = 'woz-pill-btn woz-close-pill';
  ftDoneBtn.textContent = '× Resume';
  ftDoneBtn.onclick = () => closeDomModal();
  ftFoot.append(ftAtlasBtn, ftDoneBtn);

  ftBody.append(ftGrid, ftFoot);
  ftCard.append(ftHead, ftBody);
  ftModal.appendChild(ftCard);
  document.body.appendChild(ftModal);
  uiEls.ftModal = ftModal;
  uiEls.ftBadge = ftBadge;
  uiEls.ftGrid = ftGrid;

  // 5.75 100%-Escapable Codex & Quest Log Drawer (Quests · Bestiary · Districts)
  const codexModal = document.createElement('div');
  codexModal.id = 'woz-codex-modal';
  codexModal.className = 'woz-modal-backdrop';
  codexModal.setAttribute('role', 'dialog');
  codexModal.setAttribute('aria-modal', 'true');
  codexModal.setAttribute('aria-label', 'Codex and Quest Log');
  codexModal.addEventListener('pointerdown', (e) => {
    if (e.target === codexModal) {
      e.preventDefault();
      e.stopPropagation();
      closeDomModal();
    }
  });

  const cxCard = document.createElement('div');
  cxCard.className = 'woz-card';
  cxCard.addEventListener('pointerdown', (e) => e.stopPropagation());

  const cxHead = document.createElement('div');
  cxHead.className = 'woz-card-head';
  const cxTitle = document.createElement('div');
  cxTitle.className = 'woz-card-title';
  const cxTitleTxt = document.createElement('span');
  cxTitleTxt.textContent = '📖 Codex';
  const cxBadge = document.createElement('span');
  cxBadge.className = 'woz-card-sub';
  cxBadge.id = 'woz-codex-badge';
  cxBadge.textContent = 'Quests · Bestiary · Districts';
  cxTitle.append(cxTitleTxt, cxBadge);

  const cxClose = document.createElement('button');
  cxClose.type = 'button';
  cxClose.className = 'woz-x-btn';
  cxClose.textContent = '× Close';
  cxClose.setAttribute('aria-label', 'Close Codex');
  cxClose.onclick = () => closeDomModal();
  cxHead.append(cxTitle, cxClose);

  const cxBody = document.createElement('div');
  cxBody.className = 'woz-card-body';

  const cxTabs = document.createElement('div');
  cxTabs.className = 'woz-codex-tabs';
  cxTabs.setAttribute('role', 'tablist');
  uiEls.codexTabs = {};
  [
    ['quests', 'Quests'],
    ['bestiary', 'Bestiary'],
    ['districts', 'Districts'],
  ].forEach(([id, label]) => {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'woz-codex-tab';
    tb.setAttribute('role', 'tab');
    tb.dataset.codexTab = id;
    tb.textContent = label;
    tb.onclick = () => {
      codexTab = id;
      haptic(8);
      sfx('ui_tap');
      refreshCodexUI();
    };
    uiEls.codexTabs[id] = tb;
    cxTabs.appendChild(tb);
  });

  const cxContent = document.createElement('div');
  cxContent.id = 'woz-codex-content';

  cxBody.append(cxTabs, cxContent);
  cxCard.append(cxHead, cxBody);
  codexModal.appendChild(cxCard);
  document.body.appendChild(codexModal);
  uiEls.codexModal = codexModal;
  uiEls.codexBadge = cxBadge;
  uiEls.codexContent = cxContent;

  // 5.8 Full-Screen Photo Mode Exit Shield & Subtle 2s Auto-Fade Hint
  const photoShield = document.createElement('div');
  photoShield.id = 'woz-photo-exit-shield';
  photoShield.setAttribute('aria-label', 'Tap anywhere to exit Photo Mode');
  photoShield.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (performance.now() - photoEnterMs < 260) return;
    exitPhotoMode();
  });
  document.body.appendChild(photoShield);
  uiEls.photoShield = photoShield;

  const photoHint = document.createElement('div');
  photoHint.id = 'woz-photo-hint';
  photoHint.setAttribute('role', 'status');
  photoHint.textContent = 'Tap anywhere or press Back to exit Photo Mode';
  document.body.appendChild(photoHint);
  uiEls.photoHint = photoHint;

  // 6. Ergonomic Multi-Touch Rig
  buildTouchRig();
}

function buildTouchRig() {
  const rig = document.createElement('div');
  rig.id = 'woz-touch-rig';

  // Dual Floating Virtual Thumbsticks (Left = MOVE gold, Right = CAM cyan; both mirror in left-handed mode)
  const makeVirtualStick = ({ zoneId, ringCls, tagText, isCam }) => {
    const zone = document.createElement('div');
    zone.id = zoneId;
    const ring = document.createElement('div');
    ring.className = 'woz-stick-ring' + (ringCls ? ' ' + ringCls : '');
    const knob = document.createElement('div');
    knob.className = 'woz-stick-knob';
    const tag = document.createElement('span');
    tag.className = 'woz-stick-tag';
    tag.textContent = tagText;
    ring.append(knob, tag);
    zone.appendChild(ring);
    rig.appendChild(zone);

    const restPos = () => {
      const narrow = window.innerWidth <= 520;
      const padX = Math.max(narrow ? 64 : 78, (narrow ? 68 : 84) * CTL.scale);
      const padY = Math.max(76, 82 * CTL.scale);
      const onRight = isCam ? !CTL.leftHanded : !!CTL.leftHanded;
      return {
        x: onRight ? window.innerWidth - padX : padX,
        y: window.innerHeight - padY,
      };
    };

    const placeRing = (cx, cy, kx, ky) => {
      ring.style.left = Math.round(cx) + 'px';
      ring.style.top = Math.round(cy) + 'px';
      knob.style.transform = `translate3d(${Math.round(kx)}px, ${Math.round(ky)}px, 0)`;
    };

    let pid = null;
    let originX = 0;
    let originY = 0;
    let downAt = 0;
    let maxMove = 0;
    let lastTapAt = 0;
    let flashTimer = null;

    const triggerCamRecenter = () => {
      if (!GRef || !GRef.recenterCam) return;
      GRef.recenterCam();
      haptic(14);
      sfx('blip');
      ring.classList.add('recenter-flash');
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => ring.classList.remove('recenter-flash'), 260);
    };

    const updateRest = () => {
      if (pid === null) {
        const rp = restPos();
        placeRing(rp.x, rp.y, 0, 0);
        ring.classList.remove('active', 'sprinting');
      }
    };

    const release = (releasedPid, isCleanUp = false) => {
      if (pid !== null && (releasedPid === undefined || releasedPid === pid)) {
        const now = performance.now();
        const wasQuickTap = isCam && isCleanUp && maxMove < 16 && (now - downAt) < 260;
        pid = null;
        const empty = { x: 0, y: 0, active: false, id: null, ox: 0, oy: 0 };
        if (isCam) IN.camStick = empty;
        else IN.stick = empty;
        updateRest();
        if (wasQuickTap) {
          if (lastTapAt && (downAt - lastTapAt) < 280) {
            lastTapAt = 0;
            triggerCamRecenter();
          } else {
            lastTapAt = now;
          }
        } else if (isCam && maxMove >= 16) {
          lastTapAt = 0;
        }
      }
    };

    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (IN.modalBlocked || pid !== null) return;
      IN.touch = true;
      IN.lastUse = performance.now();
      pid = e.pointerId;
      downAt = performance.now();
      maxMove = 0;
      if (objExpanded) setObjectiveExpanded(false);
      try { zone.setPointerCapture(e.pointerId); } catch (_) {}
      const r = 55 * CTL.scale;
      originX = Math.max(r + 8, Math.min(window.innerWidth - r - 8, e.clientX));
      originY = Math.max(r + 68, Math.min(window.innerHeight - r - 18, e.clientY));
      const st = { x: 0, y: 0, active: true, id: e.pointerId, ox: originX, oy: originY };
      if (isCam) IN.camStick = st;
      else IN.stick = st;
      ring.classList.add('active');
      placeRing(originX, originY, 0, 0);
      haptic(6);
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      e.preventDefault();
      e.stopPropagation();
      const maxR = 44 * CTL.scale;
      let dx = e.clientX - originX;
      let dy = e.clientY - originY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxMove) maxMove = dist;
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      const nx = dx / maxR;
      const ny = dy / maxR;
      if (isCam) {
        IN.camStick.x = nx;
        IN.camStick.y = ny;
      } else {
        IN.stick.x = nx;
        IN.stick.y = ny;
        ring.classList.toggle('sprinting', Math.hypot(nx, ny) > 0.9);
      }
      IN.lastUse = performance.now();
      placeRing(originX, originY, dx, dy);
    });

    zone.addEventListener('pointerup', (e) => { e.stopPropagation(); release(e.pointerId, true); });
    zone.addEventListener('pointercancel', (e) => { e.stopPropagation(); release(e.pointerId, false); });
    zone.addEventListener('lostpointercapture', (e) => release(e.pointerId, false));
    return { ring, updateRest, release, triggerCamRecenter };
  };

  const moveStick = makeVirtualStick({
    zoneId: 'woz-stick-zone',
    ringCls: 'woz-move-ring',
    tagText: 'MOVE',
    isCam: false,
  });
  const camStick = makeVirtualStick({
    zoneId: 'woz-cam-stick-zone',
    ringCls: 'woz-cam-ring',
    tagText: 'CAM',
    isCam: true,
  });
  const ring = moveStick.ring;
  const updateStickRest = () => { moveStick.updateRest(); camStick.updateRest(); };
  const releaseStick = (pid) => { moveStick.release(pid); camStick.release(pid); };
  addEventListener('resize', updateStickRest);

  // Thumb-Arc Action Cluster
  const arc = document.createElement('div');
  arc.id = 'woz-arc-cluster';

  const mkTouchBtn = (cls, sym, sub, onDown, onUp) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-t-btn ' + cls;
    b.setAttribute('aria-label', sub);
    const s1 = document.createElement('span');
    s1.className = 'woz-t-ico';
    s1.textContent = sym;
    const s2 = document.createElement('span');
    s2.className = 'woz-t-sub';
    s2.textContent = sub;
    b.append(s1, s2);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      IN.touch = true;
      IN.lastUse = performance.now();
      b.classList.add('pressed');
      haptic(12);
      onDown(b);
    });
    const end = (e) => {
      e.stopPropagation();
      b.classList.remove('pressed');
      if (onUp) onUp(b);
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('pointerleave', end);
    arc.appendChild(b);
    return { btn: b, ico: s1, sub: s2 };
  };

  const actParts = mkTouchBtn('woz-t-act', 'A', 'ACT', () => {
    press('confirm');
    IN.held.add('confirm');
  }, () => {
    IN.held.delete('confirm');
  });
  uiEls.tAct = actParts.btn;
  uiEls.tActIco = actParts.ico;
  uiEls.tActSub = actParts.sub;
  uiEls.tAct.dataset.actMode = 'idle';
  uiEls.tJump = mkTouchBtn('woz-t-jump', '▲', 'JUMP', () => {
    press('jump');
    IN.held.add('jump');
  }, () => {
    IN.held.delete('jump');
  }).btn;
  uiEls.tDash = mkTouchBtn('woz-t-dash', '⚡', 'DASH', () => {
    press('dash');
  }).btn;
  uiEls.tRun = mkTouchBtn('woz-t-run', '»', 'RUN', (b) => {
    IN.toggleRun = !IN.toggleRun;
    b.classList.toggle('active', IN.toggleRun);
    if (IN.toggleRun) IN.held.add('run');
    else if (!IN.kbRun) IN.held.delete('run');
  }).btn;

  rig.appendChild(arc);
  document.body.appendChild(rig);

  // Battle rhythm/parry compact touch triggers
  const bTouch = document.createElement('div');
  bTouch.id = 'woz-battle-touch';
  const mkBT = (cls, sym, sub, act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-t-btn ' + cls;
    const s1 = document.createElement('span'); s1.textContent = sym;
    const s2 = document.createElement('span'); s2.className = 'woz-t-sub'; s2.textContent = sub;
    b.append(s1, s2);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      haptic(14);
      press(act);
    });
    bTouch.appendChild(b);
    return b;
  };
  mkBT('woz-t-dash', '⚡', 'DODGE', 'dash');
  mkBT('woz-t-act', 'A', 'HIT', 'confirm');
  document.body.appendChild(bTouch);

  uiEls.touchRig = rig;
  uiEls.stickRing = ring;
  uiEls.camRing = camStick.ring;
  uiEls.triggerCamRecenter = camStick.triggerCamRecenter;
  uiEls.updateStickRest = updateStickRest;
  uiEls.releaseStick = releaseStick;
  uiEls.battleTouch = bTouch;
  updateStickRest();
}

function setObjectiveExpanded(next) {
  objExpanded = !!next;
  if (uiEls.objWrap) uiEls.objWrap.classList.toggle('expanded', objExpanded);
  if (uiEls.objPill) uiEls.objPill.setAttribute('aria-expanded', objExpanded ? 'true' : 'false');
}

export function showOnboardingHint(force = false) {
  if (!uiEls.obToast) return;
  if (onboardShown && !force) return;
  onboardShown = true;
  onboardVisible = true;
  const touch = isTouchActive();
  uiEls.obToast.innerHTML = touch
    ? '<span><b>MOVE</b> left stick · <span class="woz-ob-cyan">CAM</span> right stick (2× tap centers) · Follow gold trail</span><span class="woz-ob-x" aria-hidden="true">×</span>'
    : '<span><b>WASD</b> Move · <b>Drag/Q/R</b> Look · <b>E</b> Interact · Tap top-left objective for trail &amp; map</span><span class="woz-ob-x" aria-hidden="true">×</span>';
  uiEls.obToast.classList.add('visible');
  if (onboardTimer) clearTimeout(onboardTimer);
  onboardTimer = setTimeout(() => dismissOnboardingHint(), 6800);
}

export function dismissOnboardingHint() {
  onboardVisible = false;
  if (onboardTimer) {
    clearTimeout(onboardTimer);
    onboardTimer = null;
  }
  if (uiEls.obToast) uiEls.obToast.classList.remove('visible');
}

function getDiscoveredDistricts(G) {
  if (!G || !G.Z) return [];
  return Object.keys(G.Z)
    .filter((z) => {
      const Z = G.Z[z];
      if (!Z) return false;
      if (Z.secret && !(G.flags && G.flags['seen_' + z])) return false;
      if (z === 'relay' && G.isFlag && !G.isFlag('gate_open') && z !== G.zoneId) return false;
      return z === 'hub' || z === G.zoneId || Boolean(G.flags && G.flags['seen_' + z]);
    })
    .map((z) => ({
      id: z,
      name: G.Z[z].name || z,
      lvl: G.Z[z].lvl || 1,
      explored: G.hud3 && G.hud3.explored ? Math.round(G.hud3.explored(z) * 100) : 0,
      here: z === G.zoneId,
    }));
}

function warpToDistrict(zoneId) {
  if (!GRef || !zoneId || zoneId === GRef.zoneId) return;
  setObjectiveExpanded(false);
  if (openModal) closeDomModal();
  if (GRef.menu) GRef.menu = null;
  GRef.mode = 'explore';
  if (GRef.travelTo) GRef.travelTo(zoneId);
  haptic(12);
  sfx('warp');
  const nm = (GRef.Z && GRef.Z[zoneId] && GRef.Z[zoneId].name) || zoneId;
  pushFeedbackChip(`⚡ Warp → ${nm}`, 'pickup');
  syncUxShell(GRef);
}

function refreshFastTravelModalUI() {
  if (!uiEls.ftGrid || !GRef) return;
  const list = getDiscoveredDistricts(GRef);
  if (uiEls.ftBadge) uiEls.ftBadge.textContent = `${list.length} discovered`;
  uiEls.ftGrid.innerHTML = '';
  list.forEach((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-ft-row-btn' + (d.here ? ' is-here' : '');
    b.disabled = d.here;
    const left = document.createElement('div');
    const nm = document.createElement('div');
    nm.textContent = d.name;
    const meta = document.createElement('div');
    meta.className = 'woz-ft-row-meta';
    meta.textContent = `LV ${d.lvl} · ${d.explored}% mapped`;
    left.append(nm, meta);
    const tag = document.createElement('span');
    tag.className = 'woz-ft-row-tag';
    tag.textContent = d.here ? 'HERE' : '⚡ WARP';
    b.append(left, tag);
    if (!d.here) {
      b.onclick = () => warpToDistrict(d.id);
    }
    uiEls.ftGrid.appendChild(b);
  });
}

function syncObjectiveFastTravel(G) {
  if (!uiEls.objFtList || !G) return;
  const list = getDiscoveredDistricts(G);
  const sig = list.map((d) => `${d.id}:${d.here ? 1 : 0}`).join(',');
  if (sig === lastFtSig) return;
  lastFtSig = sig;
  if (uiEls.objFtCount) {
    uiEls.objFtCount.textContent = `${list.length} district${list.length === 1 ? '' : 's'}`;
  }
  uiEls.objFtList.innerHTML = '';
  list.forEach((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'woz-obj-ft-chip' + (d.here ? ' is-here' : '');
    b.disabled = d.here;
    const sp1 = document.createElement('span');
    sp1.textContent = d.name;
    const sp2 = document.createElement('span');
    sp2.className = 'woz-ft-lv';
    sp2.textContent = d.here ? 'HERE' : `lv${d.lvl}`;
    b.append(sp1, sp2);
    if (!d.here) {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        warpToDistrict(d.id);
      });
    }
    uiEls.objFtList.appendChild(b);
  });
}

function syncQuickHealPill(G, showExplore) {
  if (!uiEls.qHeal || !G) return;
  const info = showExplore && G.getQuickHealInfo ? G.getQuickHealInfo() : null;
  const show = Boolean(info && info.needed && info.itemKey && info.count > 0);
  const sig = show ? `1|${info.targetId}|${info.hpPct}|${info.count}|${Math.round(G.hudLeftBottomY || 140)}|${window.innerHeight}|${window.innerWidth}` : '0';
  if (sig === lastHealSig) return;
  lastHealSig = sig;

  uiEls.qHeal.classList.toggle('visible', show);
  if (!show) return;

  if (uiEls.qhLbl) {
    uiEls.qhLbl.textContent = `HEAL ${info.hpPct}%`;
  }
  if (uiEls.qhCount) {
    uiEls.qhCount.textContent = `×${info.count}`;
  }
  uiEls.qHeal.setAttribute('aria-label', `Quick heal ${info.targetName} with ${info.itemName} (${info.count} left)`);

  // Tuck cleanly beneath the left status cards without overlapping Objective Pill or bottom MOVE stick
  const scr = document.getElementById('screen');
  if (scr) {
    const r = scr.getBoundingClientRect();
    const scaleY = r.height / 540;
    const desiredTop = Math.round(r.top + (G.hudLeftBottomY || 140) * scaleY + 4);
    const minTop = window.innerWidth <= 560 ? 112 : 76;
    const maxTop = Math.max(minTop, window.innerHeight - 196);
    const clampedTop = Math.max(minTop, Math.min(maxTop, desiredTop));
    uiEls.qHeal.style.top = `${clampedTop}px`;
  }
}

function syncObjectiveTracker(G, showObj) {
  if (!uiEls.objWrap) return;
  uiEls.objWrap.classList.toggle('visible', showObj);
  if (!showObj) {
    if (objExpanded) setObjectiveExpanded(false);
    return;
  }
  syncObjectiveFastTravel(G);
  const info = G.getObjectiveSummary ? G.getObjectiveSummary() : null;
  if (!info) return;
  const rotSnap = info.hasTarget ? Math.round((info.relDeg || 0) / 4) * 4 : 0;
  const sig = `${info.actLabel}|${info.title}|${info.actionShort}|${info.actionFull}|${info.dist ?? ''}|${info.cardinal || ''}|${rotSnap}|${info.crossZone ? 1 : 0}|${info.targetZone || ''}|${info.hasTarget ? 1 : 0}`;
  if (sig === lastObjSig) return;
  lastObjSig = sig;

  uiEls.objKicker.textContent = `${info.actLabel} · ${info.title}`;
  if (info.hasTarget && typeof info.dist === 'number') {
    uiEls.objMain.innerHTML = '';
    const tNode = document.createTextNode(info.actionShort + ' · ');
    const dSpan = document.createElement('span');
    dSpan.className = 'woz-obj-dist';
    dSpan.textContent = `${info.dist}m ${info.cardinal || ''}`.trim();
    uiEls.objMain.append(tNode, dSpan);
    uiEls.objArrow.style.transform = `rotate(${rotSnap}deg)`;
    uiEls.objArrow.style.opacity = '1';
    uiEls.objDetDist.textContent = `${info.dist}m ${info.cardinal || ''}`.trim();
    uiEls.objDetDist.style.display = 'inline-block';
  } else {
    uiEls.objMain.textContent = info.actionShort;
    uiEls.objArrow.style.transform = 'rotate(0deg)';
    uiEls.objArrow.style.opacity = '0.55';
    uiEls.objDetDist.style.display = 'none';
  }
  uiEls.objDetTitle.textContent = `${info.actLabel} · ${info.title}`;
  uiEls.objDetBody.textContent = info.actionFull || info.actionShort;
  if (info.crossZone && info.targetZone) {
    uiEls.objDetSub.textContent = `Zone: ${info.zoneName} → Follow gold trail to ${info.targetZone} portal.`;
  } else if (info.waypointActive && info.kind === 'waypoint') {
    uiEls.objDetSub.textContent = `Custom map waypoint active in ${info.targetZone || info.zoneName}.`;
  } else {
    uiEls.objDetSub.textContent = `District: ${info.zoneName || 'Relit City'} · Tap Pulse Trail for 3D guide.`;
  }
}

function syncSmartActButton(G, showRig) {
  if (!uiEls.tAct) return;
  const info = showRig ? classifyInteract(G.interact) : classifyInteract(null);
  const sig = `${info.mode}|${info.label}|${info.active ? 1 : 0}`;
  if (sig === lastActSig) return;
  lastActSig = sig;

  uiEls.tAct.dataset.actMode = info.mode;
  uiEls.tAct.setAttribute('aria-label', info.aria);
  uiEls.tAct.classList.toggle('context-ready', !!info.active);
  if (uiEls.tActIco) {
    const svg = ACT_SVGS[info.mode] || ACT_SVGS.idle;
    if (svg.startsWith('<svg')) uiEls.tActIco.innerHTML = svg;
    else uiEls.tActIco.textContent = svg;
  }
  if (uiEls.tActSub) {
    uiEls.tActSub.textContent = info.label;
  }
}

function applyControlScaleAndLayout() {
  document.documentElement.style.setProperty('--woz-ctl-scale', String(CTL.scale));
  if (uiEls.touchRig) {
    uiEls.touchRig.classList.toggle('left-handed', !!CTL.leftHanded);
  }
  if (uiEls.updateStickRest) uiEls.updateStickRest();
}

function refreshMoodUI() {
  const st = getMoodState();
  const pct = Math.round(st.intensity * 100);
  if (uiEls.moodBadge) uiEls.moodBadge.textContent = `${st.name} · ${pct}%`;
  if (uiEls.moodRange) uiEls.moodRange.value = String(pct);
  if (uiEls.moodVal) uiEls.moodVal.textContent = pct + '%';
  if (uiEls.btnMood) {
    uiEls.btnMood.lbl.textContent = st.short;
    uiEls.btnMood.btn.style.borderColor = st.accent;
  }
  if (uiEls.moodCards) {
    Object.entries(uiEls.moodCards).forEach(([id, el]) => {
      el.classList.toggle('active', id === st.id);
    });
  }
}

function refreshControlsUI() {
  if (!uiEls.touchModeBtns) return;
  Object.entries(uiEls.touchModeBtns).forEach(([val, b]) => {
    b.classList.toggle('active', CTL.touchMode === val);
  });
  Object.entries(uiEls.ctlSliders).forEach(([k, o]) => {
    o.range.value = String(CTL[k]);
    o.val.textContent = o.fmt(CTL[k]);
  });
  Object.entries(uiEls.ctlToggles).forEach(([k, o]) => {
    const on = !!CTL[k];
    o.btn.classList.toggle('active', on);
    o.btn.textContent = on ? o.onText : o.offText;
  });
}

function refreshAudioPillUI() {
  if (!uiEls.btnAudio) return;
  const muted = isAudioMuted();
  uiEls.btnAudio.ico.textContent = muted ? '🔇' : '🔊';
  uiEls.btnAudio.btn.classList.toggle('muted', muted);
  uiEls.btnAudio.btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  uiEls.btnAudio.btn.setAttribute('aria-label', muted ? 'Unmute game audio' : 'Mute game audio');
}

function getEncounteredEnemiesSet(G) {
  const seen = new Set();
  if (!G) return seen;
  const flags = G.flags || {};
  Object.keys(ENEMIES).forEach((id) => {
    if (flags['seen_enemy_' + id] || flags['kill_' + id] || (G.achGot && G.achGot['boss_' + id])) {
      seen.add(id);
    }
  });
  if (G.B && Array.isArray(G.B.enemies)) {
    G.B.enemies.forEach((e) => { if (e && e.type) seen.add(e.type); });
  }
  if (G.defeated && typeof G.defeated.forEach === 'function') {
    SPAWNS.forEach((sp) => {
      if (G.defeated.has(sp.id) && Array.isArray(sp.group)) {
        sp.group.forEach((t) => seen.add(t));
      }
    });
  }
  // Register non-boss local scouts in discovered districts so Bestiary reflects local telemetry immediately
  SPAWNS.forEach((sp) => {
    if (sp.zone === 'hub' || sp.zone === G.zoneId || flags['seen_' + sp.zone]) {
      (sp.group || []).forEach((t) => {
        if (ENEMIES[t] && !ENEMIES[t].boss) seen.add(t);
      });
    }
  });
  return seen;
}

function refreshCodexUI() {
  if (!uiEls.codexContent || !GRef) return;
  const G = GRef;
  Object.entries(uiEls.codexTabs || {}).forEach(([id, btn]) => {
    const act = id === codexTab;
    btn.classList.toggle('active', act);
    btn.setAttribute('aria-selected', act ? 'true' : 'false');
  });

  const body = uiEls.codexContent;
  body.innerHTML = '';

  if (codexTab === 'quests') {
    const allKeys = Object.keys(G.quests || {});
    const activeKeys = allKeys.filter((k) => QUESTS[k] && !G.quests[k].done);
    const doneKeys = allKeys.filter((k) => QUESTS[k] && G.quests[k].done);
    const pending = G.Q && G.Q.pending ? G.Q.pending() : null;

    if (uiEls.codexBadge) uiEls.codexBadge.textContent = `${activeKeys.length} active · ${doneKeys.length} done`;

    const sum = document.createElement('div');
    sum.className = 'woz-codex-summary';
    sum.textContent = `Active Quests: ${activeKeys.length}  ·  Completed: ${doneKeys.length}`;
    body.appendChild(sum);

    const list = document.createElement('div');
    list.className = 'woz-codex-list';

    const appendQuestCard = (k, stateKind, customStep = '') => {
      const qDef = QUESTS[k];
      if (!qDef) return;
      const card = document.createElement('div');
      card.className = 'woz-codex-card' + (stateKind === 'done' ? ' is-done' : '');

      const head = document.createElement('div');
      head.className = 'woz-codex-card-head';
      const title = document.createElement('div');
      title.className = 'woz-codex-card-title';
      title.textContent = qDef.title;
      const tag = document.createElement('span');
      tag.className = 'woz-codex-tag' + (stateKind === 'done' ? ' is-done' : '');
      tag.textContent = stateKind === 'done' ? '✓ DONE' : (stateKind === 'pending' ? 'AVAILABLE' : (qDef.side ? 'SIDE' : 'ACTIVE'));
      head.append(title, tag);

      const desc = document.createElement('div');
      desc.className = 'woz-codex-desc';
      if (stateKind === 'done') {
        desc.textContent = qDef.steps[qDef.steps.length - 1] || 'Mission complete.';
      } else if (customStep) {
        desc.textContent = customStep;
      } else {
        desc.textContent = (G.stepText && G.stepText(k)) || qDef.steps[0] || '';
      }

      card.append(head, desc);

      if (stateKind === 'active') {
        const foot = document.createElement('div');
        foot.className = 'woz-codex-card-foot';
        const actLabel = document.createElement('span');
        actLabel.className = 'woz-codex-desc';
        actLabel.textContent = qDef.act ? `Act ${['', 'I', 'II', 'III', 'IV', 'V', 'VI'][qDef.act] || qDef.act}` : 'Campaign';
        const trackBtn = document.createElement('button');
        trackBtn.type = 'button';
        trackBtn.className = 'woz-mini-chip';
        const isPinned = G.pinnedQuest === k;
        trackBtn.textContent = isPinned ? '⌖ Tracked' : '⌖ Track';
        trackBtn.onclick = () => {
          G.pinnedQuest = k;
          G.trailOn = true;
          G.scanT = Math.max(G.scanT || 0, 3);
          haptic(10);
          sfx('ui_tap');
          pushFeedbackChip(`⌖ Tracking: ${qDef.title}`, 'pickup');
          refreshCodexUI();
        };
        foot.append(actLabel, trackBtn);
        card.appendChild(foot);
      }
      list.appendChild(card);
    };

    activeKeys.forEach((k) => appendQuestCard(k, 'active'));
    if (pending && pending.k && !G.quests[pending.k]) {
      appendQuestCard(pending.k, 'pending', pending.text);
    }
    doneKeys.forEach((k) => appendQuestCard(k, 'done'));

    if (!list.children.length) {
      const empty = document.createElement('div');
      empty.className = 'woz-codex-desc';
      empty.textContent = 'Talk to Vigil in Relit City plaza to begin the campaign.';
      body.appendChild(empty);
    } else {
      body.appendChild(list);
    }
    return;
  }

  if (codexTab === 'bestiary') {
    const seen = getEncounteredEnemiesSet(G);
    const enemyEntries = Object.entries(ENEMIES);
    const seenCount = enemyEntries.filter(([id]) => seen.has(id)).length;

    if (uiEls.codexBadge) uiEls.codexBadge.textContent = `${seenCount} / ${enemyEntries.length} logged`;

    const sum = document.createElement('div');
    sum.className = 'woz-codex-summary';
    sum.textContent = `Hostile Bestiary: ${seenCount} / ${enemyEntries.length} encountered`;
    body.appendChild(sum);

    const track = document.createElement('div');
    track.className = 'woz-progress-track';
    const fill = document.createElement('div');
    fill.className = 'woz-progress-fill';
    fill.style.width = `${Math.round((seenCount / Math.max(1, enemyEntries.length)) * 100)}%`;
    track.appendChild(fill);
    body.appendChild(track);

    const list = document.createElement('div');
    list.className = 'woz-codex-list';
    const sorted = enemyEntries.sort(([a], [b]) => (seen.has(b) ? 1 : 0) - (seen.has(a) ? 1 : 0));

    sorted.forEach(([id, E]) => {
      const unlocked = seen.has(id);
      const card = document.createElement('div');
      card.className = 'woz-codex-card' + (unlocked ? '' : ' is-locked');

      const head = document.createElement('div');
      head.className = 'woz-codex-card-head';
      const title = document.createElement('div');
      title.className = 'woz-codex-card-title';
      title.textContent = unlocked ? E.name : '??? (Unscanned Hostile)';
      const tag = document.createElement('span');
      tag.className = 'woz-codex-tag' + (E.boss ? ' is-boss' : '');
      tag.textContent = E.boss ? 'BOSS' : (E.voice ? 'VOICE' : 'HOSTILE');
      head.append(title, tag);
      card.appendChild(head);

      if (unlocked) {
        const stats = document.createElement('div');
        stats.className = 'woz-bestiary-stats';
        const mkStat = (txt, cls = '') => {
          const sp = document.createElement('span');
          sp.className = 'woz-stat-chip ' + cls;
          sp.textContent = txt;
          stats.appendChild(sp);
        };
        mkStat(`HP ${E.hp}`);
        mkStat(`ATK ${E.atk}`);
        mkStat(`DEF ${E.def}`);
        mkStat(`SPD ${E.spd}`);
        mkStat(`${E.xp} XP`);
        const weak = ENEMY_WEAK[id] || 'KERNEL';
        mkStat(`Weak: ${weak}`, 'woz-weak-badge');
        const drops = (E.drop || []).map(([itKey, prob]) => {
          const nm = (ITEMS[itKey] && ITEMS[itKey].name) || itKey;
          return `${nm} (${Math.round(prob * 100)}%)`;
        });
        mkStat(drops.length ? `Drops: ${drops.join(', ')}` : 'Drops: Bits only', 'woz-drop-badge');
        card.appendChild(stats);

        const tip = document.createElement('div');
        tip.className = 'woz-codex-desc';
        tip.textContent = E.voice
          ? 'Borrowed-voice unit: Truth-Beam & Crypto specialists deal bonus break damage.'
          : (E.boss ? 'Apex target: time blocks for Parry counter + break Firewalls with Exploit.' : `Counter with ${weak} protocol skills & timed strikes.`);
        card.appendChild(tip);
      } else {
        const hint = document.createElement('div');
        hint.className = 'woz-codex-desc';
        hint.textContent = E.boss
          ? 'Encounter this boss in the campaign or district trials to unlock telemetry.'
          : 'Explore deeper lattice districts to scan this hostile signature.';
        card.appendChild(hint);
      }
      list.appendChild(card);
    });
    body.appendChild(list);
    return;
  }

  // Districts tab
  const allZones = Object.keys(G.Z || {}).filter((z) => {
    const Z = G.Z[z];
    return Z && (!Z.secret || (G.flags && G.flags['seen_' + z]));
  });
  const discoveredIds = new Set(getDiscoveredDistricts(G).map((d) => d.id));
  const discCount = allZones.filter((z) => discoveredIds.has(z)).length;

  if (uiEls.codexBadge) uiEls.codexBadge.textContent = `${discCount} / ${allZones.length} discovered`;

  const sum = document.createElement('div');
  sum.className = 'woz-codex-summary';
  sum.textContent = `District Discovery: ${discCount} / ${allZones.length} districts unlocked`;
  body.appendChild(sum);

  const track = document.createElement('div');
  track.className = 'woz-progress-track';
  const fill = document.createElement('div');
  fill.className = 'woz-progress-fill';
  fill.style.width = `${Math.round((discCount / Math.max(1, allZones.length)) * 100)}%`;
  track.appendChild(fill);
  body.appendChild(track);

  const list = document.createElement('div');
  list.className = 'woz-codex-list';
  allZones.forEach((zId) => {
    const Z = G.Z[zId];
    const discovered = discoveredIds.has(zId);
    const here = zId === G.zoneId;
    const mapped = G.hud3 && G.hud3.explored ? Math.round(G.hud3.explored(zId) * 100) : 0;

    const card = document.createElement('div');
    card.className = 'woz-codex-card' + (discovered ? '' : ' is-locked');

    const head = document.createElement('div');
    head.className = 'woz-codex-card-head';
    const title = document.createElement('div');
    title.className = 'woz-codex-card-title';
    title.textContent = discovered ? (Z.name || zId) : '🔒 Undiscovered District';
    const tag = document.createElement('span');
    tag.className = 'woz-codex-tag' + (here ? ' is-done' : '');
    tag.textContent = here ? 'HERE' : (discovered ? `LV ${Z.lvl || 1}` : 'LOCKED');
    head.append(title, tag);

    const desc = document.createElement('div');
    desc.className = 'woz-codex-desc';
    desc.textContent = discovered
      ? `${Z.sub || 'Lattice Sector'} · ${mapped}% mapped`
      : 'Explore portals or advance the story to chart this district.';

    card.append(head, desc);

    if (discovered && !here) {
      const foot = document.createElement('div');
      foot.className = 'woz-codex-card-foot';
      const spacer = document.createElement('span');
      const warpBtn = document.createElement('button');
      warpBtn.type = 'button';
      warpBtn.className = 'woz-mini-chip woz-photo-btn-accent';
      warpBtn.textContent = '⚡ Warp';
      warpBtn.onclick = () => warpToDistrict(zId);
      foot.append(spacer, warpBtn);
      card.appendChild(foot);
    }

    list.appendChild(card);
  });
  body.appendChild(list);
}

function refreshBattlePauseUI() {
  if (uiEls.btnBattleFlee && GRef && GRef.B) {
    const canFlee = !GRef.B.opts.boss;
    uiEls.btnBattleFlee.style.display = canFlee ? 'flex' : 'none';
  }
}

// =========================================================================
// Per-frame Dirty-Checked DOM Sync (zero layout thrash, zero FPS drop)
// =========================================================================
function closeLabelFor(G) {
  if (!G) return 'Close';
  if (G.mode === 'menu') return 'Resume';
  if (G.mode === 'map') return 'Close Map';
  if (G.mode === 'shop') return 'Close Shop';
  if (G.mode === 'ghost') return 'Close Guide';
  if (G.mode === 'terminal') return 'Close Shell';
  if (G.mode === 'cine') return 'Skip';
  if (G.mode === 'dialog') return 'Skip';
  if (G.mode === 'ending' || G.mode === 'final') return 'Continue';
  if (G.mode === 'mini') {
    const nm = G.mini && G.mini.name;
    if (nm === 'lab' || nm === 'zgled' || (nm && nm.startsWith('op_'))) return 'Back';
    return 'Close';
  }
  return 'Close';
}

export function syncUxShell(G) {
  if (!uiEls.topBar || !G) return;
  const mode = G.mode;
  const modal = openModal || (asking() ? 'ask' : '');
  const touchOn = isTouchActive();
  const isOverlayMode =
    ['menu', 'shop', 'map', 'ghost', 'terminal', 'mini', 'cine', 'dialog', 'ending', 'final'].includes(mode) ||
    (mode === 'title' && !!G.showCtl);
  const inExplore = mode === 'explore';
  const inBattle = mode === 'battle';
  const inTitle = mode === 'title' && !G.showCtl;
  const dashCool = !!(G.mv3 && G.mv3.cd > 0);
  const idleDim = !!(CTL.autoHideHints && inExplore && !IN.stick.active && !IN.camStick.active && performance.now() - IN.lastUse > 3500);
  const battleTiming = !!(inBattle && G.B && ['timing', 'block', 'victory'].includes(G.B.state));

  // Keep sprint held in sync when touch toggleRun is active during explore
  if (inExplore && touchOn) {
    if (IN.toggleRun) IN.held.add('run');
    else if (!IN.kbRun) IN.held.delete('run');
  }

  // Trigger clean non-blocking onboarding hint once upon entering explore
  if (inExplore && !modal && !onboardShown) {
    showOnboardingHint(false);
  }
  if (uiEls.obToast) {
    const showOb = onboardVisible && inExplore && !modal && !G.interact && !objExpanded;
    uiEls.obToast.classList.toggle('visible', showOb);
    if (uiEls.savePill) uiEls.savePill.classList.toggle('above-onboard', showOb);
  }

  // Live per-frame dirty-checked Objective Tracker, Quick-Heal Pill & Smart Context ACT button
  const showObj = inExplore && !modal && !photoMode;
  syncObjectiveTracker(G, showObj);
  syncQuickHealPill(G, showObj);
  const showRigNow = touchOn && inExplore && !modal && !photoMode;
  syncSmartActButton(G, showRigNow);

  const closeLbl = closeLabelFor(G);
  const sig = `${mode}|${modal}|${photoMode ? 1 : 0}|${touchOn ? 1 : 0}|${isOverlayMode ? 1 : 0}|${dashCool ? 1 : 0}|${idleDim ? 1 : 0}|${battleTiming ? 1 : 0}|${closeLbl}|${IN.toggleRun ? 1 : 0}`;
  if (sig === lastSyncSig) return;
  lastSyncSig = sig;

  // Hide top toolbar when a DOM modal with its own sticky × Close header is open or Photo Mode is active
  uiEls.topBar.style.display = (modal || photoMode) ? 'none' : 'flex';

  if (uiEls.btnAudio) uiEls.btnAudio.btn.style.display = 'inline-flex';
  if (uiEls.btnCodex) uiEls.btnCodex.btn.style.display = (inExplore || inBattle) ? 'inline-flex' : 'none';
  uiEls.btnMood.btn.style.display = (inExplore || inTitle || inBattle) ? 'inline-flex' : 'none';
  uiEls.btnCtl.btn.style.display = (inExplore || inTitle) ? 'inline-flex' : 'none';
  uiEls.btnMap.btn.style.display = inExplore ? 'inline-flex' : 'none';
  uiEls.btnMenu.btn.style.display = inExplore ? 'inline-flex' : 'none';
  uiEls.btnBattlePause.btn.style.display = inBattle ? 'inline-flex' : 'none';
  uiEls.btnClose.btn.style.display = isOverlayMode ? 'inline-flex' : 'none';
  if (isOverlayMode) {
    uiEls.btnClose.lbl.textContent = closeLbl;
    uiEls.btnClose.ico.textContent = closeLbl === 'Back' ? '←' : '×';
  }

  // Touch rig visibility: active ONLY in explore when no DOM modal is blocking and not in Photo Mode
  const showRig = touchOn && inExplore && !modal && !photoMode;
  uiEls.touchRig.classList.toggle('visible', showRig);
  uiEls.touchRig.classList.toggle('hints-dim', idleDim);
  if (!showRig && uiEls.releaseStick) uiEls.releaseStick();

  uiEls.tDash.classList.toggle('cooling', dashCool);
  uiEls.tRun.classList.toggle('active', !!IN.toggleRun);

  // Battle touch quick triggers for rhythm timing/block/victory
  uiEls.battleTouch.classList.toggle('visible', touchOn && battleTiming && !modal);
}

// =========================================================================
// Init & Global Escape / Android Back Wiring
// =========================================================================
export function initUxShell(G) {
  GRef = G;
  armAudioGestureUnlock();
  buildDOM();
  applyControlScaleAndLayout();
  refreshMoodUI();
  refreshControlsUI();
  refreshAudioPillUI();

  onAudioChange(() => refreshAudioPillUI());
  onMoodChange(() => refreshMoodUI());
  onControlsChange(() => {
    applyControlScaleAndLayout();
    refreshControlsUI();
    syncUxShell(GRef);
  });

  // Expose global escapable API for Android MainActivity.onBackPressed / OnBackInvokedCallback and tests
  window.__zothCloseTopMenu = closeTopMenu;
  window.__zothOpenMoods = openMoodModal;
  window.__zothOpenControls = openControlsModal;
  window.__zothOpenFastTravel = openFastTravelModal;
  window.__zothOpenCodex = openCodexModal;
  window.__zothEnterPhotoMode = enterPhotoMode;
  window.__zothExitPhotoMode = exitPhotoMode;
  window.__zothToggleAudio = () => { const m = toggleAudio(); refreshAudioPillUI(); return m; };
  window.__zothShowSavePill = showSavePill;
  window.__zothPushFeedbackChip = pushFeedbackChip;
  window.__zothRecenterCam = () => uiEls.triggerCamRecenter && uiEls.triggerCamRecenter();

  // Global Escape handler: closes topmost overlay, or opens Pause Menu in explore
  window.__zothHandleEscape = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (closeTopMenu()) return true;
    if (GRef && GRef.mode === 'explore' && GRef.openMenu) {
      GRef.openMenu(6);
      syncUxShell(GRef);
      return true;
    }
    return false;
  };

  // Capture-phase fallback listener: any key exits Photo Mode, and Escape always closes modals
  addEventListener('keydown', (e) => {
    if (photoMode) {
      if (performance.now() - photoEnterMs < 200) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      exitPhotoMode();
      return;
    }
    if (e.key !== 'Escape' && e.code !== 'Escape') return;
    if (asking()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeTopMenu();
      return;
    }
    if (openModal) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeDomModal();
    }
  }, true);

  // Collapse expanded objective drawer if player taps the game canvas
  const scr = document.getElementById('screen');
  if (scr) {
    scr.addEventListener('pointerdown', () => {
      if (objExpanded) setObjectiveExpanded(false);
    });
  }

  // Expose on G
  G.openMoods = openMoodModal;
  G.openControls = openControlsModal;
  G.openFastTravel = openFastTravelModal;
  G.openCodex = openCodexModal;
  G.enterPhotoMode = enterPhotoMode;
  G.exitPhotoMode = exitPhotoMode;
  G.isPhotoMode = isPhotoMode;
  G.toggleAudio = () => { const m = toggleAudio(); refreshAudioPillUI(); return m; };
  G.showSavePill = showSavePill;
  G.pushFeedbackChip = pushFeedbackChip;
  G.closeTopMenu = closeTopMenu;
  G.isModalOpen = isModalOpen;
  G.classifyInteract = classifyInteract;
  G.showOnboardingHint = showOnboardingHint;
  G.dismissOnboardingHint = dismissOnboardingHint;

  syncUxShell(G);
}
