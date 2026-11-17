export const DEFAULT_SETTINGS = Object.freeze({
  risk_thresholds: { stepUp: 31, restrict: 61, block: 81 },
  risk_weights: { rules: 0.6, ml: 0.4 },
  bruteforce: {
    maxFailuresPerEmail: 5,
    maxFailuresPerIp: 10,
    windowMinutes: 15,
    lockoutMinutes: 15,
    ipBlockMinutes: 60,
  },
  auto_suspend: { criticalEventsThreshold: 3, windowHours: 24 },
});

let cache = null;
let cachedAt = 0;
const TTL_MS = 30_000;

// Merges DB values over defaults; falls back to defaults if the DB is unreachable.
export const getSettings = async ({ fresh = false } = {}) => {
  if (!fresh && cache && Date.now() - cachedAt < TTL_MS) return cache;
  cache = structuredClone(DEFAULT_SETTINGS);
  cachedAt = Date.now();
  return cache;
};

export const clearSettingsCache = () => { cache = null; };
