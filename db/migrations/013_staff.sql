ALTER TABLE access_sessions ADD COLUMN IF NOT EXISTS email text;
CREATE TABLE IF NOT EXISTS staff_requests(
 id serial PRIMARY KEY, subject text NOT NULL, email text NOT NULL, name text NOT NULL,
 department text NOT NULL, position text NOT NULL CHECK(position IN ('Officer','Head','Viewer')),
 state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Approved','Rejected','Revoked')),
 submitted timestamptz NOT NULL DEFAULT now(), decided_by text, decided_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS active_employee ON staff_requests(subject) WHERE state IN ('Pending','Approved');
CREATE UNIQUE INDEX IF NOT EXISTS department_head ON staff_requests(department) WHERE position='Head' AND state='Approved';
