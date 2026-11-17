import {
  beginTotpEnrollment,
  sendEmailOtp,
  verifyEmailOtp,
  verifyTotp,
  verifyRecoveryCode,
} from "../services/mfaService.js";

const run = (operation) => async (req, res, next) => {
  try {
    const data = await operation(req.body || {});
    return res.status(200).json({ success: true, message: "Verification successful", data });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const sendEmailCode = run(({ authTransactionId }) => sendEmailOtp(authTransactionId));
export const verifyEmailCode = run(({ authTransactionId, code }) => verifyEmailOtp(authTransactionId, code));
export const enrollTotp = run(({ authTransactionId }) => beginTotpEnrollment(authTransactionId));
export const verifyEnrollmentTotp = run(({ authTransactionId, code }) => verifyTotp(authTransactionId, code, true));
export const verifyLoginTotp = run(({ authTransactionId, code }) => verifyTotp(authTransactionId, code));
export const verifyLoginRecoveryCode = run(({ authTransactionId, code }) => verifyRecoveryCode(authTransactionId, code));
