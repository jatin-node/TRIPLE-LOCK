import test from "node:test";
import assert from "node:assert/strict";
import { validateProductionConfig } from "../src/config/runtimeConfig.js";

const withEnvironment = async (values, operation) => {
  const previous = new Map(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await operation();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

test("production config refuses missing security and database configuration", async () => {
  await withEnvironment({
    NODE_ENV: "production",
    DATABASE_URL: undefined,
    FRONTEND_URL: undefined,
    WEBAUTHN_RP_ID: undefined,
    WEBAUTHN_RP_NAME: undefined,
    WEBAUTHN_ORIGIN: undefined,
    LOGIN_THROTTLE_SECRET: undefined,
  }, async () => {
    assert.throws(validateProductionConfig, /DATABASE_URL must be configured/);
  });
});

test("production config accepts matching HTTPS app and WebAuthn origins with TLS PostgreSQL", async () => {
  await withEnvironment({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://app:secret@db.example.test/triple_lock?sslmode=verify-full",
    FRONTEND_URL: "https://auth.example.test",
    WEBAUTHN_RP_ID: "example.test",
    WEBAUTHN_RP_NAME: "TRIPLE-LOCK",
    WEBAUTHN_ORIGIN: "https://auth.example.test",
    LOGIN_THROTTLE_SECRET: "unit-test-secret-that-is-at-least-32-characters",
  }, async () => {
    assert.doesNotThrow(validateProductionConfig);
  });
});
