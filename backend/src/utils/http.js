export const fail = (message, statusCode=400) => Object.assign(new Error(message), { statusCode });
export const asyncHandler = (fn) => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
export const ok = (res, data, message="OK", status=200) => res.status(status).json({success:true,message,data});
