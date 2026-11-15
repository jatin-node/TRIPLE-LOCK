
-- ============================================================
-- TRIPLE-LOCK
-- Initial PostgreSQL Database Schema
-- PostgreSQL + Node.js pg
-- No ORM
-- ============================================================

-- 1. USERS
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,

    role VARCHAR(20) NOT NULL DEFAULT 'USER'
        CHECK (role IN ('USER', 'ADMIN')),

    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'SUSPENDED')),

    email_verified_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0)
);

CREATE UNIQUE INDEX uq_users_email_lower
ON users (LOWER(email));

CREATE INDEX idx_users_status
ON users (status);


-- 2. DEVICES
CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    device_name VARCHAR(150),
    device_type VARCHAR(50),
    platform VARCHAR(100),

    last_ip INET,
    last_seen_at TIMESTAMPTZ,
    trusted_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_devices_user_id
ON devices (user_id);

CREATE INDEX idx_devices_last_seen
ON devices (last_seen_at);


-- 3. WEBAUTHN CREDENTIALS
CREATE TABLE webauthn_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    device_id UUID
        REFERENCES devices(id) ON DELETE SET NULL,

    credential_id TEXT NOT NULL UNIQUE,
    public_key BYTEA NOT NULL,

    sign_count BIGINT NOT NULL DEFAULT 0
        CHECK (sign_count >= 0),

    transports TEXT[] NOT NULL DEFAULT '{}',
    device_type VARCHAR(50),
    backed_up BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ
);

CREATE INDEX idx_webauthn_user_id
ON webauthn_credentials (user_id);

CREATE INDEX idx_webauthn_device_id
ON webauthn_credentials (device_id);


-- 4. MFA METHODS
CREATE TABLE mfa_methods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    type VARCHAR(20) NOT NULL
        CHECK (type IN ('EMAIL_OTP', 'TOTP')),

    encrypted_secret TEXT,

    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_user_mfa_type UNIQUE (user_id, type),

    CONSTRAINT mfa_secret_validity CHECK (
        (type = 'TOTP' AND encrypted_secret IS NOT NULL)
        OR
        (type = 'EMAIL_OTP' AND encrypted_secret IS NULL)
    ),

    CONSTRAINT mfa_enabled_requires_verification CHECK (
        enabled = FALSE OR verified_at IS NOT NULL
    )
);

CREATE INDEX idx_mfa_methods_user_id
ON mfa_methods (user_id);


-- 5. AUTHENTICATION TRANSACTIONS
CREATE TABLE auth_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID
        REFERENCES users(id) ON DELETE SET NULL,

    device_id UUID
        REFERENCES devices(id) ON DELETE SET NULL,

    purpose VARCHAR(30) NOT NULL
        CHECK (
            purpose IN (
                'LOGIN',
                'REGISTRATION',
                'PASSWORD_RESET',
                'ACCOUNT_RECOVERY',
                'MFA_ENROLLMENT'
            )
        ),

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN (
                'PENDING',
                'COMPLETED',
                'FAILED',
                'EXPIRED'
            )
        ),

    password_verified_at TIMESTAMPTZ,
    webauthn_verified_at TIMESTAMPTZ,
    mfa_verified_at TIMESTAMPTZ,

    risk_score SMALLINT
        CHECK (risk_score BETWEEN 0 AND 100),

    required_factors TEXT[] NOT NULL DEFAULT '{}',
    completed_factors TEXT[] NOT NULL DEFAULT '{}',

    ip_address INET,
    user_agent TEXT,

    expires_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT transaction_completion_validity CHECK (
        (status = 'COMPLETED' AND completed_at IS NOT NULL)
        OR
        (status <> 'COMPLETED' AND completed_at IS NULL)
    )
);

CREATE INDEX idx_auth_transactions_user
ON auth_transactions (user_id, created_at DESC);

CREATE INDEX idx_auth_transactions_status
ON auth_transactions (status);

CREATE INDEX idx_auth_transactions_expiry
ON auth_transactions (expires_at);


