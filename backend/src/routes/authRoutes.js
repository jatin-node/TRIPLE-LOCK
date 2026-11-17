import { Router } from "express";
import {
  register, startLogin, finishLogin, currentSession, endSession,
  deviceRegistrationOptions, verifyDeviceRegistrationResponse,
  deviceAuthenticationOptions, verifyDeviceAuthenticationResponse,
  passwordlessDeviceOptions,
} from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", startLogin);
router.post("/complete", finishLogin);
router.post("/device/register/options", deviceRegistrationOptions);
router.post("/device/register/verify", verifyDeviceRegistrationResponse);
router.post("/device/authenticate/options", deviceAuthenticationOptions);
router.post("/device/authenticate/verify", verifyDeviceAuthenticationResponse);
router.post("/device/passwordless/options", passwordlessDeviceOptions);
router.get("/me", currentSession);
router.post("/logout", endSession);

export default router;
