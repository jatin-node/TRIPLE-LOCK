-- Shared, privacy-preserving fixed-window counters for password-login failures.
-- bucket_hash is an HMAC of the normalized account email or source IP; raw
-- identifiers are not stored in this table.
CREATE TABLE IF NOT EXISTS login_attempt_buckets (
    bucket_hash TEXT PRIMARY KEY CHECK (LENGTH(bucket_hash) = 64),
    failure_count INTEGER NOT NULL DEFAULT 0 CHECK (failure_count >= 0),
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempt_buckets_expiry
ON login_attempt_buckets (expires_at);
