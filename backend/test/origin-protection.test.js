import test from "node:test";
import assert from "node:assert/strict";
import { requireTrustedOrigin } from "../src/middleware/originProtection.js";

const run = (method, origin, nodeEnv = "test") => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFrontendUrl = process.env.FRONTEND_URL;
  process.env.NODE_ENV = nodeEnv;
  process.env.FRONTEND_URL = "https://auth.example.test";
  const req = { method, get: (name) => name === "origin" ? origin : undefined };
  const response = {
    statusCode: 200,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.payload = value; return this; },
  };
  let nextCalled = false;
  try {
    requireTrustedOrigin(req, response, () => { nextCalled = true; });
    return { response, nextCalled };
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousFrontendUrl;
  }
};

test("mutating API requests accept the configured origin and reject other origins", () => {
  assert.equal(run("POST", "https://auth.example.test").nextCalled, true);
  const rejected = run("DELETE", "https://attacker.example.test");
  assert.equal(rejected.nextCalled, false);
  assert.equal(rejected.response.statusCode, 403);
});

test("production mutating requests without an Origin header are rejected", () => {
  const result = run("POST", undefined, "production");
  assert.equal(result.nextCalled, false);
  assert.equal(result.response.statusCode, 403);
});

test("safe methods do not require an Origin header", () => {
  assert.equal(run("GET", undefined, "production").nextCalled, true);
});
