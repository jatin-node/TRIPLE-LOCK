// End-to-end: simulates the Login module (Member 1) and Admin Console (Member 5) calling
// the security module exactly as documented in middleware/README_SECURITY_USAGE.md.
// Local DB only (see threats.integration.test.js for the guard rules).
import test, { after } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL || "";
const enabled = process.env.RUN_DB_TESTS === "1" && !/neon\.tech/i.test(url);
const opts = { skip: enabled ? false : "set RUN_DB_TESTS=1 with a LOCAL DATABASE_URL (never Neon)" };

let m;
const load = async () => {
  if (m) return m;
  process.env.NODE_ENV = "test";
  const express = (await import("express")).default;
  const pool = (await import("../../src/config/database.js")).default;
  const router = (await import("../../src/routes/securityRoutes.js")).default;
  m = {
    pool, express, router,
    checkAccess: (await import("../../src/services/security/accessGuard.js")).checkAccess,
    evaluateRisk: (await import("../../src/services/security/riskEngine.js")).evaluateRisk,
    applyResponse: (await import("../../src/services/security/responseActions.js")).applyResponse,
    recordFailedLogin: (await import("../../src/services/security/threatDetector.js")).recordFailedLogin,
    recordSuccessfulLogin: (await import("../../src/services/security/baselineUpdater.js")).recordSuccessfulLogin,
    geo: await import("../../src/services/security/mocks/geoAdapter.js"),
  };
  return m;
};

const HOME_IP = "203.0.113.10";     // Delhi
const ATTACKER_IP = "203.0.113.66"; // London
const BRUTE_IP = "203.0.113.77";

let user, device, server, base;

// Mirrors the integration contract for the login flow.
const simulateLogin = async ({ ip, deviceId, passwordOk }) => {
  const { checkAccess, evaluateRisk, applyResponse, recordFailedLogin, recordSuccessfulLogin } = await load();
  const transaction = (await m.pool.query(
    `INSERT INTO auth_transactions
       (user_id, device_id, purpose, status, ip_address, user_agent, expires_at)
     VALUES ($1, $2, 'LOGIN', $3, $4, 'e2e', NOW() + INTERVAL '15 minutes')
     RETURNING id`,
    [user.id, deviceId, passwordOk ? "COMPLETED" : "FAILED", ip]
  )).rows[0];
  const ctx = {
    userId: user.id, email: user.email, ip, deviceId, userAgent: "e2e",
    authTransactionId: transaction.id,
  };
  const g = await checkAccess({ userId: user.id, ip });
  if (!g.allowed) return { result: "DENIED", reason: g.reason };
  if (!passwordOk) { await recordFailedLogin({ ...ctx, reason: "PASSWORD" }); return { result: "BAD_PASSWORD" }; }
  const risk = await evaluateRisk(ctx);
  const out = await applyResponse(ctx, risk);
  if (!out.allowed) return { result: "BLOCKED", risk };
  await recordSuccessfulLogin(ctx);
  return { result: "OK", risk };
};

const api = async (method, path) => {
  const res = await fetch(base + path, { method, headers: { "x-role": "ADMIN" } });
  return (await res.json()).data;
};

