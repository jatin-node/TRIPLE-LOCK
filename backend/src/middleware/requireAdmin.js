// Admin gate for /api/security/*.
// Real auth (Member 1) should set req.user = { id, role } from the session.
// MOCK: until that exists, set MOCK_ADMIN_AUTH=true (never honoured in production)
// to act as an admin. Replace by deleting the mock branch once real auth lands.
export const requireAdmin = (req, res, next) => {
  if (!req.user && process.env.MOCK_ADMIN_AUTH === "true" && process.env.NODE_ENV !== "production") {
    req.user = { id: null, role: "ADMIN", mock: true };
  }
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }
  if (req.user.role !== "ADMIN") {
    return res.status(403).json({ success: false, message: "Administrator access required" });
  }
  next();
};
