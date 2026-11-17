import { getProfile, upsertProfile } from "../../models/userRiskProfileModel.js";
import { recordAttempt } from "../../models/loginAttemptModel.js";
import { normalizeIp } from "../../utils/ip.js";
import { lookupGeo } from "./mocks/geoAdapter.js";

const pushUnique = (list = [], value, max) => {
  if (!value) return list;
  const next = list.filter((v) => v !== value);
  next.push(value);
  return next.slice(-max); // keep most recent
};

/**
 * Pure: returns the new { baseline, sampleCount } after one successful login.
 * Hour histogram is decayed once it grows large so old habits fade out.
 */
export const applyLoginToBaseline = (baseline = {}, sampleCount = 0, ctx, geo, now = new Date()) => {
  const hours = Array.isArray(baseline.hours) && baseline.hours.length === 24
    ? [...baseline.hours] : new Array(24).fill(0);
  hours[now.getUTCHours()] += 1;
  if (hours.reduce((s, n) => s + n, 0) > 200) {
    for (let i = 0; i < 24; i++) hours[i] = Math.round(hours[i] * 0.8);
  }
  return {
    sampleCount: sampleCount + 1,
    baseline: {
      hours,
      ips: pushUnique(baseline.ips, ctx.ip, 20),
      devices: pushUnique(baseline.devices, ctx.deviceId, 10),
      countries: geo?.country && geo.country !== "LOCAL"
        ? pushUnique(baseline.countries, geo.country, 10) : baseline.countries || [],
      lastLogin: { at: now.toISOString(), lat: geo?.lat ?? null, lon: geo?.lon ?? null, country: geo?.country ?? null },
    },
  };
};

/**
 * Called by the Login module AFTER a fully successful authentication:
 *   await recordSuccessfulLogin({ userId, email, ip, deviceId, userAgent });
 * Stores the attempt and learns the user's normal behaviour.
 * Never throws (monitoring must not break login).
 */
export const recordSuccessfulLogin = async (rawCtx, deps = {}) => {
  try {
    const ctx = { ...rawCtx, ip: normalizeIp(rawCtx.ip) };
    const geo = await (deps.geo || lookupGeo)(ctx.ip);
    await recordAttempt({ ...ctx, success: true });
    const profile = await getProfile(ctx.userId);
    const next = applyLoginToBaseline(profile?.baseline, profile?.sample_count || 0, ctx, geo, deps.now);
    return await upsertProfile(ctx.userId, next.baseline, next.sampleCount);
  } catch (error) {
    console.error("Baseline update failed:", error.message);
    return null;
  }
};
