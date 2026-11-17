import test from "node:test";
import assert from "node:assert/strict";
import { IsolationForest } from "../../src/services/security/isolationForest.js";
import { trainAnomalyModel, scoreAnomaly } from "../../src/services/security/anomalyModel.js";
import { generateNormal, generateAttacks } from "../../src/services/security/syntheticData.js";
import { applyLoginToBaseline } from "../../src/services/security/baselineUpdater.js";

const withTravel = (f) => ({ ...f, travel: f.travel || null });

test("IsolationForest scores an outlier higher than a cluster point", () => {
  const rand = (i) => ((i * 9301 + 49297) % 233280) / 233280;
  const data = Array.from({ length: 300 }, (_, i) => [0.5 + rand(i) * 0.1, 0.5 + rand(i + 7) * 0.1]);
  const forest = new IsolationForest({ trees: 60, seed: 1 }).fit(data);
  assert.ok(forest.score([5, 5]) > forest.score([0.55, 0.55]) + 0.1);
});

test("IsolationForest is deterministic for a given seed", () => {
  const data = generateNormal(200).map((f) => [f.failuresEmail, f.failuresIp]);
  const a = new IsolationForest({ seed: 9 }).fit(data).score([9, 9]);
  const b = new IsolationForest({ seed: 9 }).fit(data).score([9, 9]);
  assert.equal(a, b);
});

test("calm login scores 0; brute force scores high with explanations", () => {
  trainAnomalyModel();
  const calm = scoreAnomaly(withTravel(generateNormal(1)[0] && { failuresEmail: 0, failuresIp: 0, distinctEmailsIp: 0, mfaFailures: 0, newDevice: false, newIp: false, newCountry: false, unusualHour: false }));
  assert.equal(calm.score, 0);
  const attack = scoreAnomaly({ failuresEmail: 9, failuresIp: 15, distinctEmailsIp: 0, mfaFailures: 0, newDevice: false, newIp: true, newCountry: false, unusualHour: false, travel: null });
  assert.ok(attack.score >= 60);
  assert.equal(attack.contributions[0].feature, "failuresEmail");
});

test("held-out detection quality: AUC, detection rate and false-positive rate", () => {
  trainAnomalyModel();
  const normal = generateNormal(1500, 777).map((f) => scoreAnomaly(withTravel(f)).score);
  const attacks = generateAttacks(500, 888).map((a) => scoreAnomaly(withTravel(a.features)).score);

  let wins = 0;
  for (const a of attacks) for (const n of normal) wins += a > n ? 1 : a === n ? 0.5 : 0;
  const auc = wins / (attacks.length * normal.length);
  const detection = attacks.filter((s) => s >= 40).length / attacks.length;
  const fpr = normal.filter((s) => s >= 40).length / normal.length;
  console.log(`ML metrics: AUC=${auc.toFixed(3)} detection@40=${detection.toFixed(2)} FPR@40=${fpr.toFixed(3)}`);

  assert.ok(auc > 0.95, `AUC ${auc}`);
  assert.ok(detection > 0.8, `detection ${detection}`);
  assert.ok(fpr < 0.05, `FPR ${fpr}`);
});

test("baseline updater learns hours, ips, devices, countries and counts", () => {
  const geo = { country: "IN", lat: 28.6, lon: 77.2 };
  const now = new Date("2026-01-01T10:30:00Z");
  let s = applyLoginToBaseline({}, 0, { ip: "1.1.1.1", deviceId: "d1" }, geo, now);
  s = applyLoginToBaseline(s.baseline, s.sampleCount, { ip: "1.1.1.1", deviceId: "d1" }, geo, now);
  assert.equal(s.sampleCount, 2);
  assert.equal(s.baseline.hours[10], 2);
  assert.deepEqual(s.baseline.ips, ["1.1.1.1"]);   // no duplicates
  assert.deepEqual(s.baseline.countries, ["IN"]);
  assert.equal(s.baseline.lastLogin.country, "IN");
});

test("baseline keeps only the 20 most recent IPs", () => {
  let s = { baseline: {}, sampleCount: 0 };
  for (let i = 0; i < 25; i++) s = applyLoginToBaseline(s.baseline, s.sampleCount, { ip: `9.9.9.${i}` }, null);
  assert.equal(s.baseline.ips.length, 20);
  assert.equal(s.baseline.ips.at(-1), "9.9.9.24");
});
