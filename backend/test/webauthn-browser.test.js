import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";

const rpID = "localhost";
const rpName = "TRIPLE-LOCK Browser Test";
const challengeLifetimeMs = 30_000;
const challenges = new Map();
let credential = null;
let expectedOrigin;
let vite;

const challengeFrom = (response) => {
  const clientData = JSON.parse(
    Buffer.from(response?.response?.clientDataJSON || "", "base64url").toString("utf8")
  );
  return clientData.challenge;
};

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

const readJson = async (req) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  if (body.length > 100_000) throw new Error("Request too large");
  return JSON.parse(body || "{}");
};

const consumeChallenge = (challenge, purpose) => {
  const entry = challenges.get(challenge);
  if (!entry || entry.purpose !== purpose || entry.consumed || entry.expiresAt <= Date.now()) {
    return null;
  }
  entry.consumed = true;
  return entry;
};

const createOptionsServer = () =>
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end("<!doctype html><html><head><title>Passkey browser test</title></head><body>Passkey browser test</body></html>");
        return;
      }
      if (req.method === "GET" && url.pathname === "/registration/options") {
        const options = await generateRegistrationOptions({
          rpName,
          rpID,
          userID: Buffer.from("9b4d4a8d4ad745bc8a52a392a1234567", "hex"),
          userName: "browser-test@example.test",
          userDisplayName: "Browser Test",
          attestationType: "none",
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
          excludeCredentials: credential
            ? [{ id: credential.id, transports: credential.transports }]
            : [],
        });
        challenges.set(options.challenge, {
          purpose: "REGISTRATION",
          expiresAt: Date.now() + challengeLifetimeMs,
          consumed: false,
        });
        return json(res, 200, options);
      }
      if (req.method === "POST" && url.pathname === "/registration/verify") {
        const response = await readJson(req);
        const challenge = challengeFrom(response);
        const pending = consumeChallenge(challenge, "REGISTRATION");
        if (!pending) return json(res, 400, { success: false });
        const verification = await verifyRegistrationResponse({
          response,
          expectedChallenge: challenge,
          expectedOrigin,
          expectedRPID: rpID,
          requireUserVerification: true,
        });
        if (!verification.verified || !verification.registrationInfo) {
          return json(res, 400, { success: false });
        }
        const saved = verification.registrationInfo.credential;
        if (credential && credential.id === saved.id) return json(res, 409, { success: false });
        credential = {
          id: saved.id,
          publicKey: saved.publicKey,
          counter: saved.counter,
          transports: saved.transports || [],
        };
        return json(res, 201, { success: true });
      }
      if (req.method === "GET" && url.pathname === "/authentication/options") {
        const options = await generateAuthenticationOptions({
          rpID,
          userVerification: "required",
        });
        challenges.set(options.challenge, {
          purpose: "AUTHENTICATION",
          expiresAt: url.searchParams.has("expired")
            ? Date.now() - 1
            : Date.now() + challengeLifetimeMs,
          consumed: false,
        });
        return json(res, 200, options);
      }
      if (req.method === "POST" && url.pathname === "/authentication/verify") {
        const response = await readJson(req);
        const challenge = challengeFrom(response);
        const pending = consumeChallenge(challenge, "AUTHENTICATION");
        if (!pending || !credential) return json(res, 400, { success: false });
        const verification = await verifyAuthenticationResponse({
          response,
          expectedChallenge: challenge,
          expectedOrigin,
          expectedRPID: rpID,
          requireUserVerification: true,
          credential,
        });
        if (!verification.verified) return json(res, 400, { success: false });
        credential.counter = verification.authenticationInfo.newCounter;
        return json(res, 200, { success: true, counter: credential.counter });
      }
      return vite.middlewares(req, res, () => json(res, 404, { success: false }));
    } catch {
      return json(res, 400, { success: false });
    }
  });

let server;

