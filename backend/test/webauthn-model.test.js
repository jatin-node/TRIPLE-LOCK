import test from "node:test";
import assert from "node:assert/strict";
import {
  completeChallenge,
  getCredentialById,
  getPendingChallenge,
  getUserCredentials,
  listDevices,
  revokeDevice,
  updateCredentialUse,
} from "../src/models/webauthnModel.js";

const fakeClient = (responses = []) => {
  const calls = [];
  return {
    calls,
    async query(sql, values = []) {
      calls.push({ sql, values });
      return responses.shift() || { rows: [] };
    },
  };
};

test("pending challenges must be unexpired, unused, pending and purpose scoped", async () => {
  const client = fakeClient([{ rows: [{ id: "challenge-row" }] }]);
  const challenge = await getPendingChallenge(client, {
    challenge: "nonce",
    userId: "user-1",
    purpose: "REGISTRATION",
  });

  assert.equal(challenge.id, "challenge-row");
  const { sql, values } = client.calls[0];
  assert.match(sql, /wc\.consumed_at IS NULL/);
  assert.match(sql, /wc\.expires_at > NOW\(\)/);
  assert.match(sql, /auth_tx\.status = 'PENDING'/);
  assert.match(sql, /wc\.purpose = \$2/);
  assert.match(sql, /wc\.user_id = \$3/);
  assert.match(sql, /FOR UPDATE OF wc, auth_tx/);
  assert.deepEqual(values, ["nonce", "REGISTRATION", "user-1"]);
});

test("challenge consumption is conditional and references one row", async () => {
  const client = fakeClient();
  await completeChallenge(client, "challenge-row");
  assert.match(client.calls[0].sql, /SET consumed_at = NOW\(\)/);
  assert.match(client.calls[0].sql, /consumed_at IS NULL/);
  assert.deepEqual(client.calls[0].values, ["challenge-row"]);
});

test("credential lookup excludes suspended accounts and revoked devices", async () => {
  const client = fakeClient([{ rows: [] }]);
  const row = await getCredentialById("credential-1", client);
  assert.equal(row, null);
  assert.match(client.calls[0].sql, /u\.status = 'ACTIVE'/);
  assert.match(client.calls[0].sql, /d\.revoked_at IS NULL/);
  assert.deepEqual(client.calls[0].values, ["credential-1"]);
});

test("registration options only exclude the current user's active credentials", async () => {
  const client = fakeClient([{ rows: [] }]);
  await getUserCredentials("user-1", client);
  assert.match(client.calls[0].sql, /user_id = \$1/);
  assert.match(client.calls[0].sql, /d\.revoked_at IS NULL/);
  assert.deepEqual(client.calls[0].values, ["user-1"]);
});

test("device listing is restricted to the owner's non-revoked devices", async () => {
  const client = fakeClient([{ rows: [] }]);
  await listDevices("user-1", client);
  assert.match(client.calls[0].sql, /d\.user_id = \$1 AND d\.revoked_at IS NULL/);
  assert.deepEqual(client.calls[0].values, ["user-1"]);
});

test("credential use updates are owner and revocation scoped", async () => {
  const client = fakeClient([
    { rows: [{ device_id: "device-1" }] },
    { rows: [] },
  ]);
  const updated = await updateCredentialUse(client, {
    credentialId: "cred-1",
    signCount: 4,
    userId: "user-1",
  });
  const revoked = await updateCredentialUse(client, {
    credentialId: "cred-2",
    signCount: 5,
    userId: "user-1",
  });

  assert.equal(updated, true);
  assert.equal(revoked, false);
  assert.match(client.calls[0].sql, /credential_id = \$1 AND user_id = \$3/);
  assert.match(client.calls[0].sql, /d\.revoked_at IS NULL/);
  assert.deepEqual(client.calls[0].values, ["cred-1", "4", "user-1"]);
  assert.match(client.calls[1].sql, /UPDATE devices SET last_seen_at/);
  assert.match(client.calls[2].sql, /credential_id = \$1 AND user_id = \$3/);
});

test("device revocation is owner scoped and atomically revokes sessions and credential", async () => {
  const client = fakeClient([
    { rows: [{ id: "device-1" }] },
    { rows: [] },
    { rows: [] },
  ]);
  const transactionRunner = (operation) => operation(client);

  const revoked = await revokeDevice("user-1", "device-1", transactionRunner);
  assert.equal(revoked, true);
  assert.equal(client.calls.length, 3);
  assert.match(client.calls[0].sql, /WHERE id = \$1 AND user_id = \$2 AND revoked_at IS NULL/);
  assert.deepEqual(client.calls[0].values, ["device-1", "user-1"]);
  assert.match(client.calls[1].sql, /UPDATE sessions[\s\S]*WHERE device_id = \$1 AND revoked_at IS NULL/);
  assert.match(client.calls[2].sql, /DELETE FROM webauthn_credentials[\s\S]*WHERE device_id = \$1 AND user_id = \$2/);
  assert.deepEqual(client.calls[2].values, ["device-1", "user-1"]);
});

test("device revocation does not touch sessions when device is not owned or already revoked", async () => {
  const client = fakeClient([{ rows: [] }]);
  const revoked = await revokeDevice("user-2", "device-1", (operation) => operation(client));
  assert.equal(revoked, false);
  assert.equal(client.calls.length, 1);
});
