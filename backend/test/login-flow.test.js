// End-to-end sign-in tests: real Express app + real Postgres + software authenticator.
// Needs a LOCAL database (never the shared Neon DB):
//   RUN_DB_TESTS=1 DATABASE_URL=postgresql://...localhost... npm run test:login
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { SoftAuthenticator } from "./helpers/softAuthenticator.js";

const url = process.env.DATABASE_URL || "";
const isLocalPostgres = (() => {
  try {
    const parsed = new URL(url);
    return ["postgres:", "postgresql:"].includes(parsed.protocol)
      && ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
})();
const enabled = process.env.RUN_DB_TESTS === "1" && isLocalPostgres;
const opts = { skip: enabled ? false : "requires RUN_DB_TESTS=1 and a localhost PostgreSQL DATABASE_URL" };

const PASSWORD = "correct horse battery staple";
let env;
const createdEmails = new Set();
const setup = async () => {
  if (env) return env;
  Object.assign(process.env, { NODE_ENV: "test", WEBAUTHN_RP_ID: "localhost", WEBAUTHN_ORIGIN: "http://localhost:5173" });
  const app = (await import("../src/app.js")).default;
  const pool = (await import("../src/config/database.js")).default;
  const throttle = await import("../src/utils/loginThrottle.js");
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  env = { pool, throttle, server, base: `http://127.0.0.1:${server.address().port}/api` };
  return env;
};

// Tiny HTTP client with a cookie jar, like a browser.
const client = () => {
  const jar = new Map();
  const call = async (method, path, body) => {
    const { base } = await setup();
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";");
      const [k, v] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
      if (!v || attrs.some((a) => /max-age=0/i.test(a)) || /expires=Thu, 01 Jan 1970/i.test(line)) jar.delete(k);
      else jar.set(k, v);
    }
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  return { call, jar };
};

const newUser = async (tag) => {
  const email = `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@t.com`;
  createdEmails.add(email);
  const c = client();
  const r = await c.call("POST", "/auth/register", { name: `User ${tag}`, email, password: PASSWORD });
  assert.equal(r.status, 201);
  return { email, userId: r.body.data.user.id };
};

// Password step + first device enrolment, returning a signed-in client and its authenticator.
const enrolledUser = async (tag) => {
  const { email, userId } = await newUser(tag);
  const c = client();
  const auth = new SoftAuthenticator();
  assert.equal((await c.call("POST", "/auth/login", { email, password: PASSWORD })).body.data.nextStep, "DEVICE_ENROLLMENT");
  const opt = await c.call("POST", "/auth/login/enroll/options");
  const ver = await c.call("POST", "/auth/login/enroll/verify", { response: auth.register(opt.body.data), deviceName: "Test laptop" });
  assert.equal(ver.status, 201);
  return { email, userId, auth };
};

after(async () => {
  if (!env) return;
  const client = await env.pool.connect();
  try {
    if (createdEmails.size) {
      await client.query("BEGIN");
      const users = await client.query("SELECT id FROM users WHERE email = ANY($1::text[])", [[...createdEmails]]);
      const userIds = users.rows.map((row) => row.id);
      const throttleKeys = [...createdEmails].map((email) => env.throttle.hashThrottleBucket("account", email));
      throttleKeys.push(env.throttle.hashThrottleBucket("ip", "::ffff:127.0.0.1"));
      throttleKeys.push(env.throttle.hashThrottleBucket("ip", "127.0.0.1"));
      await client.query("DELETE FROM login_attempt_buckets WHERE bucket_hash = ANY($1::text[])", [throttleKeys]);
      if (userIds.length) {
        await client.query("DELETE FROM sessions WHERE user_id = ANY($1::uuid[])", [userIds]);
        await client.query("DELETE FROM security_events WHERE user_id = ANY($1::uuid[])", [userIds]);
        await client.query("DELETE FROM otp_challenges WHERE user_id = ANY($1::uuid[])", [userIds]);
        await client.query("DELETE FROM auth_transactions WHERE user_id = ANY($1::uuid[])", [userIds]);
        await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [userIds]);
      }
      await client.query("COMMIT");
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await new Promise((resolve) => env.server.close(resolve));
    await env.pool.end();
  }
});

test("wrong password and unknown email get the same generic 401", opts, async () => {
  const { email } = await newUser("badpw");
  const c = client();
  const wrong = await c.call("POST", "/auth/login", { email, password: "definitely wrong password" });
  const unknown = await c.call("POST", "/auth/login", { email: "nobody-e2e@t.com", password: "definitely wrong password" });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.message, unknown.body.message);
  assert.equal((await c.call("GET", "/auth/session")).status, 401);
});

