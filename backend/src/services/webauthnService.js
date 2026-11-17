import crypto from "node:crypto";
import pool from "../config/database.js";
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from "@simplewebauthn/server";
import {fail} from "../utils/http.js";
const rpName=process.env.WEBAUTHN_RP_NAME||"TRIPLE-LOCK";
const rpID=process.env.WEBAUTHN_RP_ID||"localhost";
const origin=process.env.WEBAUTHN_ORIGIN||"http://localhost:5173";
const b64=(v)=>Buffer.from(v).toString("base64url");
export async function registrationOptions(user){
 const creds=await pool.query("SELECT credential_id,transports FROM webauthn_credentials WHERE user_id=$1",[user.id]);
 const options=await generateRegistrationOptions({rpName,rpID,userID:Buffer.from(user.id),userName:user.email,userDisplayName:user.name,attestationType:"none",excludeCredentials:creds.rows.map(c=>({id:c.credential_id,transports:c.transports})),authenticatorSelection:{residentKey:"preferred",userVerification:"preferred"}});
 const tx=await pool.query("INSERT INTO auth_transactions(user_id,purpose,status,required_factors,expires_at) VALUES($1,'MFA_ENROLLMENT','PENDING',ARRAY['WEBAUTHN'],NOW()+INTERVAL '10 minutes') RETURNING id",[user.id]);
 await pool.query("INSERT INTO webauthn_challenges(auth_transaction_id,user_id,challenge,purpose,expires_at) VALUES($1,$2,$3,'REGISTRATION',NOW()+INTERVAL '5 minutes')",[tx.rows[0].id,user.id,options.challenge]);
 return {authTransactionId:tx.rows[0].id,options};
}

export async function signupRegistrationOptions(authTransactionId){
 const tx=await pool.query(
  `SELECT t.id,u.id AS user_id,u.name,u.email
   FROM auth_transactions t JOIN users u ON u.id=t.user_id
   WHERE t.id=$1 AND t.purpose='REGISTRATION' AND t.status='PENDING'
   AND t.mfa_verified_at IS NOT NULL AND t.expires_at>NOW() AND u.status='ACTIVE'`,
  [authTransactionId],
 );
 if(!tx.rowCount)throw fail("Email verification is required before setting up face verification",401);
 const user=tx.rows[0];
 const creds=await pool.query("SELECT credential_id,transports FROM webauthn_credentials WHERE user_id=$1",[user.user_id]);
 const options=await generateRegistrationOptions({rpName,rpID,userID:Buffer.from(user.user_id),userName:user.email,userDisplayName:user.name,attestationType:"none",excludeCredentials:creds.rows.map(c=>({id:c.credential_id,transports:c.transports})),authenticatorSelection:{residentKey:"preferred",userVerification:"preferred"}});
 await pool.query("INSERT INTO webauthn_challenges(auth_transaction_id,user_id,challenge,purpose,expires_at) VALUES($1,$2,$3,'REGISTRATION',NOW()+INTERVAL '5 minutes')",[authTransactionId,user.user_id,options.challenge]);
 return {authTransactionId,options};
}

