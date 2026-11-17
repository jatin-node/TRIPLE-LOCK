import { Router } from "express";
import { register } from "../controllers/authController.js";
import {
  authenticationOptions,
  authenticationVerify,
  currentSession,
  logout,
  registrationOptions,
  registrationVerify,
} from "../controllers/webauthnController.js";
import { requireSession } from "../middleware/sessionMiddleware.js";

const router = Router();

router.post("/register", register);
router.post("/webauthn/authentication/options", authenticationOptions);
router.post("/webauthn/authentication/verify", authenticationVerify);
router.get("/session", requireSession, currentSession);
router.post(
  "/webauthn/registration/options",
  requireSession,
  registrationOptions
);
router.post(
  "/webauthn/registration/verify",
  requireSession,
  registrationVerify
);
router.post("/logout", requireSession, logout);

export default router;