test("password alone never creates a session", opts, async () => {
  const { email } = await newUser("pwonly");
  const c = client();
  const r = await c.call("POST", "/auth/login", { email, password: PASSWORD });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.nextStep, "DEVICE_ENROLLMENT");
  assert.ok(c.jar.has("triple_lock_pending_login") && !c.jar.has("triple_lock_session"));
  assert.equal((await c.call("GET", "/auth/session")).status, 401);
  assert.equal((await c.call("GET", "/devices")).status, 401);
});

test("first sign-in: password then enrol the first device signs the user in", opts, async () => {
  const { email, userId } = await newUser("first");
  const c = client();
  const auth = new SoftAuthenticator();
  await c.call("POST", "/auth/login", { email, password: PASSWORD });
  const opt = await c.call("POST", "/auth/login/enroll/options");
  assert.equal(opt.status, 200);
  const ver = await c.call("POST", "/auth/login/enroll/verify", { response: auth.register(opt.body.data), deviceName: "My laptop" });
  assert.equal(ver.status, 201);
  assert.equal(ver.body.data.user.email, email);
  assert.ok(c.jar.has("triple_lock_session") && !c.jar.has("triple_lock_pending_login"));
  assert.equal((await c.call("GET", "/auth/session")).body.data.user.id, userId);
  const devices = (await c.call("GET", "/devices")).body.data.devices;
  assert.equal(devices.length, 1);
  assert.equal(devices[0].device_name, "My laptop");
  const tx = (await env.pool.query(`SELECT status, completed_factors, device_id FROM auth_transactions WHERE user_id=$1 AND purpose='LOGIN' AND status='COMPLETED'`, [userId])).rows[0];
  assert.deepEqual(tx.completed_factors, ["PASSWORD", "WEBAUTHN"]);
  assert.equal(tx.device_id, devices[0].id);
});

test("returning sign-in: password then the registered device", opts, async () => {
  const { email, auth } = await enrolledUser("return");
  const c = client();
  const step1 = await c.call("POST", "/auth/login", { email, password: PASSWORD });
  assert.equal(step1.body.data.nextStep, "DEVICE_VERIFICATION");
  const opt = await c.call("POST", "/auth/login/device/options");
  assert.equal(opt.body.data.allowCredentials[0].id, auth.id);
  const ver = await c.call("POST", "/auth/login/device/verify", { response: auth.authenticate(opt.body.data) });
  assert.equal(ver.status, 200);
  assert.equal((await c.call("GET", "/auth/session")).status, 200);
  const row = (await env.pool.query(`SELECT sign_count FROM webauthn_credentials WHERE credential_id=$1`, [auth.id])).rows[0];
  assert.equal(Number(row.sign_count), 1);
  const s = (await env.pool.query(`SELECT device_id FROM sessions WHERE user_id=(SELECT id FROM users WHERE email=$1) ORDER BY created_at DESC LIMIT 1`, [email])).rows[0];
  assert.ok(s.device_id, "session is linked to the device");
});

test("a stolen password cannot enrol an attacker's device on an account that has a passkey", opts, async () => {
  const { email } = await enrolledUser("steal");
  const attacker = client();
  const evil = new SoftAuthenticator();
  const step1 = await attacker.call("POST", "/auth/login", { email, password: PASSWORD });
  assert.equal(step1.body.data.nextStep, "DEVICE_VERIFICATION");
  assert.equal((await attacker.call("POST", "/auth/login/enroll/options")).status, 403);
  const fakeOptions = { challenge: "A".repeat(43) };
  assert.equal((await attacker.call("POST", "/auth/login/enroll/verify", { response: evil.register(fakeOptions) })).status, 403);
  assert.equal((await attacker.call("GET", "/auth/session")).status, 401);
});

test("another person's passkey cannot complete my sign-in", opts, async () => {
  const victim = await enrolledUser("victim");
  const other = await enrolledUser("other");
  const c = client();
  await c.call("POST", "/auth/login", { email: victim.email, password: PASSWORD });
  const opt = await c.call("POST", "/auth/login/device/options");
  const ver = await c.call("POST", "/auth/login/device/verify", { response: other.auth.authenticate(opt.body.data) });
  assert.equal(ver.status, 401);
  assert.equal((await c.call("GET", "/auth/session")).status, 401);
  // the failed attempt also kills the pending sign-in
  assert.equal((await c.call("POST", "/auth/login/device/options")).status, 401);
});

