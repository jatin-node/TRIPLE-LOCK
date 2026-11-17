import { beginPasswordLogin, registerUser } from "../services/userService.js";
import { createAuthenticationOptions, createRegistrationOptions, verifyAuthentication, verifyRegistration } from "../services/webauthnService.js";
import { PENDING_LOGIN_COOKIE_NAME, pendingLoginCookieOptions } from "../middleware/pendingLoginMiddleware.js";
import { setSessionCookie } from "../middleware/sessionMiddleware.js";
import { failPendingPasswordLogin } from "../models/webauthnModel.js";

export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};

    const user = await registerUser({ name, email, password });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: { user },
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    next(error);
  }
};

const clearPendingCookie = (res) => res.clearCookie(PENDING_LOGIN_COOKIE_NAME, pendingLoginCookieOptions());

export const passwordLogin = async (req, res, next) => {
  try {
    const result = await beginPasswordLogin({ ...req.body, req });
    res.cookie(PENDING_LOGIN_COOKIE_NAME, result.transaction.id, {
      ...pendingLoginCookieOptions(), expires: result.transaction.expires_at,
    });
    return res.status(200).json({
      success: true,
      message: "Password verified",
      data: { nextStep: result.nextStep, user: result.user },
    });
  } catch (error) {
    if (error.statusCode) {
      if (error.retryAfterSec) res.set("Retry-After", String(error.retryAfterSec));
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    return next(error);
  }
};

export const loginDeviceOptions = async (req, res, next) => {
  try {
    const result = await createAuthenticationOptions({ userId: req.pendingLogin.user.id, authTransactionId: req.pendingLogin.id });
    return res.status(200).json({ success: true, message: "Device verification options created", data: result.options });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
};

export const loginDeviceVerify = async (req, res, next) => {
  try {
    const result = await verifyAuthentication({
      response: req.body?.response, req,
      userId: req.pendingLogin.user.id,
      authTransactionId: req.pendingLogin.id,
    });
    setSessionCookie(res, result.token, result.expiresAt);
    clearPendingCookie(res);
    return res.status(200).json({ success: true, message: "Authentication successful", data: { user: result.user } });
  } catch (error) {
    if (error.statusCode) {
      if (error.statusCode === 401) clearPendingCookie(res);
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    return next(error);
  }
};

export const loginEnrollOptions = async (req, res, next) => {
  try {
    const options = await createRegistrationOptions(req.pendingLogin.user, {
      authTransactionId: req.pendingLogin.id,
      firstDeviceOnly: true,
    });
    return res.status(200).json({ success: true, message: "Device enrollment options created", data: options });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
};

export const loginEnrollVerify = async (req, res, next) => {
  try {
    const result = await verifyRegistration({
      user: req.pendingLogin.user, response: req.body?.response,
      deviceName: req.body?.deviceName, req, completeLogin: true,
      authTransactionId: req.pendingLogin.id,
      firstDeviceOnly: true,
    });
    setSessionCookie(res, result.token, result.expiresAt);
    clearPendingCookie(res);
    return res.status(201).json({ success: true, message: "Device enrolled and authentication successful", data: { user: req.pendingLogin.user, device: result.device } });
  } catch (error) {
    if (error.statusCode) {
      if (error.statusCode === 401) clearPendingCookie(res);
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    return next(error);
  }
};

export const cancelPasswordLogin = async (req, res, next) => {
  try {
    await failPendingPasswordLogin(req.pendingLogin.id);
    clearPendingCookie(res);
    return res.status(200).json({ success: true, message: "Sign-in attempt canceled" });
  } catch (error) {
    return next(error);
  }
};