export async function verifyRegistration(user,authTransactionId,response){
 if(typeof authTransactionId!=="string"||!authTransactionId||!response||typeof response!=="object"||Array.isArray(response))throw fail("A valid registration transaction and response are required",400);
 const c=await pool.connect();try{
  await c.query("BEGIN");
  const ch=await c.query(`SELECT ch.id,ch.challenge FROM webauthn_challenges ch
   JOIN auth_transactions t ON t.id=ch.auth_transaction_id
   JOIN users u ON u.id=ch.user_id
   WHERE ch.auth_transaction_id=$1 AND ch.user_id=$2 AND ch.purpose='REGISTRATION'
   AND ch.consumed_at IS NULL AND ch.expires_at>NOW() AND t.purpose='MFA_ENROLLMENT'
   AND t.status='PENDING' AND t.expires_at>NOW() AND u.status='ACTIVE'
   FOR UPDATE OF ch,t`,[authTransactionId,user.id]);
  if(!ch.rowCount)throw fail("Registration challenge expired",400);
  const verification=await verifyRegistrationResponse({response,expectedChallenge:ch.rows[0].challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:false});
  if(!verification.verified||!verification.registrationInfo)throw fail("Passkey registration verification failed",400);
  const info=verification.registrationInfo;const cred=info.credential||info;
  const credentialID=cred.id||b64(cred.credentialID);const publicKey=cred.publicKey||info.credentialPublicKey;
  await c.query("INSERT INTO webauthn_credentials(user_id,credential_id,public_key,sign_count,transports,device_type,backed_up) VALUES($1,$2,$3,$4,$5,$6,$7)",[user.id,credentialID,Buffer.from(publicKey),Number(cred.counter??info.counter??0),response.response?.transports||[],"platform",Boolean(cred.credentialBackedUp)]);
  await c.query("UPDATE webauthn_challenges SET consumed_at=NOW() WHERE id=$1",[ch.rows[0].id]);
  await c.query("UPDATE auth_transactions SET status='COMPLETED',completed_at=NOW(),webauthn_verified_at=NOW(),completed_factors=array_append(completed_factors,'WEBAUTHN') WHERE id=$1",[authTransactionId]);
  await c.query("COMMIT");return {verified:true};
 }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}

export async function verifySignupRegistration(authTransactionId,response){
 if(typeof authTransactionId!=="string"||!authTransactionId||!response||typeof response!=="object"||Array.isArray(response))throw fail("A valid registration transaction and response are required",400);
 const c=await pool.connect();try{
  await c.query("BEGIN");
  const ch=await c.query(`SELECT ch.id,ch.challenge,ch.user_id
   FROM webauthn_challenges ch JOIN auth_transactions t ON t.id=ch.auth_transaction_id
   JOIN users u ON u.id=ch.user_id
   WHERE ch.auth_transaction_id=$1 AND ch.purpose='REGISTRATION'
   AND ch.consumed_at IS NULL AND ch.expires_at>NOW() AND t.purpose='REGISTRATION'
   AND t.status='PENDING' AND t.mfa_verified_at IS NOT NULL AND t.expires_at>NOW()
   AND u.status='ACTIVE' FOR UPDATE OF ch,t`,[authTransactionId]);
  if(!ch.rowCount)throw fail("Registration challenge expired",400);
  const verification=await verifyRegistrationResponse({response,expectedChallenge:ch.rows[0].challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:false});
  if(!verification.verified||!verification.registrationInfo)throw fail("Face verification setup failed",400);
  const info=verification.registrationInfo;const cred=info.credential||info;
  const credentialID=cred.id||b64(cred.credentialID);const publicKey=cred.publicKey||info.credentialPublicKey;
  await c.query("INSERT INTO webauthn_credentials(user_id,credential_id,public_key,sign_count,transports,device_type,backed_up) VALUES($1,$2,$3,$4,$5,$6,$7)",[ch.rows[0].user_id,credentialID,Buffer.from(publicKey),Number(cred.counter??info.counter??0),response.response?.transports||[],"platform",Boolean(cred.credentialBackedUp)]);
  await c.query("UPDATE webauthn_challenges SET consumed_at=NOW() WHERE id=$1",[ch.rows[0].id]);
  await c.query("UPDATE auth_transactions SET status='COMPLETED',completed_at=NOW(),webauthn_verified_at=NOW(),completed_factors=array_append(completed_factors,'WEBAUTHN') WHERE id=$1",[authTransactionId]);
  await c.query("COMMIT");return {verified:true};
 }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}
