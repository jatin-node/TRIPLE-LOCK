import { isIpBlocked } from "../models/blocklistModel.js";
import { normalizeIp } from "../utils/ip.js";

// Rejects requests from blocklisted IPs. Fails OPEN if the DB check errors,
// so a monitoring outage never takes the whole API down.
export const ipBlockCheck = async (req, res, next) => {
  try {
    if (req.ip && (await isIpBlocked(normalizeIp(req.ip)))) {
      return res.status(403).json({ success: false, message: "Access from this network is temporarily blocked." });
    }
  } catch (error) {
    console.error("IP block check failed (allowing request):", error.message);
  }
  next();
};
