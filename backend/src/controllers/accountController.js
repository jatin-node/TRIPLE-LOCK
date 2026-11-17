import { asyncHandler, ok } from "../utils/http.js";
import * as service from "../services/accountService.js";
import { sendPasswordResetEmail } from "../services/emailService.js";

export const profile = asyncHandler(async(req,res)=>ok(res,{user:req.user}));
export const updateProfile = asyncHandler(async(req,res)=>ok(res,{user:await service.updateProfile(req.user.id,req.body || {})},"Profile updated"));
export const changePassword = asyncHandler(async(req,res)=>{await service.changePassword(req.user.id,req.body?.currentPassword,req.body?.newPassword);res.clearCookie("triple_lock_session",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/"});ok(res,null,"Password changed. Please sign in again.");});
export const forgotPassword = asyncHandler(async(req,res)=>{const data=await service.requestPasswordReset(req.body?.email);if(data) await sendPasswordResetEmail(data.email,data.resetToken,data.authTransactionId);ok(res,null,"If the account exists, password reset instructions have been sent.");});
export const resetPassword = asyncHandler(async(req,res)=>{await service.resetPassword(req.body?.authTransactionId,req.body?.resetToken,req.body?.newPassword);ok(res,null,"Password reset successfully");});
export const deleteAccount = asyncHandler(async(req,res)=>{await service.deleteAccount(req.user.id,req.body?.password);res.clearCookie("triple_lock_session",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/"});ok(res,null,"Account deleted");});
