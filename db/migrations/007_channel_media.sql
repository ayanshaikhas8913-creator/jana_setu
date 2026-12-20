ALTER TABLE channel_sessions ADD COLUMN IF NOT EXISTS pending_media text;
ALTER TABLE channel_sessions ADD COLUMN IF NOT EXISTS pending_until timestamptz;
CREATE INDEX IF NOT EXISTS channel_media_expiry ON channel_sessions(pending_until) WHERE pending_media IS NOT NULL;
