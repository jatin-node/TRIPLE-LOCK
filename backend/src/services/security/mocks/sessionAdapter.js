// MOCK session revocation. Replace with Member 1's session service later;
// keep the signature: revokeUserSessions(userId) -> { revoked: number }.
export const revokedUsers = [];
export const revokeUserSessions = async (userId) => {
  revokedUsers.push({ userId, at: new Date().toISOString() });
  return { revoked: 0, mock: true };
};
