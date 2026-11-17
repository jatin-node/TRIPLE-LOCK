// Explainable, rule-based scoring. Pure function: no DB access, easy to test.
// Each rule contributes points; the total is capped at 100.

const scale = (value, max, points) => Math.min(points, Math.round((points * value) / max));

export const RULES = [
  {
    id: "FAILED_LOGINS_ACCOUNT", max: 30,
    run: (f, c) => ({
      points: scale(f.failuresEmail, c.maxFailuresPerEmail, 30),
      detail: `${f.failuresEmail} failed logins for this account in ${c.windowMinutes} min`,
    }),
  },
  {
    id: "FAILED_LOGINS_IP", max: 20,
    run: (f, c) => ({
      points: scale(f.failuresIp, c.maxFailuresPerIp, 20),
      detail: `${f.failuresIp} failed logins from this IP in ${c.windowMinutes} min`,
    }),
  },
  {
    id: "CREDENTIAL_STUFFING", max: 25,
    run: (f) => ({
      points: f.distinctEmailsIp >= 5 ? 25 : f.distinctEmailsIp >= 3 ? 12 : 0,
      detail: `${f.distinctEmailsIp} different accounts failed from this IP`,
    }),
  },
  {
    id: "MFA_FAILURES", max: 20,
    run: (f) => ({
      points: Math.min(20, 7 * f.mfaFailures),
      detail: `${f.mfaFailures} recent OTP/WebAuthn failures`,
    }),
  },
  {
    id: "IMPOSSIBLE_TRAVEL", max: 35,
    run: (f) => ({
      points: f.impossibleTravel ? 35 : 0,
      detail: f.travel ? `${f.travel.km} km in ${f.travel.hours} h (${f.travel.speedKmh} km/h)` : "",
    }),
  },
  { id: "NEW_DEVICE", max: 15, novelty: true,
    run: (f) => ({ points: f.newDevice ? 15 : 0, detail: "Unrecognised device" }) },
  { id: "NEW_COUNTRY", max: 12, novelty: true,
    run: (f) => ({ points: f.newCountry ? 12 : 0, detail: `First login from ${f.geo?.country}` }) },
  { id: "NEW_IP", max: 10, novelty: true,
    run: (f) => ({ points: f.newIp ? 10 : 0, detail: "Unrecognised IP address" }) },
  { id: "UNUSUAL_HOUR", max: 8, novelty: true,
    run: (f) => ({ points: f.unusualHour ? 8 : 0, detail: `Login at ${f.hour}:00 UTC is atypical for this user` }) },
];

/**
 * @param features output of buildFeatures()
 * @param bruteforceCfg settings.bruteforce
 * @returns {{ score:number, triggered:Array<{rule,points,detail}> }}
 * Novelty rules (new device/IP/...) are halved while the user has no baseline yet,
 * so brand-new users are not unfairly flagged.
 */
export const evaluateRules = (features, bruteforceCfg) => {
  const triggered = [];
  let total = 0;
  for (const rule of RULES) {
    const { points, detail } = rule.run(features, bruteforceCfg);
    const adjusted = rule.novelty && features.coldStart ? Math.round(points / 2) : points;
    if (adjusted > 0) {
      triggered.push({ rule: rule.id, points: adjusted, detail });
      total += adjusted;
    }
  }
  triggered.sort((a, b) => b.points - a.points);
  return { score: Math.min(100, total), triggered };
};
