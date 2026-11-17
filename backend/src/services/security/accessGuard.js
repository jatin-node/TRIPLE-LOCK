import { isIpBlocked } from "../../models/blocklistModel.js";
import { getActiveLockout, getUserStatus } from "../../models/accountLockoutModel.js";
import { normalizeIp } from "../../utils/ip.js";

/**
 * Login module calls this BEFORE checking the password:
 *   const g = await checkAccess({ userId, ip });
 *   if (!g.allowed) return res.status(403).json({ success:false, message: g.message });
 * reason: IP_BLOCKED | ACCOUNT_SUSPENDED | ACCOUNT_LOCKED
 */
export const checkAccess = async ({ userId, ip }) => {
  if (ip && (await isIpBlocked(normalizeIp(ip)))) {
    return { allowed: false, reason: "IP_BLOCKED", message: "Access from this network is temporarily blocked." };
  }
  if (userId) {
    if ((await getUserStatus(userId)) === "SUSPENDED") {
      return { allowed: false, reason: "ACCOUNT_SUSPENDED", message: "This account is suspended. Contact an administrator." };
    }
    const lock = await getActiveLockout(userId);
    if (lock) {
      return { allowed: false, reason: "ACCOUNT_LOCKED", lockedUntil: lock.locked_until,
               message: "Account temporarily locked due to suspicious activity. Try again later." };
    }
  }
  return { allowed: true };
};
