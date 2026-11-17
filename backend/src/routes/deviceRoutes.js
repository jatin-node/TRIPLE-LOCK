import {Router} from "express"; import {requireAuth} from "../middleware/authenticate.js"; import * as c from "../controllers/deviceController.js";
const r=Router();r.use(requireAuth);r.get("/",c.list);r.post("/register",c.create);r.post("/verify",c.verify);r.get("/:id",c.get);r.post("/:id/trust",c.trust);r.post("/:id/revoke",c.revoke);r.delete("/:id",c.remove);export default r;
