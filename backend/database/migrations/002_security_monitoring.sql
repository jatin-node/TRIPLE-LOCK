-- ============================================================
-- TRIPLE-LOCK  |  Migration 002: Security Monitoring (Member 4)
-- Adds NEW tables only. 001 is not modified.
-- ============================================================

-- 1. LOGIN ATTEMPTS (feature source for velocity / brute-force detection)
CREATE TABLE login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    email VARCHAR(255),
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_login_attempts_email_time ON login_attempts (LOWER(email), created_at DESC);
CREATE INDEX idx_login_attempts_ip_time ON login_attempts (ip_address, created_at DESC);
CREATE INDEX idx_login_attempts_user_time ON login_attempts (user_id, created_at DESC);

-- 2. IP BLOCKLIST
CREATE TABLE ip_blocklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip_address INET NOT NULL UNIQUE,
    reason TEXT,
    source VARCHAR(20) NOT NULL DEFAULT 'AUTO'
        CHECK (source IN ('AUTO', 'ADMIN')),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ip_blocklist_expiry ON ip_blocklist (expires_at);

-- 3. ACCOUNT LOCKOUTS (temporary locks; permanent suspension stays in users.status)
CREATE TABLE account_lockouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT,
    locked_until TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    released_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_account_lockouts_user ON account_lockouts (user_id, locked_until DESC);

-- 4. USER RISK PROFILES (per-user behavioural baseline used by the ML scorer)
CREATE TABLE user_risk_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    baseline JSONB NOT NULL DEFAULT '{}'::jsonb,
    sample_count INTEGER NOT NULL DEFAULT 0 CHECK (sample_count >= 0),
    current_risk_score SMALLINT CHECK (current_risk_score BETWEEN 0 AND 100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. SECURITY SETTINGS (admin-tunable thresholds / weights)
CREATE TABLE security_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO security_settings (key, value) VALUES
  ('risk_thresholds', '{"stepUp":31,"restrict":61,"block":81}'),
  ('risk_weights', '{"rules":0.6,"ml":0.4}'),
  ('bruteforce', '{"maxFailuresPerEmail":5,"maxFailuresPerIp":10,"windowMinutes":15,"lockoutMinutes":15,"ipBlockMinutes":60}'),
  ('auto_suspend', '{"criticalEventsThreshold":3,"windowHours":24}');

CREATE TRIGGER trg_user_risk_profiles_updated_at
BEFORE UPDATE ON user_risk_profiles
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_security_settings_updated_at
BEFORE UPDATE ON security_settings
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
