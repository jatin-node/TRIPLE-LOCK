import {
  countFailuresByEmail, countFailuresByIp, countDistinctEmailsFailedByIp,
} from "../../models/loginAttemptModel.js";
import { getProfile } from "../../models/userRiskProfileModel.js";
import { countRecentEvents } from "../../models/securityEventModel.js";
import { lookupGeo } from "./mocks/geoAdapter.js";
import { EVENT_TYPES } from "../../utils/securityConstants.js";

export const MIN_BASELINE_SAMPLES = 3;   // below this the user has no usable baseline
const IMPOSSIBLE_SPEED_KMH = 900;        // faster than a commercial flight

export const haversineKm = (lat1, lon1, lat2, lon2) => {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
};

// Share of the user's past logins within +-1 hour of `hour` (wraps around midnight).
export const hourShare = (hours, hour) => {
  if (!Array.isArray(hours) || hours.length !== 24) return null;
  const total = hours.reduce((s, n) => s + n, 0);
  if (total < 5) return null; // not enough history
  const near = hours[(hour + 23) % 24] + hours[hour] + hours[(hour + 1) % 24];
  return near / total;
};

/**
 * Turns a login context into numeric/boolean features used by the rule engine
 * and (Phase 3) the ML scorer.
 * ctx: { userId, email, ip, deviceId, userAgent, timestamp? }
 * deps (for tests): { geo, now, settings }
 */
export const buildFeatures = async (ctx, deps = {}) => {
  const now = deps.now ? new Date(deps.now) : new Date();
  const { windowMinutes } = deps.settings.bruteforce;
  const geoLookup = deps.geo || lookupGeo;

  const [failuresEmail, failuresIp, distinctEmailsIp, mfaFailures, profile, geo] =
    await Promise.all([
      ctx.email ? countFailuresByEmail(ctx.email, windowMinutes) : 0,
      ctx.ip ? countFailuresByIp(ctx.ip, windowMinutes) : 0,
      ctx.ip ? countDistinctEmailsFailedByIp(ctx.ip, windowMinutes) : 0,
      countRecentEvents(ctx.userId, [EVENT_TYPES.OTP_FAILED, EVENT_TYPES.WEBAUTHN_FAILED], windowMinutes),
      getProfile(ctx.userId),
      geoLookup(ctx.ip),
    ]);

  const baseline = profile?.baseline || {};
  const sampleCount = profile?.sample_count || 0;
  const coldStart = sampleCount < MIN_BASELINE_SAMPLES;
  const hour = now.getUTCHours();
  const share = hourShare(baseline.hours, hour);

  // Impossible travel: distance from the last login divided by elapsed time.
  let travel = null;
  const last = baseline.lastLogin;
  if (last && last.lat != null && geo.lat != null && last.at) {
    const hoursElapsed = Math.max((now - new Date(last.at)) / 3_600_000, 1 / 60);
    const km = haversineKm(last.lat, last.lon, geo.lat, geo.lon);
    travel = { km: Math.round(km), hours: +hoursElapsed.toFixed(2), speedKmh: Math.round(km / hoursElapsed) };
  }

  return {
    failuresEmail, failuresIp, distinctEmailsIp, mfaFailures,
    newDevice: !ctx.deviceId || !(baseline.devices || []).includes(ctx.deviceId),
    newIp: !!ctx.ip && !(baseline.ips || []).includes(ctx.ip),
    newCountry: geo.country !== "LOCAL" && (baseline.countries || []).length > 0 &&
                !(baseline.countries || []).includes(geo.country),
    hour,
    hourShare: share,
    unusualHour: share !== null && share < 0.05,
    travel,
    impossibleTravel: !!travel && travel.speedKmh > IMPOSSIBLE_SPEED_KMH && travel.km > 100,
    sampleCount,
    coldStart,
    geo,
  };
};
