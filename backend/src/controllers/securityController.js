import {asyncHandler,ok} from "../utils/http.js";
import * as s from "../services/securityService.js";
export const list=asyncHandler(async(req,res)=>ok(res,{events:await s.events(req.user.id,req.query)}));
export const get=asyncHandler(async(req,res)=>{const event=await s.eventById(req.user.id,req.params.id);if(!event)return res.status(404).json({success:false,message:"Event not found"});ok(res,{event});});
export const risk=asyncHandler(async(req,res)=>ok(res,{risk:await s.risk(req.user.id)}));
export const history=asyncHandler(async(req,res)=>ok(res,{sessions:await s.loginHistory(req.user.id,req.query.limit)}));
export const alerts=asyncHandler(async(req,res)=>ok(res,{alerts:await s.alerts(req.user.id)}));
export const stepUp=asyncHandler(async(req,res)=>ok(res,{transaction:await s.requestStepUp(req.user.id,req)},"Additional verification required",201));
