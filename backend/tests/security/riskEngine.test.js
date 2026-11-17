import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRules } from "../../src/services/security/ruleEngine.js";
import { decide, blendScores, additionalFactorsFor } from "../../src/services/security/riskEngine.js";
import { haversineKm, hourShare } from "../../src/services/security/featureBuilder.js";
import { DEFAULT_SETTINGS } from "../../src/models/securitySettingsModel.js";

const bf = DEFAULT_SETTINGS.bruteforce;
const t = DEFAULT_SETTINGS.risk_thresholds;
const calm = {
  failuresEmail: 0, failuresIp: 0, distinctEmailsIp: 0, mfaFailures: 0,
  newDevice: false, newIp: false, newCountry: false, unusualHour: false,
  impossibleTravel: false, travel: null, coldStart: false, hour: 10, geo: { country: "IN" },
};

test("calm login scores 0", () => {
  assert.equal(evaluateRules(calm, bf).score, 0);
});

test("5 failed logins on an account reach the 30-point cap", () => {
  const r = evaluateRules({ ...calm, failuresEmail: 5 }, bf);
  assert.equal(r.score, 30);
  assert.equal(r.triggered[0].rule, "FAILED_LOGINS_ACCOUNT");
});

test("impossible travel + new device + new IP stack and are explained", () => {
  const r = evaluateRules({ ...calm, impossibleTravel: true, newDevice: true, newIp: true,
    travel: { km: 11000, hours: 1, speedKmh: 11000 } }, bf);
  assert.equal(r.score, 60);
  assert.deepEqual(r.triggered.map((x) => x.rule), ["IMPOSSIBLE_TRAVEL", "NEW_DEVICE", "NEW_IP"]);
});

test("novelty rules are halved for users without a baseline", () => {
  const r = evaluateRules({ ...calm, newDevice: true, newIp: true, coldStart: true }, bf);
  assert.equal(r.score, 13); // 8 + 5
});

test("score is capped at 100", () => {
  const r = evaluateRules({ ...calm, failuresEmail: 9, failuresIp: 30, distinctEmailsIp: 9,
    mfaFailures: 9, impossibleTravel: true, newDevice: true, newIp: true,
    travel: { km: 1, hours: 1, speedKmh: 1 } }, bf);
  assert.equal(r.score, 100);
});

test("decision thresholds", () => {
  assert.equal(decide(30, t), "ALLOW");
  assert.equal(decide(31, t), "STEP_UP");
  assert.equal(decide(61, t), "RESTRICT");
  assert.equal(decide(81, t), "BLOCK");
});

test("additional factors per decision", () => {
  assert.deepEqual(additionalFactorsFor("ALLOW"), []);
  assert.deepEqual(additionalFactorsFor("STEP_UP"), ["MFA"]);
  assert.deepEqual(additionalFactorsFor("RESTRICT"), ["WEBAUTHN", "MFA"]);
});

test("blendScores: rules only without ML, weighted with ML", () => {
  const w = { rules: 0.6, ml: 0.4 };
  assert.equal(blendScores(50, null, w), 50);
  assert.equal(blendScores(50, 100, w), 70);
});

test("haversine Delhi -> London is ~6700 km", () => {
  const km = haversineKm(28.61, 77.21, 51.5, -0.12);
  assert.ok(km > 6500 && km < 6900);
});

test("hourShare needs history and wraps midnight", () => {
  assert.equal(hourShare(new Array(24).fill(0), 3), null);
  const h = new Array(24).fill(0); h[23] = 10;
  assert.equal(hourShare(h, 0), 1); // hour 23 is adjacent to hour 0
  assert.equal(hourShare(h, 12), 0);
});
