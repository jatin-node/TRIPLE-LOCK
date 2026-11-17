import { Router } from "express";
import { requireAdmin } from "../middleware/requireAdmin.js";
import * as c from "../controllers/securityController.js";

const router = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use(requireAdmin); // every security endpoint is admin-only

router.get("/events", wrap(c.getEvents));
router.get("/events/:id", wrap(c.getEvent));
router.get("/stats", wrap(c.getStatsSummary));
router.get("/threats", wrap(c.getThreatOverview));
router.get("/users/:id/risk", wrap(c.getUserRiskSummary));
router.post("/users/:id/unlock", wrap(c.unlockUserAccount));
router.get("/blocklist", wrap(c.listBlocklist));
router.post("/blocklist", wrap(c.addToBlocklist));
router.delete("/blocklist/:id", wrap(c.removeFromBlocklist));

export default router;
