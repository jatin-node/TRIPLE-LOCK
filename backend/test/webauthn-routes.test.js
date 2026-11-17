import test from "node:test";
import assert from "node:assert/strict";
import authRoutes from "../src/routes/authRoutes.js";

const routeStack = authRoutes.stack
  .filter((layer) => layer.route)
  .map((layer) => ({
    path: layer.route.path,
    methods: layer.route.methods,
    handlers: layer.route.stack.map((handler) => handler.name),
  }));

test("passkey registration routes require a session", () => {
  for (const path of [
    "/webauthn/registration/options",
    "/webauthn/registration/verify",
  ]) {
    const route = routeStack.find((entry) => entry.path === path);
    assert.ok(route, `${path} is registered`);
    assert.ok(route.handlers.includes("requireSession"), `${path} uses requireSession`);
  }
});

test("passkey authentication options are publicly accessible for discoverable sign-in", () => {
  const route = routeStack.find(
    (entry) => entry.path === "/webauthn/authentication/options"
  );
  assert.ok(route);
  assert.deepEqual(route.handlers, ["authenticationOptions"]);
});

test("device routes require a session", async () => {
  const { default: deviceRoutes } = await import("../src/routes/deviceRoutes.js");
  assert.ok(deviceRoutes.stack.some((layer) => layer.name === "requireSession"));
});
