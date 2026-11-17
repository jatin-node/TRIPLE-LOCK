import { registerUser } from "../services/userService.js";
import { completeLogin, getSessionUser, login, logout } from "../services/authService.js";
import pool from "../config/database.js";
import { logoutAll } from "../services/accountService.js";

const sessionCookie = "triple_lock_session";
const readCookie = (req, name) => {
  const cookies = (req.headers.cookie || "").split(";");
  const cookie = cookies.find((item) => item.trim().startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.trim().slice(name.length + 1)) : "";
};
const setSessionCookie = (res, token) => res.cookie(sessionCookie, token, {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 12 * 60 * 60 * 1000,
});

export const startLogin = async (req, res, next) => {
  try {
    const result = await login(req.body || {}, req);
    if (result.sessionToken) setSessionCookie(res, result.sessionToken);
    return res.status(200).json({ success: true, message: result.requiresMfa ? "Complete additional verification" : result.requiresMfaSetup ? "Set up a verification method" : "Signed in", data: { requiresMfa: result.requiresMfa, requiresMfaSetup: Boolean(result.requiresMfaSetup), ...(result.authTransactionId ? { authTransactionId: result.authTransactionId } : {}), ...(result.availableFactors ? { availableFactors: result.availableFactors } : {}) } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};

export const finishLogin = async (req, res, next) => {
  try {
    const { sessionToken } = await completeLogin(req.body?.authTransactionId, req);
    setSessionCookie(res, sessionToken);
    return res.status(200).json({ success: true, message: "Signed in", data: { authenticated: true } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};

export const currentSession = async (req, res, next) => {
  try {
    const user = await getSessionUser(readCookie(req, sessionCookie));
    if (!user) return res.status(401).json({ success: false, message: "Not signed in" });
    return res.status(200).json({ success: true, data: { user } });
  } catch (error) { next(error); }
};

export const endSession = async (req, res, next) => {
  try {
    await logout(readCookie(req, sessionCookie));
    res.clearCookie(sessionCookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
    return res.status(200).json({ success: true, message: "Signed out" });
  } catch (error) { next(error); }
};

export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const user = await registerUser({ name, email, password });
    const transaction = await pool.query(
      `INSERT INTO auth_transactions (user_id, purpose, status, required_factors, ip_address, user_agent, expires_at)
       VALUES ($1, 'REGISTRATION', 'PENDING', ARRAY['EMAIL_OTP'], $2, $3, NOW() + INTERVAL '15 minutes')
       RETURNING id`,
      [user.id, req.ip || null, req.get("user-agent") || null],
    );

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: { user, authTransactionId: transaction.rows[0].id },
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

export const allSessionsLogout = async (req,res,next) => {
  try {
    const user = await getSessionUser(readCookie(req, sessionCookie));
    if (!user) return res.status(401).json({success:false,message:"Not signed in"});
    await logoutAll(user.id);
    res.clearCookie(sessionCookie,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/"});
    return res.status(200).json({success:true,message:"All sessions signed out"});
  } catch(error){ next(error); }
};
