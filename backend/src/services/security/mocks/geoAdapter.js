// MOCK geo lookup. Public IPs resolve to UNKNOWN unless MOCK_GEO_PSEUDO=true or setMockGeo() is used. Replace lookupGeo() with a real provider (e.g. MaxMind GeoLite2)
// later; keep the same return shape: { country, city, lat, lon }.
const CITIES = [
  { country: "IN", city: "Delhi", lat: 28.61, lon: 77.21 },
  { country: "US", city: "New York", lat: 40.71, lon: -74.0 },
  { country: "GB", city: "London", lat: 51.5, lon: -0.12 },
  { country: "DE", city: "Berlin", lat: 52.52, lon: 13.4 },
  { country: "SG", city: "Singapore", lat: 1.35, lon: 103.82 },
  { country: "AU", city: "Sydney", lat: -33.87, lon: 151.2 },
  { country: "BR", city: "Sao Paulo", lat: -23.55, lon: -46.63 },
  { country: "JP", city: "Tokyo", lat: 35.68, lon: 139.69 },
];

const LOCAL = { country: "LOCAL", city: "Local network", lat: null, lon: null };
// Default for public IPs until a real provider is plugged in: no location, so the
// geo rules (new country, impossible travel) stay quiet instead of firing on fake data.
const UNKNOWN = { country: "UNKNOWN", city: "Unknown", lat: null, lon: null };
const overrides = new Map();

export const setMockGeo = (ip, geo) => overrides.set(ip, geo);
export const clearMockGeo = () => overrides.clear();

const isPrivate = (ip) =>
  /^(127\.|10\.|192\.168\.|169\.254\.)/.test(ip) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
  ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd");

export const lookupGeo = async (ip) => {
  if (!ip) return LOCAL;
  if (overrides.has(ip)) return overrides.get(ip);
  if (isPrivate(ip)) return LOCAL;
  // Opt-in demo mode (MOCK_GEO_PSEUDO=true): deterministic fake city per IP.
  if (process.env.MOCK_GEO_PSEUDO !== "true") return UNKNOWN;
  let h = 0;
  for (const ch of ip) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CITIES[h % CITIES.length];
};
