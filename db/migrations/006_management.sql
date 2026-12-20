CREATE TABLE IF NOT EXISTS roster(
 name text PRIMARY KEY,available boolean NOT NULL DEFAULT true,capacity int NOT NULL DEFAULT 20 CHECK(capacity BETWEEN 1 AND 200),
 specialty text NOT NULL DEFAULT 'General triage', resources text NOT NULL DEFAULT '',revision int NOT NULL DEFAULT 1
);
INSERT INTO roster(name,specialty) VALUES ('Asha Rao','Public Works'),('Dev Shah','Water supply'),('Ira Sen','Sanitation') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS service_rules(
 department text PRIMARY KEY,hours int NOT NULL CHECK(hours BETWEEN 1 AND 336),
 extension int NOT NULL CHECK(extension BETWEEN 1 AND 168),revision int NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS management_log(
 id bigserial PRIMARY KEY,actor text NOT NULL,details jsonb NOT NULL,at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS sequence bigserial;
CREATE INDEX IF NOT EXISTS job_sender ON jobs((payload->>'sender'),sequence) WHERE kind='inbound' AND status<>'done';
ALTER TABLE evidence ADD COLUMN IF NOT EXISTS captured_at timestamptz;
ALTER TABLE evidence ADD COLUMN IF NOT EXISTS distance_m integer;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS extension_hours int NOT NULL DEFAULT 24;
