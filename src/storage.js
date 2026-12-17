// Incognito-Safe Storage Wrapper for Wobbly Mart
// Persists unlocked restaurants, physical station upgrades, chef skins/hats, & stats.

const STORAGE_KEY = 'wobbly_mart_save_v1';

const DEFAULT_SAVE = {
  cash: 25,
  gems: 0,
  currentStage: 0,
  unlockedStage: 0,
  // Per-stage unlocked upgrade pad IDs and partial coins invested!
  stageProgress: {
    0: { unlockedPads: [], padPaid: {}, ordersServed: 0 },
    1: { unlockedPads: [], padPaid: {}, ordersServed: 0 },
    2: { unlockedPads: [], padPaid: {}, ordersServed: 0 },
    3: { unlockedPads: [], padPaid: {}, ordersServed: 0 }
  },
  carryLevel: 0,         // +stack capacity
  speedLevel: 0,         // +movement & dash cooldown
  tipLevel: 0,           // +tip bonus %
  unlockedSkins: ['panda', 'fox'],
  unlockedHats: ['chef', 'none'],
  p1Skin: 'panda',
  p2Skin: 'fox',
  p1Hat: 'chef',
  p2Hat: 'none',
  muted: false,
  totalServed: 0,
  p1Served: 0,
  p2Served: 0
};

const memoryStore = {};

function safeGet(key) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch (_err) {}
  return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
}

function safeSet(key, val) {
  memoryStore[key] = val;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, val);
    }
  } catch (_err) {}
}

export function loadSave() {
  const raw = safeGet(STORAGE_KEY);
  const base = JSON.parse(JSON.stringify(DEFAULT_SAVE));
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw);
    const merged = {
      ...base,
      ...parsed,
      stageProgress: { ...base.stageProgress }
    };
    if (parsed.stageProgress) {
      for (const k of [0, 1, 2, 3]) {
        if (parsed.stageProgress[k]) {
          merged.stageProgress[k] = {
            unlockedPads: Array.isArray(parsed.stageProgress[k].unlockedPads)
              ? [...parsed.stageProgress[k].unlockedPads]
              : [],
            padPaid: { ...(parsed.stageProgress[k].padPaid || {}) },
            ordersServed: Number(parsed.stageProgress[k].ordersServed || 0)
          };
        }
      }
    }
    merged.unlockedSkins = Array.from(
      new Set([...base.unlockedSkins, ...(parsed.unlockedSkins || [])])
    );
    merged.unlockedHats = Array.from(
      new Set([...base.unlockedHats, ...(parsed.unlockedHats || [])])
    );
    return merged;
  } catch (_err) {
    return base;
  }
}

export function writeSave(save) {
  try {
    safeSet(STORAGE_KEY, JSON.stringify(save));
  } catch (_err) {}
}
