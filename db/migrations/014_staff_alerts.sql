ALTER TABLE access_sessions ADD COLUMN IF NOT EXISTS remembered boolean NOT NULL DEFAULT false;
ALTER TABLE access_sessions ADD COLUMN IF NOT EXISTS push_id uuid;
ALTER TABLE access_sessions ADD COLUMN IF NOT EXISTS subscription jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS staff_device ON access_sessions(push_id) WHERE push_id IS NOT NULL;

CREATE OR REPLACE FUNCTION staff_active(s access_sessions) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT NOT s.revoked AND s.seen>now()-CASE WHEN NOT s.remembered THEN interval '15 minutes'
   WHEN s.actor='Supervisor' THEN interval '1 hour' ELSE interval '24 hours' END
 AND s.issued>now()-CASE WHEN NOT s.remembered THEN interval '8 hours'
   WHEN s.actor='Supervisor' THEN interval '24 hours' ELSE interval '7 days' END
$$;

CREATE OR REPLACE FUNCTION staff_recipient(s access_sessions,work_code text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT staff_active(s) AND s.subscription IS NOT NULL AND
 CASE WHEN work_code IS NULL THEN s.actor='Supervisor' ELSE EXISTS(
   SELECT 1 FROM problems p WHERE p.code=work_code AND
   (s.actor IN ('Supervisor','Dispatcher') OR s.actor=p.owner_name OR
    (s.actor='Viewer' AND EXISTS(SELECT 1 FROM staff_requests r WHERE r.subject=s.subject
       AND r.state='Approved' AND r.position='Head' AND r.department=p.department)))
 ) END
$$;

CREATE OR REPLACE FUNCTION schedule_staff_alert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE work_code text;
BEGIN
 IF TG_TABLE_NAME='problem_status_events' THEN
   work_code:=NEW.code;
   IF NEW.kind NOT IN ('Registered','Assigned','Reassigned','Reopened','Deadline approaching','Deadline exceeded',
    'Further work required','Supervisor requested reinspection','Evidence review','Extension requested',
    'Extension approved','Extension declined','Escalated','Supervisor review required','Resolved')
    AND NEW.kind NOT LIKE 'Routed to %' THEN RETURN NEW; END IF;
 END IF;
 INSERT INTO jobs(kind,dedup,payload)
 SELECT 'push','staff:'||s.push_id||':'||gen_random_uuid(),jsonb_build_object('staff',s.push_id,'code',work_code,'at',now())
 FROM access_sessions s WHERE s.push_id IS NOT NULL AND staff_recipient(s,work_code);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS staff_work_alert ON problem_status_events;
CREATE TRIGGER staff_work_alert AFTER INSERT ON problem_status_events FOR EACH ROW EXECUTE FUNCTION schedule_staff_alert();
DROP TRIGGER IF EXISTS staff_access_alert ON staff_requests;
CREATE TRIGGER staff_access_alert AFTER INSERT ON staff_requests FOR EACH ROW EXECUTE FUNCTION schedule_staff_alert();