const setup = async () => {
  const { pool, express, router, geo } = await load();
  if (user) return;
  geo.setMockGeo(HOME_IP, { country: "IN", city: "Delhi", lat: 28.61, lon: 77.21 });
  geo.setMockGeo(ATTACKER_IP, { country: "GB", city: "London", lat: 51.5, lon: -0.12 });
  user = (await pool.query(`INSERT INTO users(name,email,password_hash) VALUES('E2E',$1,'h') RETURNING id,email`, [`e2e-${Date.now()}@t.com`])).rows[0];
  device = (await pool.query(`INSERT INTO devices(user_id,device_name) VALUES($1,'laptop') RETURNING id`, [user.id])).rows[0].id;
  const app = express();
  app.use((req, _res, next) => { req.user = { id: null, role: "ADMIN" }; next(); });
  app.use("/api/security", router);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api/security`;
};

after(async () => {
  if (!m || !user) return;
  await m.pool.query(`DELETE FROM security_events WHERE user_id=$1 OR ip_address <<= '203.0.113.0/24'::inet`, [user.id]);
  await m.pool.query(`DELETE FROM auth_transactions WHERE user_id=$1`, [user.id]);
  await m.pool.query(`DELETE FROM devices WHERE id=$1`, [device]);
  await m.pool.query(`DELETE FROM users WHERE id=$1`, [user.id]);
  server.close();
  m.geo.clearMockGeo();
  await m.pool.end();
});

test("1. a legitimate user logs in repeatedly and the system learns their habits", opts, async () => {
  await setup();
  for (let i = 0; i < 5; i++) {
    const r = await simulateLogin({ ip: HOME_IP, deviceId: device, passwordOk: true });
    assert.equal(r.result, "OK", `login ${i + 1}`);
  }
  const profile = await (await import("../../src/models/userRiskProfileModel.js")).getProfile(user.id);
  assert.equal(profile.sample_count, 5);
  assert.deepEqual(profile.baseline.devices, [device]);
  const calm = await simulateLogin({ ip: HOME_IP, deviceId: device, passwordOk: true });
  assert.equal(calm.risk.decision, "ALLOW");
  assert.ok(calm.risk.score <= 10, `score ${calm.risk.score}`);
});

test("2. an attacker with the right password but from another continent is blocked", opts, async () => {
  const r = await simulateLogin({ ip: ATTACKER_IP, deviceId: null, passwordOk: true });
  assert.equal(r.result, "BLOCKED");
  assert.equal(r.risk.decision, "BLOCK");
  assert.ok(r.risk.rules.some((x) => x.rule === "IMPOSSIBLE_TRAVEL"));
  assert.ok(r.risk.ml.score >= 60, "ML agrees it is anomalous");
  // the real owner is NOT locked out by the attacker's blocked attempt
  assert.equal((await simulateLogin({ ip: HOME_IP, deviceId: device, passwordOk: true })).result, "OK");
});

test("3. brute-force guessing locks the account; even the right password is then refused", opts, async () => {
  for (let i = 0; i < 5; i++) {
    assert.equal((await simulateLogin({ ip: BRUTE_IP, deviceId: null, passwordOk: false })).result, i < 5 ? "BAD_PASSWORD" : "DENIED");
  }
  const after = await simulateLogin({ ip: HOME_IP, deviceId: device, passwordOk: true });
  assert.deepEqual(after, { result: "DENIED", reason: "ACCOUNT_LOCKED" });
});

test("4. the admin API shows everything that happened", opts, async () => {
  const events = (await api("GET", `/events?userId=${user.id}&limit=200`)).events;
  const types = new Set(events.map((e) => e.event_type));
  for (const t of ["RISK_EVALUATED", "ACCESS_BLOCKED", "LOGIN_FAILED", "BRUTE_FORCE", "ACCOUNT_LOCKED"]) {
    assert.ok(types.has(t), `missing ${t}`);
  }
  const threats = await api("GET", "/threats");
  assert.ok(threats.activeLockouts.some((l) => l.user_id === user.id));
  assert.ok(threats.topFailingIps.some((i) => i.ip === BRUTE_IP && i.failures === 5));
  const risk = await api("GET", `/users/${user.id}/risk`);
  assert.ok(risk.lockedUntil);
  assert.equal(risk.eventsLast30Days.CRITICAL >= 1, true);
  const stats = await api("GET", "/stats?days=1");
  assert.ok(stats.activeLockouts >= 1 && stats.totalEvents >= events.length);
});

test("5. the admin unlocks the account and the owner can sign in again", opts, async () => {
  const out = await api("POST", `/users/${user.id}/unlock`);
  assert.equal(out.released, 1);
  assert.equal((await simulateLogin({ ip: HOME_IP, deviceId: device, passwordOk: true })).result, "OK");
  const types = (await api("GET", `/events?userId=${user.id}&eventType=ACCOUNT_UNLOCKED`)).events;
  assert.equal(types.length, 1);
});
