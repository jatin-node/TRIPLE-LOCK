import { getSettings } from "../../models/securitySettingsModel.js";
import { buildFeatures } from "./featureBuilder.js";
import { evaluateRules } from "./ruleEngine.js";
import { scoreAnomaly } from "./anomalyModel.js";
import { logSecurityEvent } from "./eventLogger.js";
import { normalizeIp } from "../../utils/ip.js";
import { DECISION, EVENT_TYPES, SEVERITY } from "../../utils/securityConstants.js";

export const decide = (score, t) =>
  score >= t.block ? DECISION.BLOCK
  : score >= t.restrict ? DECISION.RESTRICT
  : score >= t.stepUp ? DECISION.STEP_UP
  : DECISION.ALLOW;

// Extra factors on top of whatever the auth flow always requires.
// Factor names match auth_transactions: PASSWORD / WEBAUTHN / MFA.
export const additionalFactorsFor = (decision) => ({
  [DECISION.ALLOW]: [],
  [DECISION.STEP_UP]: ["MFA"],
  [DECISION.RESTRICT]: ["WEBAUTHN", "MFA"],
  [DECISION.BLOCK]: [],
}[decision]);

const SEVERITY_BY_DECISION = {
  [DECISION.STEP_UP]: SEVERITY.MEDIUM,
  [DECISION.RESTRICT]: SEVERITY.HIGH,
  [DECISION.BLOCK]: SEVERITY.CRITICAL,
};

// Blend rule score with optional ML score (0-100). Without ML, rules decide alone.
export const blendScores = (ruleScore, mlScore, weights) => {
  if (mlScore == null) return ruleScore;
  const total = weights.rules + weights.ml;
  return Math.round((ruleScore * weights.rules + mlScore * weights.ml) / total);
};

/**
 * Main entry point for the Login module (Member 1):
 *   const risk = await evaluateRisk({ userId, email, ip, deviceId, userAgent, authTransactionId });
 *   // risk.decision: ALLOW | STEP_UP | RESTRICT | BLOCK
 *   // risk.additionalFactors: e.g. ["MFA"]  -> merge into auth_transactions.required_factors
 *   // risk.score: save into auth_transactions.risk_score
 *
 * deps (optional, mainly for tests): { settings, geo, now, mlScorer, log }
 * mlScorer(features) -> { score, contributions } | null   (default: Isolation Forest; null disables ML)
 */
export const evaluateRisk = async (rawCtx, deps = {}) => {
  const ctx = { ...rawCtx, ip: normalizeIp(rawCtx.ip) };
  const settings = deps.settings || (await getSettings());
  const features = await buildFeatures(ctx, { ...deps, settings });
  const rules = evaluateRules(features, settings.bruteforce);

  let ml = null;
  const mlScorer = deps.mlScorer === undefined ? scoreAnomaly : deps.mlScorer; // pass null to disable ML
  if (mlScorer) {
    try { ml = mlScorer(features); }
    catch (error) { console.error("ML scorer failed, using rules only:", error.message); }
  }

  const score = blendScores(rules.score, ml?.score ?? null, settings.risk_weights);
  const decision = decide(score, settings.risk_thresholds);

  const result = {
    score,
    decision,
    additionalFactors: additionalFactorsFor(decision),
    reasons: rules.triggered.map((r) => r.detail),
    rules: rules.triggered,
    ml,
    ruleScore: rules.score,
    features,
  };

  if (decision !== DECISION.ALLOW && deps.log !== false) {
    await logSecurityEvent({
      userId: ctx.userId, deviceId: ctx.deviceId, authTransactionId: ctx.authTransactionId,
      eventType: EVENT_TYPES.RISK_EVALUATED,
      severity: SEVERITY_BY_DECISION[decision],
      description: `Risk ${score}/100 -> ${decision}`,
      ip: ctx.ip, userAgent: ctx.userAgent, riskScore: score,
      metadata: { decision, rules: result.rules, ruleScore: rules.score, ml: ml?.score ?? null },
    });
  }
  return result;
};
