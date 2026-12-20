CREATE TABLE IF NOT EXISTS policies(
 revision serial PRIMARY KEY,department text NOT NULL, weights jsonb NOT NULL,
 reason text NOT NULL, state text NOT NULL CHECK(state IN ('Pending','Approved','Rejected')),
 proposed_at timestamptz DEFAULT now(), decided_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS one_proposal ON policies(department) WHERE state='Pending';
CREATE TABLE IF NOT EXISTS snapshots(
 id bigserial PRIMARY KEY,code text NOT NULL REFERENCES problems,revision int NOT NULL,
 weights jsonb NOT NULL,parts jsonb NOT NULL,score int NOT NULL,at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS score_history ON snapshots(code,id DESC);
ALTER TABLE votes ADD COLUMN IF NOT EXISTS comment text;
ALTER TABLE votes ADD COLUMN IF NOT EXISTS photo text;
CREATE TABLE IF NOT EXISTS reminders(
 code text REFERENCES problems,round int NOT NULL, due_at timestamptz NOT NULL, sent_at timestamptz,
 PRIMARY KEY(code,round)
);
CREATE TABLE IF NOT EXISTS notice_reads(
 report_id uuid PRIMARY KEY REFERENCES reports,seq int NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_reads(
 id bigserial PRIMARY KEY,code text REFERENCES problems,actor text NOT NULL,at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS open_reminders ON reminders(due_at) WHERE sent_at IS NULL;
