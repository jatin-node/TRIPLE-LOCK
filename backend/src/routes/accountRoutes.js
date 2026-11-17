import {Router} from "express";
import {requireAuth} from "../middleware/authenticate.js";
import * as c from "../controllers/accountController.js";
const r = Router();

r.post("/forgot-password", c.forgotPassword);
r.post("/reset-password", c.resetPassword);

r.use(requireAuth);
r.get("/me", c.profile);
r.patch("/me", c.updateProfile);
r.patch("/me/password", c.changePassword);
r.delete("/me", c.deleteAccount);

export default r;
