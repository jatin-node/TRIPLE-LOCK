import { Router } from "express";
import { deleteDevice, getDevices } from "../controllers/webauthnController.js";
import { requireSession } from "../middleware/sessionMiddleware.js";

const router = Router();

router.use(requireSession);
router.get("/", getDevices);
router.delete("/:deviceId", deleteDevice);

export default router;
