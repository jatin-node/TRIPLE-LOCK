import { createHash } from "node:crypto";
import { findActiveSession } from "../models/sessionModel.js";

export const SESSION_COOKIE_NAME = "triple_lock_session";

export const hashSessionToken = (token) =>
  createHash("sha256").update(token).digest("hex");

const readCookie = (request, name) => {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;

  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0) continue;

    if (cookie.slice(0, separator).trim() === name) {
      return cookie.slice(separator + 1).trim();
    }
  }

  return null;
};

export const requireSession = async (req, res, next) => {
  try {
    const token = readCookie(req, SESSION_COOKIE_NAME);
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const session = await findActiveSession(hashSessionToken(token));
    if (!session) {
      res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
      return res.status(401).json({
        success: false,
        message: "Your session has expired. Please sign in again.",
      });
    }

    req.user = {
      id: session.user_id,
      name: session.name,
      email: session.email,
      role: session.role,
      sessionId: session.session_id,
    };
    req.sessionTokenHash = hashSessionToken(token);
    return next();
  } catch (error) {
    return next(error);
  }
};

export const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
});

export const setSessionCookie = (res, token, expiresAt) => {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...sessionCookieOptions(),
    expires: expiresAt,
  });
};
