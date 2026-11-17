import {randomBytes} from "node:crypto";
import pool from "../config/database.js";
import {hashOtp} from "./mfaService.js";
export async function generateRecoveryCodes(userId){
 const codes=Array.from({length:8},()=>randomBytes(5).toString("hex").toUpperCase());
 const client=await pool.connect();try{await client.query("BEGIN");await client.query("DELETE FROM recovery_codes WHERE user_id=$1 AND used_at IS NULL",[userId]);for(const code of codes)await client.query("INSERT INTO recovery_codes(user_id,code_hash) VALUES($1,$2)",[userId,hashOtp(code)]);await client.query("COMMIT");return codes;}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
}
