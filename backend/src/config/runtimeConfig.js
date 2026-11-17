const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be configured`);
  return value;
};

const parseUrl = (name, value) => {
  try {
    return new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL`);
  }
};

export const validateProductionConfig = () => {
  if (process.env.NODE_ENV !== "production") return;

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  const databaseUrl = parseUrl("DATABASE_URL", required("DATABASE_URL"));
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("DATABASE_URL must use PostgreSQL");
  }
  const databaseHost = databaseUrl.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (["localhost", "127.0.0.1", "::1"].includes(databaseHost)) {
    throw new Error("Production DATABASE_URL cannot point to localhost");
  }
  if (!["require", "verify-ca", "verify-full"].includes(databaseUrl.searchParams.get("sslmode"))) {
    throw new Error("DATABASE_URL must require TLS with sslmode=require or stricter");
  }

  const frontendValue = required("FRONTEND_URL");
  const frontendUrl = parseUrl("FRONTEND_URL", frontendValue);
  if (frontendUrl.protocol !== "https:" || frontendUrl.origin !== frontendValue) {
    throw new Error("FRONTEND_URL must be an HTTPS origin without a path");
  }

  const rpId = required("WEBAUTHN_RP_ID").toLowerCase();
  required("WEBAUTHN_RP_NAME");
  const rpOriginValue = required("WEBAUTHN_ORIGIN");
  const rpOrigin = parseUrl("WEBAUTHN_ORIGIN", rpOriginValue);
  if (rpOrigin.protocol !== "https:" || rpOrigin.origin !== rpOriginValue || rpOrigin.origin !== frontendUrl.origin) {
    throw new Error("WEBAUTHN_ORIGIN must be the exact HTTPS frontend origin");
  }
  if (rpId === "localhost" || rpId === "127.0.0.1" ||
      !(rpOrigin.hostname === rpId || rpOrigin.hostname.endsWith(`.${rpId}`))) {
    throw new Error("WEBAUTHN_RP_ID must be a valid production parent domain for WEBAUTHN_ORIGIN");
  }

  const throttleSecret = required("LOGIN_THROTTLE_SECRET");
  if (throttleSecret.length < 32 || /^replace[-_]/i.test(throttleSecret)) {
    throw new Error("LOGIN_THROTTLE_SECRET must be replaced with a random secret of at least 32 characters");
  }
};
