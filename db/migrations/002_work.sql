ALTER TABLE problems ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS severity int NOT NULL DEFAULT 2 CHECK(severity BETWEEN 1 AND 5);
ALTER TABLE problems ADD COLUMN IF NOT EXISTS round int NOT NULL DEFAULT 0;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS extension_reason text;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS escalated boolean NOT NULL DEFAULT false;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS closed_at timestamptz;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS previous_code text REFERENCES problems;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS excluded text;
ALTER TABLE problem_status_events ADD COLUMN IF NOT EXISTS actor text;
ALTER TABLE problem_status_events ADD COLUMN IF NOT EXISTS note text;
CREATE TABLE IF NOT EXISTS memberships(
 report_id uuid PRIMARY KEY REFERENCES reports, code text NOT NULL REFERENCES problems
);
INSERT INTO memberships(report_id,code) SELECT report_id,code FROM problems ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS by_case ON memberships(code);
CREATE TABLE IF NOT EXISTS evidence(
 code text REFERENCES problems, round int, notes text NOT NULL, photo text, submitted_at timestamptz DEFAULT now(),
 PRIMARY KEY(code,round)
);
CREATE TABLE IF NOT EXISTS votes(
 code text,round int,report_id uuid REFERENCES reports,answer boolean NOT NULL, at timestamptz DEFAULT now(),
 PRIMARY KEY(code,round,report_id), FOREIGN KEY(code,round) REFERENCES evidence
);
CREATE INDEX IF NOT EXISTS deadline ON problems(due_at) WHERE state <> 'Resolved';
CREATE INDEX IF NOT EXISTS matching ON reports(category,location,registered_at);
CREATE OR REPLACE VIEW cases AS SELECT p.code,p.report_id,p.token_digest,p.ward,p.department,p.state,p.due_at,
 p.version,p.owner_name,p.severity,p.round,p.extension_reason,p.escalated,p.closed_at,p.previous_code,p.excluded,r.category,r.location,r.description,r.registered_at,
 (SELECT count(*)::int FROM memberships m WHERE m.code=p.code) AS reporters
 FROM problems p JOIN reports r ON p.report_id=r.id;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS photo text;
