CREATE TABLE IF NOT EXISTS jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL, dedup text NOT NULL UNIQUE,
 payload jsonb NOT NULL, status text NOT NULL DEFAULT 'queued',attempt int NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),lease uuid,leased_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz, fault text
);
CREATE INDEX IF NOT EXISTS job_ready ON jobs(available_at) WHERE status='queued';
CREATE TABLE IF NOT EXISTS channel_sessions (
 sender text PRIMARY KEY,session_id uuid NOT NULL UNIQUE,version int NOT NULL DEFAULT 0,
 done boolean NOT NULL DEFAULT false,updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS subscribers (
 session_id uuid PRIMARY KEY, sender text NOT NULL, destination text NOT NULL, code text NOT NULL REFERENCES problems,
 UNIQUE(sender,code)
);
CREATE TABLE IF NOT EXISTS assessments(
 code text NOT NULL,round int NOT NULL,verdict text NOT NULL,reason text NOT NULL,model text NOT NULL,
 at timestamptz DEFAULT now(),PRIMARY KEY(code,round),FOREIGN KEY(code,round) REFERENCES evidence
);
CREATE TABLE IF NOT EXISTS access_sessions(
 digest text PRIMARY KEY,actor text NOT NULL,subject text NOT NULL,issued timestamptz DEFAULT now(),
 seen timestamptz DEFAULT now(),revoked boolean DEFAULT false
);
CREATE TABLE IF NOT EXISTS oidc_flows(
 state text PRIMARY KEY,verifier text NOT NULL,nonce text NOT NULL,created timestamptz DEFAULT now(),used boolean DEFAULT false
);
CREATE TABLE IF NOT EXISTS search_features(
 report_id uuid PRIMARY KEY REFERENCES reports,embedding vector(768),model text, normalized text NOT NULL
);
CREATE INDEX IF NOT EXISTS normalized_trigrams ON search_features USING gin(normalized gin_trgm_ops);
CREATE TABLE IF NOT EXISTS privacy_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),report_id uuid REFERENCES reports,kind text NOT NULL,
 state text NOT NULL DEFAULT 'Pending', created timestamptz DEFAULT now(),closed timestamptz,reason text
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_privacy ON privacy_requests(report_id,kind) WHERE state='Pending';
CREATE OR REPLACE FUNCTION enqueue_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO jobs(kind,dedup,payload) VALUES('notify',NEW.code||':'||NEW.seq,jsonb_build_object('code',NEW.code,'seq',NEW.seq)) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS schedule_event ON problem_status_events;
CREATE TRIGGER schedule_event AFTER INSERT ON problem_status_events FOR EACH ROW EXECUTE FUNCTION enqueue_event();
