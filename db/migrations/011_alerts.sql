ALTER TABLE problems ADD COLUMN IF NOT EXISTS warned_due_at timestamptz;
CREATE TABLE IF NOT EXISTS push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES reports,
  device uuid NOT NULL,
  subscription jsonb,
  revision int NOT NULL DEFAULT 1,
  UNIQUE(report_id,device)
);
CREATE INDEX IF NOT EXISTS alerts_recent ON problem_status_events(at DESC);
CREATE OR REPLACE FUNCTION schedule_browser_alert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO jobs(kind,dedup,payload)
  SELECT 'push','push:'||d.id||':'||NEW.code||':'||NEW.seq,
    jsonb_build_object('id',d.id,'revision',d.revision,'seq',NEW.seq)
  FROM memberships m JOIN push_devices d ON d.report_id=m.report_id
  WHERE m.code=NEW.code AND d.subscription IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=m.report_id)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS browser_alert ON problem_status_events;
CREATE TRIGGER browser_alert AFTER INSERT ON problem_status_events FOR EACH ROW EXECUTE FUNCTION schedule_browser_alert();