export async function authenticationOptions(email, { userVerification = "preferred" } = {}){
 const u=await pool.query("SELECT id FROM users WHERE LOWER(email)=LOWER($1) AND status='ACTIVE'",[String(email||"")]);
 if(!u.rowCount)throw fail("Unable to start passkey authentication",400);
 const creds=await pool.query("SELECT credential_id,transports FROM webauthn_credentials WHERE user_id=$1",[u.rows[0].id]);
 if(!creds.rowCount)throw fail("No passkeys registered",404);
 const options=await generateAuthenticationOptions({rpID,allowCredentials:creds.rows.map(x=>({id:x.credential_id,transports:x.transports})),userVerification});
 const tx=await pool.query("INSERT INTO auth_transactions(user_id,purpose,status,required_factors,expires_at) VALUES($1,'LOGIN','PENDING',ARRAY['WEBAUTHN'],NOW()+INTERVAL '10 minutes') RETURNING id",[u.rows[0].id]);
 await pool.query("INSERT INTO webauthn_challenges(auth_transaction_id,user_id,challenge,purpose,expires_at) VALUES($1,$2,$3,'AUTHENTICATION',NOW()+INTERVAL '5 minutes')",[tx.rows[0].id,u.rows[0].id,options.challenge]);
 return {authTransactionId:tx.rows[0].id,options};
}

// Platform authenticators perform the actual biometric check in the browser/OS.
// The server only verifies the signed WebAuthn assertion and never receives face data.
export async function faceScanOptions(email){
 return authenticationOptions(email, { userVerification: "required" });
}
export async function verifyAuthentication(authTransactionId,response,{requireUserVerification = false} = {}){
 if(typeof authTransactionId!=="string"||!authTransactionId||!response||typeof response!=="object"||Array.isArray(response))throw fail("A valid authentication transaction and response are required",400);
 const c=await pool.connect();try{
  await c.query("BEGIN");
  const ch=await c.query(`SELECT ch.id,ch.user_id,ch.challenge FROM webauthn_challenges ch
   JOIN auth_transactions t ON t.id=ch.auth_transaction_id
   JOIN users u ON u.id=ch.user_id
   WHERE ch.auth_transaction_id=$1 AND ch.purpose='AUTHENTICATION'
   AND ch.consumed_at IS NULL AND ch.expires_at>NOW() AND t.purpose='LOGIN'
   AND t.status='PENDING' AND t.expires_at>NOW() AND u.status='ACTIVE'
   FOR UPDATE OF ch,t`,[authTransactionId]);
  if(!ch.rowCount)throw fail("Authentication challenge expired",400);
  const cr=await c.query("SELECT * FROM webauthn_credentials WHERE user_id=$1 AND credential_id=$2 FOR UPDATE",[ch.rows[0].user_id,response.id]);
  if(!cr.rowCount)throw fail("Unknown passkey",400);
  const row=cr.rows[0];
  const verification=await verifyAuthenticationResponse({response,expectedChallenge:ch.rows[0].challenge,expectedOrigin:origin,expectedRPID:rpID,credential:{id:row.credential_id,publicKey:row.public_key, counter:Number(row.sign_count),transports:row.transports},requireUserVerification});
  if(!verification.verified)throw fail("Passkey verification failed",400);
  await c.query("UPDATE webauthn_credentials SET sign_count=$1,last_used_at=NOW() WHERE id=$2",[verification.authenticationInfo.newCounter,row.id]);
  await c.query("UPDATE webauthn_challenges SET consumed_at=NOW() WHERE id=$1",[ch.rows[0].id]);
  await c.query("UPDATE auth_transactions SET webauthn_verified_at=NOW(),completed_factors=array_append(completed_factors,'WEBAUTHN') WHERE id=$1",[authTransactionId]);
  await c.query("COMMIT");return {verified:true,authTransactionId};
 }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}

export async function verifyFaceScan(authTransactionId,response){
 return verifyAuthentication(authTransactionId,response,{requireUserVerification:true});
}
export async function listCredentials(userId){const r=await pool.query("SELECT id,credential_id,device_type,backed_up,created_at,last_used_at FROM webauthn_credentials WHERE user_id=$1 ORDER BY created_at DESC",[userId]);return r.rows;}
export async function deleteCredential(userId,id){const r=await pool.query("DELETE FROM webauthn_credentials WHERE user_id=$1 AND id=$2 RETURNING id",[userId,id]);if(!r.rowCount)throw fail("Passkey not found",404);return r.rows[0];}
