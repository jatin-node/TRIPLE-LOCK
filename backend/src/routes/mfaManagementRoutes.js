import {Router} from "express";import {requireAuth} from "../middleware/authenticate.js";import * as c from "../controllers/mfaManagementController.js";
const r=Router();r.use(requireAuth);r.get("/methods",c.methods);r.delete("/:type",c.disable);r.post("/recovery/regenerate",c.regenerate);export default r;
