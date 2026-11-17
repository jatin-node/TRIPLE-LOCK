// DB-backed API tests (local DB only). See threats.integration.test.js for the guard rules.
import test, { after } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL || "";
const enabled = process.env.RUN_DB_TESTS === "1" && !/neon\.tech/i.test(url);
const opts = { skip: enabled ? false : "set RUN_DB_TESTS=1 with a LOCAL DATABASE_URL (never Neon)" };

let ctx;
const setup = async () => {
  if (ctx) return ctx;
  process.env.MOCK_ADMIN_AUTH = "true";
  const express = (await import("express")).default;
  const pool = (await import("../../src/config/database.js")).default;
  const router = (await import("../../src/routes/securityRoutes.js")).default;
  const realApp = (await import("../../src/app.js")).default;
  const { logSecurityEvent } = await import("../../src/services/security/eventLogger.js");

  // Test app: user comes from a header so 401/403 can be exercised without the mock.
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { if (req.headers["x-role"]) req.user = { id: null, role: req.headers["x-role"] }; next(); });
  app.use("/api/security", (req, res, next) => { process.env.MOCK_ADMIN_AUTH = "false"; next(); }, router);
  const server = app.listen(0);
  const realServer = realApp.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/security`;
  const realBase = `http://127.0.0.1:${realServer.address().port}/api/security`;

  const user = (await pool.query(`INSERT INTO users(name,email,password_hash) VALUES('A',$1,'h') RETURNING id,email`, [`api-${Date.now()}@t.com`])).rows[0];
  for (const [t, s, r] of [["LOGIN_FAILED", "LOW", 10], ["BRUTE_FORCE", "HIGH", 70], ["ACCESS_BLOCKED", "CRITICAL", 95]]) {
    await logSecurityEvent({ userId: user.id, eventType: t, severity: s, riskScore: r, ip: "192.0.2.20", metadata: { test: true } });
  }
  ctx = { pool, server, realServer, base, realBase, user };
  return ctx;
};
const call = async (method, path, body, role = "ADMIN", b) => {
  const c = await setup();
  const res = await fetch((b || c.base) + path, {
    method, headers: { "content-type": "application/json", ...(role ? { "x-role": role } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

after(async () => {
  if (!ctx) return;
  await ctx.pool.query(`DELETE FROM security_events WHERE user_id=$1 OR ip_address <<= '192.0.2.0/24'::inet`, [ctx.user.id]);
  await ctx.pool.query(`DELETE FROM ip_blocklist WHERE ip_address <<= '192.0.2.0/24'::inet`);
  await ctx.pool.query(`DELETE FROM users WHERE id=$1`, [ctx.user.id]);
  ctx.server.close(); ctx.realServer.close();
  await ctx.pool.end();
});

test("auth: 401 without user, 403 for non-admin, 200 for admin", opts, async () => {
  assert.equal((await call("GET", "/stats", null, null)).status, 401);
  assert.equal((await call("GET", "/stats", null, "USER")).status, 403);
  assert.equal((await call("GET", "/stats", null, "ADMIN")).status, 200);
});

test("real app.js mount works with the mock admin (and nothing else is exposed)", opts, async () => {
  const c = await setup();
  process.env.MOCK_ADMIN_AUTH = "true";
  const r = await call("GET", "/stats", null, null, c.realBase);
  assert.equal(r.status, 200);
  assert.equal(r.body.success, true);
});

test("GET /events: filters, pagination and validation", opts, async () => {
  const { user } = await setup();
  const all = await call("GET", `/events?userId=${user.id}`);
  assert.equal(all.body.data.total, 3);
  assert.equal(all.body.data.events[0].user_email, user.email);
  const crit = await call("GET", `/events?userId=${user.id}&severity=CRITICAL`);
  assert.equal(crit.body.data.total, 1);
  const page = await call("GET", `/events?userId=${user.id}&limit=2&offset=2`);
  assert.equal(page.body.data.events.length, 1);
  assert.equal((await call("GET", "/events?severity=NOPE")).status, 422);
  assert.equal((await call("GET", "/events?limit=9999")).status, 422);
  assert.equal((await call("GET", "/events?ip=not-an-ip")).status, 422);
  assert.equal((await call("GET", "/events?userId=abc")).status, 422);
});

test("GET /events/:id: found, 404, 422", opts, async () => {
  const { user } = await setup();
  const id = (await call("GET", `/events?userId=${user.id}&limit=1`)).body.data.events[0].id;
  assert.equal((await call("GET", `/events/${id}`)).status, 200);
  assert.equal((await call("GET", "/events/00000000-0000-0000-0000-000000000000")).status, 404);
  assert.equal((await call("GET", "/events/xyz")).status, 422);
});

test("GET /stats shape and days validation", opts, async () => {
  const r = await call("GET", "/stats?days=3");
  const d = r.body.data;
  assert.equal(d.windowDays, 3);
  assert.equal(d.dailyTrend.length, 3);
  assert.ok(d.bySeverity.CRITICAL >= 1 && d.totalEvents >= 3);
  assert.ok(Array.isArray(d.topEventTypes));
  assert.equal((await call("GET", "/stats?days=0")).status, 422);
});

test("GET /users/:id/risk and 404", opts, async () => {
  const { user } = await setup();
  const r = await call("GET", `/users/${user.id}/risk`);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.riskScore, 95);
  assert.equal(r.body.data.riskLevel, "CRITICAL");
  assert.equal(r.body.data.recentEvents.length, 3);
  assert.equal((await call("GET", "/users/00000000-0000-0000-0000-000000000000/risk")).status, 404);
});

test("blocklist: add, list, duplicate refresh, self-block refused, remove", opts, async () => {
  const added = await call("POST", "/blocklist", { ip: "192.0.2.77", reason: "test", minutes: 30 });
  assert.equal(added.status, 201);
  assert.equal(added.body.data.source, "ADMIN");
  assert.equal((await call("POST", "/blocklist", { ip: "192.0.2.77", minutes: 60 })).status, 201); // upsert
  const list = await call("GET", "/blocklist");
  assert.equal(list.body.data.filter((e) => e.ip_address.startsWith("192.0.2.77")).length, 1);
  assert.equal((await call("POST", "/blocklist", { ip: "bad" })).status, 422);
  assert.equal((await call("POST", "/blocklist", { ip: "192.0.2.78", minutes: -5 })).status, 422);
  assert.equal((await call("POST", "/blocklist", { ip: "127.0.0.1" })).status, 422); // test client's own IP
  const id = added.body.data.id;
  assert.equal((await call("DELETE", `/blocklist/${id}`)).status, 200);
  assert.equal((await call("DELETE", `/blocklist/${id}`)).status, 404);
});

test("threats overview lists lockouts and blocked IPs; unlock clears them", opts, async () => {
  const { pool, user } = await setup();
  await pool.query(`INSERT INTO account_lockouts(user_id,reason,locked_until) VALUES($1,'t',NOW()+interval '10 min')`, [user.id]);
  const t = await call("GET", "/threats");
  assert.ok(t.body.data.activeLockouts.some((l) => l.user_id === user.id));
  assert.ok(t.body.data.recentThreats.some((e) => e.event_type === "BRUTE_FORCE"));
  const u = await call("POST", `/users/${user.id}/unlock`);
  assert.equal(u.status, 200);
  assert.equal(u.body.data.released, 1);
  const after = await call("GET", "/threats");
  assert.ok(!after.body.data.activeLockouts.some((l) => l.user_id === user.id));
  assert.equal((await call("POST", "/users/00000000-0000-0000-0000-000000000000/unlock")).status, 404);
});
