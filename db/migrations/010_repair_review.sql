ALTER TABLE reminders ADD COLUMN IF NOT EXISTS resident_summary text;
CREATE TABLE IF NOT EXISTS repair_disputes(
 code text NOT NULL, round int NOT NULL, report_id uuid NOT NULL,
 comment text, photo text, at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(code,round), FOREIGN KEY(code,round,report_id) REFERENCES votes(code,round,report_id)
);
