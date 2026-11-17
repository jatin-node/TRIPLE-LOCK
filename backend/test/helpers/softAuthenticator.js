// A software WebAuthn authenticator (ES256, "none" attestation, user verification on).
// Produces the exact JSON the browser helper sends, so the real server verification runs in tests.
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";

const head = (major, n) =>
  n < 24 ? Buffer.from([(major << 5) | n])
  : n < 256 ? Buffer.from([(major << 5) | 24, n])
  : Buffer.from([(major << 5) | 25, n >> 8, n & 255]);
const cInt = (n) => (n >= 0 ? head(0, n) : head(1, -1 - n));
const cBytes = (b) => Buffer.concat([head(2, b.length), b]);
const cText = (s) => { const b = Buffer.from(s); return Buffer.concat([head(3, b.length), b]); };
const cMap = (pairs) => Buffer.concat([head(5, pairs.length), ...pairs.flat()]);

const b64u = (b) => Buffer.from(b).toString("base64url");
const sha256 = (b) => createHash("sha256").update(b).digest();

export class SoftAuthenticator {
  constructor({ rpId = "localhost", origin = "http://localhost:5173" } = {}) {
    this.rpId = rpId;
    this.origin = origin;
    this.credentialId = randomBytes(32);
    this.counter = 0;
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.privateKey = privateKey;
    const jwk = publicKey.export({ format: "jwk" });
    this.cose = cMap([
      [cInt(1), cInt(2)], [cInt(3), cInt(-7)], [cInt(-1), cInt(1)],
      [cInt(-2), cBytes(Buffer.from(jwk.x, "base64url"))],
      [cInt(-3), cBytes(Buffer.from(jwk.y, "base64url"))],
    ]);
  }

  get id() { return b64u(this.credentialId); }

  clientData(type, challenge) {
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false }));
  }

  // Answers navigator.credentials.create()
  register(options) {
    const authData = Buffer.concat([
      sha256(this.rpId), Buffer.from([0x45]), Buffer.alloc(4),   // UP | UV | AT, counter 0
      Buffer.alloc(16), Buffer.from([this.credentialId.length >> 8, this.credentialId.length & 255]),
      this.credentialId, this.cose,
    ]);
    const attestationObject = cMap([
      [cText("fmt"), cText("none")], [cText("attStmt"), cMap([])], [cText("authData"), cBytes(authData)],
    ]);
    return {
      id: this.id, rawId: this.id, type: "public-key",
      response: {
        attestationObject: b64u(attestationObject),
        clientDataJSON: b64u(this.clientData("webauthn.create", options.challenge)),
        transports: ["internal"],
      },
      clientExtensionResults: {}, authenticatorAttachment: "platform",
    };
  }

  // Answers navigator.credentials.get(). `tamper` simulates a forged signature.
  authenticate(options, { tamper = false } = {}) {
    this.counter += 1;
    const counter = Buffer.alloc(4); counter.writeUInt32BE(this.counter);
    const authData = Buffer.concat([sha256(this.rpId), Buffer.from([0x05]), counter]); // UP | UV
    const clientDataJSON = this.clientData("webauthn.get", options.challenge);
    const signer = createSign("SHA256").update(Buffer.concat([authData, sha256(clientDataJSON)]));
    const signature = signer.sign(this.privateKey);
    if (tamper) signature[signature.length - 1] ^= 0xff;
    return {
      id: this.id, rawId: this.id, type: "public-key",
      response: {
        authenticatorData: b64u(authData), clientDataJSON: b64u(clientDataJSON),
        signature: b64u(signature), userHandle: null,
      },
      clientExtensionResults: {}, authenticatorAttachment: "platform",
    };
  }
}