-- 6. OTP CHALLENGES
CREATE TABLE otp_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    auth_transaction_id UUID NOT NULL
        REFERENCES auth_transactions(id) ON DELETE CASCADE,

    user_id UUID
        REFERENCES users(id) ON DELETE SET NULL,

    email VARCHAR(255) NOT NULL,

    purpose VARCHAR(30) NOT NULL
        CHECK (
            purpose IN (
                'REGISTRATION',
                'LOGIN',
                'MFA_ENROLLMENT',
                'PASSWORD_RESET',
                'ACCOUNT_RECOVERY'
            )
        ),

    code_hash TEXT NOT NULL,

    attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts >= 0),

    max_attempts INTEGER NOT NULL DEFAULT 5
        CHECK (max_attempts > 0),

    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT otp_attempt_limit
        CHECK (attempts <= max_attempts)
);

CREATE INDEX idx_otp_transaction
ON otp_challenges (auth_transaction_id);

CREATE INDEX idx_otp_email_purpose
ON otp_challenges (email, purpose);

CREATE INDEX idx_otp_expiry
ON otp_challenges (expires_at);


-- 7. WEBAUTHN CHALLENGES
CREATE TABLE webauthn_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    auth_transaction_id UUID NOT NULL
        REFERENCES auth_transactions(id) ON DELETE CASCADE,

    user_id UUID
        REFERENCES users(id) ON DELETE SET NULL,

    challenge TEXT NOT NULL UNIQUE,

    purpose VARCHAR(20) NOT NULL
        CHECK (
            purpose IN ('REGISTRATION', 'AUTHENTICATION')
        ),

    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webauthn_challenge_transaction
ON webauthn_challenges (auth_transaction_id);

CREATE INDEX idx_webauthn_challenge_expiry
ON webauthn_challenges (expires_at);


-- 8. SESSIONS
CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    device_id UUID
        REFERENCES devices(id) ON DELETE SET NULL,

    auth_transaction_id UUID
        REFERENCES auth_transactions(id) ON DELETE SET NULL,

    token_hash TEXT NOT NULL UNIQUE,

    ip_address INET,
    user_agent TEXT,

    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    last_seen_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user
ON sessions (user_id);

CREATE INDEX idx_sessions_device
ON sessions (device_id);

CREATE INDEX idx_sessions_expiry
ON sessions (expires_at);


-- 9. SECURITY EVENTS
CREATE TABLE security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID
        REFERENCES users(id) ON DELETE SET NULL,

    device_id UUID
        REFERENCES devices(id) ON DELETE SET NULL,

    auth_transaction_id UUID
        REFERENCES auth_transactions(id) ON DELETE SET NULL,

    event_type VARCHAR(100) NOT NULL,

    severity VARCHAR(20) NOT NULL DEFAULT 'LOW'
        CHECK (
            severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
        ),

    description TEXT,

    ip_address INET,
    user_agent TEXT,

    risk_score SMALLINT
        CHECK (risk_score BETWEEN 0 AND 100),

    metadata JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_security_events_user
ON security_events (user_id, created_at DESC);

CREATE INDEX idx_security_events_device
ON security_events (device_id);

CREATE INDEX idx_security_events_transaction
ON security_events (auth_transaction_id);

CREATE INDEX idx_security_events_severity
ON security_events (severity, created_at DESC);

CREATE INDEX idx_security_events_type
ON security_events (event_type);

CREATE INDEX idx_security_events_created
ON security_events (created_at DESC);


-- 10. RECOVERY CODES
CREATE TABLE recovery_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    code_hash TEXT NOT NULL,

    used_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_user_recovery_code
        UNIQUE (user_id, code_hash)
);

CREATE INDEX idx_recovery_codes_user
ON recovery_codes (user_id);


-- ============================================================
-- UPDATED_AT TRIGGERS
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_devices_updated_at
BEFORE UPDATE ON devices
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_mfa_methods_updated_at
BEFORE UPDATE ON mfa_methods
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- END OF INITIAL SCHEMA
-- ============================================================
