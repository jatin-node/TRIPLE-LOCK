import {Router} from "express"; import {requireAuth} from "../middleware/authenticate.js"; import * as c from "../controllers/securityController.js";
const r=Router();r.use(requireAuth);r.get("/events",c.list);r.get("/events/:id",c.get);r.get("/risk",c.risk);r.get("/login-history",c.history);r.get("/alerts",c.alerts);r.post("/step-up",c.stepUp);export default r;
