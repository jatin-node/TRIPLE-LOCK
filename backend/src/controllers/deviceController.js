import {asyncHandler,ok} from "../utils/http.js";
import * as s from "../services/deviceService.js";
export const list=asyncHandler(async(req,res)=>ok(res,{devices:await s.listDevices(req.user.id)}));
export const get=asyncHandler(async(req,res)=>ok(res,{device:await s.getDevice(req.user.id,req.params.id)}));
export const create=asyncHandler(async(req,res)=>ok(res,{device:await s.registerDevice(req.user.id,req.body,req)},"Device registered",201));
export const verify=asyncHandler(async(req,res)=>ok(res,await s.verifyDevice(req.user.id,req.body.deviceId)));
export const trust=asyncHandler(async(req,res)=>ok(res,{device:await s.trustDevice(req.user.id,req.params.id)},"Device trusted"));
export const revoke=asyncHandler(async(req,res)=>ok(res,{device:await s.revokeDevice(req.user.id,req.params.id)},"Device revoked"));
export const remove=asyncHandler(async(req,res)=>ok(res,{device:await s.removeDevice(req.user.id,req.params.id)},"Device removed"));