test("Chrome virtual authenticator completes passkey ceremonies and rejects replay/failure", {
  timeout: 60_000,
}, async (t) => {
  const executablePath = process.env.CHROME_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath });
  } catch (error) {
    t.skip(`Chrome could not start (${error.message}). Set CHROME_PATH to a Chrome executable.`);
    return;
  }

  challenges.clear();
  credential = null;
  const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
  const frontendRoot = resolve(repoRoot, "frontend");
  const frontendRequire = createRequire(resolve(frontendRoot, "package.json"));
  const viteEntry = frontendRequire.resolve("vite");
  const { createServer: createViteServer } = await import(pathToFileURL(viteEntry).href);
  vite = await createViteServer({
    root: frontendRoot,
    configFile: false,
    appType: "custom",
    server: { middlewareMode: true },
  });
  server = createOptionsServer();
  server.listen(0);
  await once(server, "listening");
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const browserOrigin = `http://localhost:${port}`;
  expectedOrigin = browserOrigin;
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    try {
      await page.goto(browserOrigin);
    } catch (error) {
      if (String(error).includes("ERR_NETWORK_ACCESS_DENIED")) {
        t.skip("This runtime blocks Chrome access to local test servers; rerun on a machine that permits localhost loopback.");
        return;
      }
      throw error;
    }
    assert.equal(await page.evaluate(() => window.isSecureContext), true);

    // Bad attestation must consume its challenge; a new ceremony must recover.
    let options = await (await fetch(`${origin}/registration/options`)).json();
    let registration = await page.evaluate(async (publicKey) => {
      const helper = await import("/src/services/webauthn.ts");
      return helper.startRegistration(publicKey);
    }, options);
    const originalRegistration = structuredClone(registration);
    registration.response.attestationObject = "AA";
    let response = await fetch(`${origin}/registration/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(registration),
    });
    assert.equal(response.status, 400);
    response = await fetch(`${origin}/registration/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(originalRegistration),
    });
    assert.equal(response.status, 400, "failed registration nonce cannot be replayed");

    options = await (await fetch(`${origin}/registration/options`)).json();
    registration = await page.evaluate(async (publicKey) => {
      const helper = await import("/src/services/webauthn.ts");
      return helper.startRegistration(publicKey);
    }, options);
    response = await fetch(`${origin}/registration/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(registration),
    });
    assert.equal(response.status, 201, "fresh registration succeeds after failure");

    options = await (await fetch(`${origin}/registration/options`)).json();
    assert.ok(options.excludeCredentials?.some((item) => item.id === credential.id));

    options = await (await fetch(`${origin}/authentication/options`)).json();
    assert.equal(options.allowCredentials, undefined, "sign-in uses discoverable credentials");
    let assertion = await page.evaluate(async (publicKey) => {
      const helper = await import("/src/services/webauthn.ts");
      return helper.startAuthentication(publicKey);
    }, options);
    response = await fetch(`${origin}/authentication/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(assertion),
    });
    assert.equal(response.status, 200, "passkey authentication succeeds in Chrome");
    const successfulAuthentication = await response.json();
    assert.ok(successfulAuthentication.counter > 0, "authenticator signature counter is advanced");

    response = await fetch(`${origin}/authentication/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(assertion),
    });
    assert.equal(response.status, 400, "successful authentication nonce cannot be replayed");

    options = await (await fetch(`${origin}/authentication/options`)).json();
    assertion = await page.evaluate(async (publicKey) => {
      const helper = await import("/src/services/webauthn.ts");
      return helper.startAuthentication(publicKey);
    }, options);
    const validAssertion = structuredClone(assertion);
    assertion.response.signature = "AA";
    response = await fetch(`${origin}/authentication/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(assertion),
    });
    assert.equal(response.status, 400, "tampered signature is rejected");
    response = await fetch(`${origin}/authentication/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validAssertion),
    });
    assert.equal(response.status, 400, "failed authentication nonce cannot be replayed");

    options = await (await fetch(`${origin}/authentication/options?expired=1`)).json();
    assertion = await page.evaluate(async (publicKey) => {
      const helper = await import("/src/services/webauthn.ts");
      return helper.startAuthentication(publicKey);
    }, options);
    response = await fetch(`${origin}/authentication/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(assertion),
    });
    assert.equal(response.status, 400, "expired challenge is rejected");

    options = await (await fetch(`${origin}/authentication/options`)).json();
    assertion = await page.evaluate(async (publicKey) => {
      const helper = await import("/src/services/webauthn.ts");
      return helper.startAuthentication(publicKey);
    }, options);
    response = await fetch(`${origin}/authentication/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(assertion),
    });
    assert.equal(response.status, 200, "a fresh passkey ceremony recovers after failures");
  } finally {
    await context.close();
    await browser.close();
    server.close();
    await once(server, "close");
    await vite.close();
  }
});
