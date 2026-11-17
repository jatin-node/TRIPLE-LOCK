// MOCK alert sender. Replace with Member 3's mailer (email OTP service) later;
// keep the signature: sendSecurityAlert({ userId, email, subject, message }).
export const sentAlerts = [];

export const sendSecurityAlert = async ({ userId, email, subject, message }) => {
  sentAlerts.push({ userId, email, subject, message, at: new Date().toISOString() });
  if (process.env.NODE_ENV !== "test") console.log(`[MOCK ALERT] to=${email || userId} | ${subject}`);
  return { delivered: true, mock: true };
};
