import { Router } from "express";
import {
  enrollTotp,
  sendEmailCode,
  verifyEmailCode,
  verifyEnrollmentTotp,
  verifyLoginTotp,
  verifyLoginRecoveryCode,
} from "../controllers/mfaController.js";

const router = Router();

router.post("/email-otp/send", sendEmailCode);
router.post("/email-otp/verify", verifyEmailCode);
router.post("/totp/enroll", enrollTotp);
router.post("/totp/enroll/verify", verifyEnrollmentTotp);
router.post("/totp/verify", verifyLoginTotp);
router.post("/recovery/verify", verifyLoginRecoveryCode);

export default router;
