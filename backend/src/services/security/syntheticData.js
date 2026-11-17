// Synthetic login features used to train/evaluate the anomaly model until real
// data exists. Replace with rows exported from login_attempts/security_events later.
import { mulberry32 } from "./isolationForest.js";

export const FEATURE_NAMES = [
  "failuresEmail", "failuresIp", "distinctEmailsIp", "mfaFailures",
  "newDevice", "newIp", "newCountry", "unusualHour", "travelSpeed",
];

// features object (from featureBuilder) -> normalised numeric vector in [0,1]
export const toVector = (f) => [
  Math.min(f.failuresEmail / 10, 1),
  Math.min(f.failuresIp / 20, 1),
  Math.min(f.distinctEmailsIp / 10, 1),
  Math.min(f.mfaFailures / 5, 1),
  f.newDevice ? 1 : 0,
  f.newIp ? 1 : 0,
  f.newCountry ? 1 : 0,
  f.unusualHour ? 1 : 0,
  f.travel ? Math.min(f.travel.speedKmh / 1000, 1) : 0,
];

const ri = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const chance = (rand, p) => rand() < p;

// Mostly-quiet legitimate behaviour with occasional benign noise.
const normalSample = (rand) => ({
  failuresEmail: chance(rand, 0.12) ? ri(rand, 1, 2) : 0,
  failuresIp: chance(rand, 0.1) ? ri(rand, 1, 3) : 0,
  distinctEmailsIp: chance(rand, 0.05) ? ri(rand, 1, 2) : 0,
  mfaFailures: chance(rand, 0.04) ? 1 : 0,
  newDevice: chance(rand, 0.05),
  newIp: chance(rand, 0.08),
  newCountry: chance(rand, 0.01),
  unusualHour: chance(rand, 0.04),
  travel: chance(rand, 0.3) ? { speedKmh: ri(rand, 0, 120) } : null,
});

const ATTACKS = {
  bruteForce: (r) => ({ ...normalSample(r), failuresEmail: ri(r, 6, 15), failuresIp: ri(r, 8, 30), newIp: chance(r, 0.8) }),
  credentialStuffing: (r) => ({ ...normalSample(r), distinctEmailsIp: ri(r, 5, 20), failuresIp: ri(r, 10, 40), newIp: true }),
  impossibleTravel: (r) => ({ ...normalSample(r), travel: { speedKmh: ri(r, 1000, 12000) }, newCountry: true, newIp: true }),
  mfaBurst: (r) => ({ ...normalSample(r), mfaFailures: ri(r, 3, 8), newDevice: chance(r, 0.6) }),
  takeover: (r) => ({ ...normalSample(r), newDevice: true, newIp: true, newCountry: true, unusualHour: true, failuresEmail: ri(r, 0, 3) }),
};

export const generateNormal = (n, seed = 1) => {
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => normalSample(rand));
};

export const generateAttacks = (n, seed = 2) => {
  const rand = mulberry32(seed);
  const kinds = Object.keys(ATTACKS);
  return Array.from({ length: n }, (_, i) => ({ kind: kinds[i % kinds.length], features: ATTACKS[kinds[i % kinds.length]](rand) }));
};
