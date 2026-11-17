import pool from "../config/database.js";
import { asyncHandler, ok } from "../utils/http.js";
import { generateRecoveryCodes } from "../services/mfaManagementService.js";

export const methods = asyncHandler(async (req, res) => {
  const result = await pool.query(
    "SELECT type, enabled, verified_at, created_at, updated_at FROM mfa_methods WHERE user_id = $1 ORDER BY type",
    [req.user.id],
  );
  ok(res, { methods: result.rows });
});

export const disable = asyncHandler(async (req, res) => {
  const type = req.params.type === "totp"
    ? "TOTP"
    : req.params.type === "email-otp"
      ? "EMAIL_OTP"
      : null;
  if (!type) return res.status(400).json({ success: false, message: "Unknown MFA method" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE mfa_methods SET enabled = FALSE, verified_at = NULL
       WHERE user_id = $1 AND type = $2 RETURNING type`
      [req.user.id, type],
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "MFA method not found" });
    }
    if (type === "TOTP") {
      await client.query(
        "DELETE FROM recovery_codes WHERE user_id = $1 AND used_at IS NULL",
        [req.user.id],
      );
    }
    await client.query("COMMIT");
    return ok(res, null, "MFA method disabled");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

export const regenerate = asyncHandler(async (req, res) => {
  const codes = await generateRecoveryCodes(req.user.id);
  ok(res, { recoveryCodes: codes }, "Store these recovery codes securely. They will not be shown again.");
});
