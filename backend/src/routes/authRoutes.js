import { Router } from "express";
import { register, startLogin, finishLogin, currentSession, endSession, allSessionsLogout } from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", startLogin);
router.post("/complete", finishLogin);
router.get("/me", currentSession);
router.get("/session", currentSession);
router.post("/logout", endSession);
router.post("/logout-all", allSessionsLogout);

export default router;
