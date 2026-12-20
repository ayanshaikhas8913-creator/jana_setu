CREATE TABLE IF NOT EXISTS intake_sessions (
  id uuid PRIMARY KEY, version integer NOT NULL, draft jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY, session_id uuid UNIQUE NOT NULL REFERENCES intake_sessions,
  description text NOT NULL, category text NOT NULL, location text NOT NULL,
  consent_version text NOT NULL, category_confirmed boolean NOT NULL CHECK(category_confirmed),
  location_confirmed boolean NOT NULL CHECK(location_confirmed),
  registered_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS problems (
  code text PRIMARY KEY, report_id uuid UNIQUE NOT NULL REFERENCES reports,
  token_digest text UNIQUE NOT NULL, ward text NOT NULL, department text NOT NULL,
  state text NOT NULL DEFAULT 'Registered', due_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS problem_status_events (
  code text REFERENCES problems, seq integer, kind text NOT NULL, at timestamptz DEFAULT now(),
  PRIMARY KEY(code,seq)
);
CREATE TABLE IF NOT EXISTS inbox (
  message_id uuid PRIMARY KEY, request_digest text NOT NULL, response jsonb NOT NULL
);
