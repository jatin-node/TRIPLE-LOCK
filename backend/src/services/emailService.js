export async function sendPasswordResetEmail(email, token, transactionId) {
  if (!process.env.RESEND_API_KEY || !process.env.MFA_EMAIL_FROM) throw Object.assign(new Error("Email service is not configured"),{statusCode:503});
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({from:process.env.MFA_EMAIL_FROM,to:[email],subject:"TRIPLE-LOCK password reset",text:`Your password reset token is: ${token}\nTransaction ID: ${transactionId}\nThis token expires in 20 minutes. If you did not request this, ignore this email.`})});
  if(!response.ok) throw Object.assign(new Error("Unable to send password reset email"),{statusCode:502});
}
