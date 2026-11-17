// DB-backed tests. They create and delete their own users, so they are OFF by default
// and refuse to run against the shared Neon database.
//   RUN_DB_TESTS=1 DATABASE_URL=postgresql://...localhost... npm test
import test, { after } from "node:test";
import assert from "node:assert/strict";

const url = process.env.DATABASE_URL || "";
const enabled = process.env.RUN_DB_TESTS === "1" && !/neon\.tech/i.test(url);
const opts = { skip: enabled ? false : "set RUN_DB_TESTS=1 with a LOCAL DATABASE_URL (never Neon)" };

if (enabled) process.env.NODE_ENV = "test";
const load = async () => ({
  pool: (await import("../../src/config/database.js")).default,
  td: await import("../../src/services/security/threatDetector.js"),
  ra: await import("../../src/services/security/responseActions.js"),
  ag: await import("../../src/services/security/accessGuard.js"),
  bl: await import("../../src/models/blocklistModel.js"),
});

const mkUser = async (pool, tag) =>
  (await pool.query(`INSERT INTO users(name,email,password_hash) VALUES('T',$1,'h') RETURNING id, email`, [`${tag}-${Date.now()}@t.com`])).rows[0];

test("5 failed logins lock the account, checkAccess rejects, admin unlock restores", opts, async () => {
  const { pool, td, ra, ag } = await load();
  const u = await mkUser(pool, "bf");
  try {
    let last;
    for (let i = 0; i < 5; i++) last = await td.recordFailedLogin({ userId: u.id, email: u.email, ip: "203.0.113.7" });
    assert.ok(last.threats.includes("BRUTE_FORCE"));
    assert.ok(last.actions.includes("ACCOUNT_LOCKED"));
    const g = await ag.checkAccess({ userId: u.id, ip: "203.0.113.7" });
    assert.equal(g.allowed, false);
    assert.equal(g.reason, "ACCOUNT_LOCKED");
    await ra.unlockUser(u.id);
    assert.equal((await ag.checkAccess({ userId: u.id })).allowed, true);
  } finally {
    await pool.query(`DELETE FROM login_attempts WHERE email=$1`, [u.email]);
    await pool.query(`DELETE FROM security_events WHERE user_id=$1`, [u.id]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [u.id]);
    await pool.query(`DELETE FROM ip_blocklist WHERE ip_address='203.0.113.7'`);
  }
});

test("credential stuffing from one IP blocks the IP; loopback is never auto-blocked", opts, async () => {
  const { pool, td, ag, bl } = await load();
  const ip = "198.51.100.9";
  const emails = Array.from({ length: 5 }, (_, i) => `stuff${i}-${Date.now()}@t.com`);
  try {
    let last;
    for (const email of emails) last = await td.recordFailedLogin({ email, ip });
    assert.ok(last.threats.includes("CREDENTIAL_STUFFING"));
    assert.ok(last.actions.includes("IP_BLOCKED"));
    assert.equal((await ag.checkAccess({ ip: `::ffff:${ip}` })).reason, "IP_BLOCKED"); // IPv4-mapped form
    for (const email of emails) await td.recordFailedLogin({ email, ip: "127.0.0.1" });
    assert.equal(await bl.isIpBlocked("127.0.0.1"), false);
  } finally {
    await pool.query(`DELETE FROM login_attempts WHERE email = ANY($1)`, [emails]);
    await pool.query(`DELETE FROM login_attempts WHERE ip_address='127.0.0.1'`);
    await pool.query(`DELETE FROM ip_blocklist WHERE ip_address='198.51.100.9'`);
  }
});

test("BLOCK decision alerts, logs ACCESS_BLOCKED, and 3 blocks auto-suspend the user", opts, async () => {
  const { pool, ra, ag } = await load();
  const u = await mkUser(pool, "susp");
  const ctx = { userId: u.id, email: u.email, ip: "192.0.2.50" };
  const risk = { score: 95, decision: "BLOCK", reasons: ["test"] };
  try {
    const first = await ra.applyResponse(ctx, risk);
    assert.equal(first.allowed, false);
    assert.deepEqual(first.actions, ["USER_ALERTED", "ACCESS_BLOCKED"]);
    await ra.applyResponse(ctx, risk);
    const third = await ra.applyResponse(ctx, risk);
    assert.ok(third.actions.includes("ACCOUNT_SUSPENDED"));
    assert.equal((await ag.checkAccess({ userId: u.id })).reason, "ACCOUNT_SUSPENDED");
    const out = await ra.unlockUser(u.id);
    assert.equal(out.reactivated, true);
  } finally {
    await pool.query(`DELETE FROM security_events WHERE user_id=$1`, [u.id]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [u.id]);
  }
});

after(async () => {
  if (!enabled) return;
  const pool = (await import("../../src/config/database.js")).default;
  // events logged by these tests (user-less ones survive user deletion)
  await pool.query(`DELETE FROM security_events WHERE ip_address = ANY($1::inet[])`,
    [["203.0.113.7", "198.51.100.9", "192.0.2.50", "127.0.0.1"]]);
  await pool.end();
});
