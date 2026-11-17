// Express reports IPv4 clients as "::ffff:1.2.3.4" on dual-stack sockets; normalise so
// baselines, blocklist and counters all compare the same string.
export const normalizeIp = (ip) => (ip ? String(ip).replace(/^::ffff:/i, "") : ip);

export const isLoopback = (ip) => {
  const n = normalizeIp(ip);
  return n === "::1" || /^127\./.test(n || "");
};
