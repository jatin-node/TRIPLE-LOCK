import {asyncHandler,ok} from "../utils/http.js";
import * as s from "../services/webauthnService.js";
import {requireAuth} from "../middleware/authenticate.js";
export const regOptions=asyncHandler(async(req,res)=>ok(res,await s.registrationOptions(req.user),"Passkey registration options"));
export const regVerify=asyncHandler(async(req,res)=>ok(res,await s.verifyRegistration(req.user,req.body.authTransactionId,req.body.response),"Passkey registered"));
export const authOptions=asyncHandler(async(req,res)=>ok(res,await s.authenticationOptions(req.body.email),"Passkey authentication options"));
export const authVerify=asyncHandler(async(req,res)=>ok(res,await s.verifyAuthentication(req.body.authTransactionId,req.body.response),"Passkey verified"));
export const list=asyncHandler(async(req,res)=>ok(res,{credentials:await s.listCredentials(req.user.id)}));
export const remove=asyncHandler(async(req,res)=>ok(res,{credential:await s.deleteCredential(req.user.id,req.params.id)},"Passkey removed"));