test("forged signature and replayed assertions are rejected", opts, async () => {
  const { email, auth } = await enrolledUser("forge");
  let c = client();
  await c.call("POST", "/auth/login", { email, password: PASSWORD });
  let opt = await c.call("POST", "/auth/login/device/options");
  assert.equal((await c.call("POST", "/auth/login/device/verify", { response: auth.authenticate(opt.body.data, { tamper: true }) })).status, 401);

  c = client();
  await c.call("POST", "/auth/login", { email, password: PASSWORD });
  opt = await c.call("POST", "/auth/login/device/options");
  const good = auth.authenticate(opt.body.data);
  assert.equal((await c.call("POST", "/auth/login/device/verify", { response: good })).status, 200);
  const c2 = client();
  await c2.call("POST", "/auth/login", { email, password: PASSWORD });
  assert.equal((await c2.call("POST", "/auth/login/device/verify", { response: good })).status, 401, "replay on a fresh sign-in");
});

test("device step needs the password step first", opts, async () => {
  const c = client();
  for (const path of ["device/options", "device/verify", "enroll/options", "enroll/verify"]) {
    assert.equal((await c.call("POST", `/auth/login/${path}`)).status, 401, path);
  }
});

test("revoking the only device lets the user enrol a replacement after the password", opts, async () => {
  const { email, auth } = await enrolledUser("revoke");
  const c = client();
  await c.call("POST", "/auth/login", { email, password: PASSWORD });
  let opt = await c.call("POST", "/auth/login/device/options");
  await c.call("POST", "/auth/login/device/verify", { response: auth.authenticate(opt.body.data) });
  const [device] = (await c.call("GET", "/devices")).body.data.devices;
  assert.equal((await c.call("DELETE", `/devices/${device.id}`)).status, 200);
  assert.equal((await c.call("GET", "/auth/session")).status, 401, "its session died with the device");

  const again = client();
  const replacement = new SoftAuthenticator();
  assert.equal((await again.call("POST", "/auth/login", { email, password: PASSWORD })).body.data.nextStep, "DEVICE_ENROLLMENT");
  opt = await again.call("POST", "/auth/login/enroll/options");
  assert.equal((await again.call("POST", "/auth/login/enroll/verify", { response: replacement.register(opt.body.data) })).status, 201);
});

test("repeated wrong passwords are throttled; success resets the account counter", opts, async () => {
  const { email } = await newUser("throttle");
  await setup();
  const c = client();
  for (let i = 0; i < 4; i++) {
    assert.equal((await c.call("POST", "/auth/login", { email, password: "wrong password here" })).status, 401);
  }
  assert.equal((await c.call("POST", "/auth/login", { email, password: PASSWORD })).status, 200);
  assert.equal((await c.call("POST", "/auth/login/cancel")).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await c.call("POST", "/auth/login", { email, password: "wrong password here" })).status, 401);
  const blocked = await c.call("POST", "/auth/login", { email, password: PASSWORD });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
});

test("suspended accounts cannot sign in even with the right password", opts, async () => {
  const { email, userId } = await newUser("susp");
  await env.pool.query(`UPDATE users SET status='SUSPENDED' WHERE id=$1`, [userId]);
  const r = await client().call("POST", "/auth/login", { email, password: PASSWORD });
  assert.equal(r.status, 403);
});

test("logout ends the session", opts, async () => {
  const { email, auth } = await enrolledUser("logout");
  const c = client();
  await c.call("POST", "/auth/login", { email, password: PASSWORD });
  const opt = await c.call("POST", "/auth/login/device/options");
  await c.call("POST", "/auth/login/device/verify", { response: auth.authenticate(opt.body.data) });
  assert.equal((await c.call("POST", "/auth/logout")).status, 200);
  assert.equal((await c.call("GET", "/auth/session")).status, 401);
});

test("existing passkey-only (discoverable) sign-in still works", opts, async () => {
  const { auth } = await enrolledUser("discover");
  const c = client();
  const opt = await c.call("POST", "/auth/webauthn/authentication/options");
  assert.equal(opt.status, 200);
  const ver = await c.call("POST", "/auth/webauthn/authentication/verify", { response: auth.authenticate(opt.body.data) });
  assert.equal(ver.status, 200);
  assert.equal((await c.call("GET", "/auth/session")).status, 200);
});
