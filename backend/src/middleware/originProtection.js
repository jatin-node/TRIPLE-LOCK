const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const requireTrustedOrigin = (req, res, next) => {
  if (!MUTATING_METHODS.has(req.method)) return next();

  const expectedOrigin = process.env.FRONTEND_URL || "http://localhost:5173";
  const origin = req.get("origin");
  if (!origin) {
    if (process.env.NODE_ENV !== "production") return next();
    return res.status(403).json({ success: false, message: "Request origin could not be verified" });
  }

  let normalizedOrigin;
  try {
    normalizedOrigin = new URL(origin).origin;
  } catch {
    normalizedOrigin = "";
  }
  if (normalizedOrigin !== expectedOrigin) {
    return res.status(403).json({ success: false, message: "Request origin could not be verified" });
  }
  return next();
};
