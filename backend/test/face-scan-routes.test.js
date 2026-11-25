import test from "node:test";
import assert from "node:assert/strict";
import webauthnRoutes from "../src/routes/webauthnRoutes.js";

const routePaths = webauthnRoutes.stack
  .filter((layer) => layer.route)
  .map((layer) => layer.route.path);

test("face scan endpoints are registered", () => {
  assert.ok(routePaths.includes("/face-scan/options"));
  assert.ok(routePaths.includes("/face-scan/verify"));
});

test("signup credential setup endpoints are registered", () => {
  assert.ok(routePaths.includes("/register/signup/options"));
  assert.ok(routePaths.includes("/register/signup/verify"));
});
