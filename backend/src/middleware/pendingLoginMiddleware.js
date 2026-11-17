import { getPendingPasswordLogin } from "../models/webauthnModel.js";

export const PENDING_LOGIN_COOKIE_NAME = "triple_lock_pending_login";
export const pendingLoginCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/auth/login",
});

export const requirePendingLogin = async (req, res, next) => {
  try {
    const raw = req.headers.cookie?.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(`${PENDING_LOGIN_COOKIE_NAME}=`));
    const transactionId = raw?.slice(raw.indexOf("=") + 1);
    if (!transactionId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(transactionId)) {
      return res.status(401).json({ success: false, message: "Your sign-in attempt has expired. Please sign in again." });
    }
    const pendingLogin = await getPendingPasswordLogin(transactionId);
    if (!pendingLogin) {
      res.clearCookie(PENDING_LOGIN_COOKIE_NAME, pendingLoginCookieOptions());
      return res.status(401).json({ success: false, message: "Your sign-in attempt has expired. Please sign in again." });
    }
    req.pendingLogin = {
      id: pendingLogin.id,
      user: { id: pendingLogin.user_id, name: pendingLogin.name, email: pendingLogin.email, role: pendingLogin.role },
    };
    return next();
  } catch (error) {
    return next(error);
  }
};
