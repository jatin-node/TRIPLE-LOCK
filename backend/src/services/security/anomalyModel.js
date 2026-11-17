import { IsolationForest } from "./isolationForest.js";
import { FEATURE_NAMES, toVector, generateNormal } from "./syntheticData.js";

let model = null;

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

/**
 * Train on an array of feature objects (same shape as featureBuilder output).
 * Defaults to synthetic data; pass real rows later to retrain.
 * Calibration maps the raw forest score so a benign noise (90th percentile of normal) -> ~0 and the most
 * extreme training outliers -> ~100 (raw scores alone are bunched around 0.4-0.7).
 */
export const trainAnomalyModel = (rows = generateNormal(3000), opts = {}) => {
  const vectors = rows.map(toVector);
  const forest = new IsolationForest({ trees: 100, sampleSize: 256, seed: 42, ...opts }).fit(vectors);
  const scores = vectors.map((v) => forest.score(v)).sort((a, b) => a - b);

  const cols = FEATURE_NAMES.map((_, i) => vectors.map((v) => v[i]));
  const means = cols.map(mean);
  const stds = cols.map((col, i) => Math.sqrt(mean(col.map((x) => (x - means[i]) ** 2))));

  model = { forest, lo: quantile(scores, 0.9), hi: quantile(scores, 0.999), means, stds, trainedOn: rows.length };
  return model;
};

export const getAnomalyModel = () => model || trainAnomalyModel();

/**
 * Score one login. Returns { score: 0-100, rawScore, contributions } where
 * contributions lists the features that deviate most from normal behaviour.
 */
export const scoreAnomaly = (features) => {
  const m = getAnomalyModel();
  const x = toVector(features);
  const raw = m.forest.score(x);
  const span = Math.max(m.hi - m.lo, 1e-6);
  const score = Math.round(Math.max(0, Math.min(1, (raw - m.lo) / span)) * 100);

  const contributions = FEATURE_NAMES
    .map((name, i) => ({ feature: name, value: +x[i].toFixed(2), zScore: +((x[i] - m.means[i]) / Math.max(m.stds[i], 0.05)).toFixed(1) }))
    .filter((c) => c.zScore > 1)
    .sort((a, b) => b.zScore - a.zScore)
    .slice(0, 3);

  return { score, rawScore: +raw.toFixed(3), contributions };
};
