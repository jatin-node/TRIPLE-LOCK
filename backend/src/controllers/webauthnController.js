import { revokeSession } from "../models/sessionModel.js";
import { listDevices, revokeDevice } from "../models/webauthnModel.js";
import {
  createAuthenticationOptions,
  createRegistrationOptions,
  verifyAuthentication,
  verifyRegistration,
} from "../services/webauthnService.js";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
  setSessionCookie,
} from "../middleware/sessionMiddleware.js";

const sendError = (error, res, next) => {
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }
  return next(error);
};

export const registrationOptions = async (req, res, next) => {
  try {
    const options = await createRegistrationOptions(req.user);
    return res.status(200).json({
      success: true,
      message: "Passkey registration options created",
      data: options,
    });
  } catch (error) {
    return sendError(error, res, next);
  }
};

export const registrationVerify = async (req, res, next) => {
  try {
    const { response, deviceName } = req.body || {};
    const device = await verifyRegistration({
      user: req.user,
      response,
      deviceName,
      req,
    });
    return res.status(201).json({
      success: true,
      message: "Passkey registered successfully",
      data: { device },
    });
  } catch (error) {
    return sendError(error, res, next);
  }
};

export const authenticationOptions = async (req, res, next) => {
  try {
    const { options } = await createAuthenticationOptions();
    return res.status(200).json({
      success: true,
      message: "Passkey authentication options created",
      data: options,
    });
  } catch (error) {
    return sendError(error, res, next);
  }
};

export const authenticationVerify = async (req, res, next) => {
  try {
    const { response } = req.body || {};
    const result = await verifyAuthentication({ response, req });
    setSessionCookie(res, result.token, result.expiresAt);
    return res.status(200).json({
      success: true,
      message: "Authentication successful",
      data: { user: result.user },
    });
  } catch (error) {
    return sendError(error, res, next);
  }
};

export const logout = async (req, res, next) => {
  try {
    await revokeSession(req.sessionTokenHash);
    res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
    return res.status(200).json({
      success: true,
      message: "You have been signed out",
    });
  } catch (error) {
    return next(error);
  }
};

export const currentSession = (req, res) =>
  res.status(200).json({
    success: true,
    message: "Session retrieved",
    data: {
      user: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
      },
    },
  });

export const getDevices = async (req, res, next) => {
  try {
    const devices = await listDevices(req.user.id);
    return res.status(200).json({
      success: true,
      message: "Registered devices retrieved",
      data: { devices },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteDevice = async (req, res, next) => {
  try {
    const { deviceId } = req.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid device identifier",
      });
    }

    const revoked = await revokeDevice(req.user.id, deviceId);
    if (!revoked) {
      return res.status(404).json({
        success: false,
        message: "Device not found",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Device revoked successfully",
    });
  } catch (error) {
    return next(error);
  }
};
