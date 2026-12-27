CREATE TABLE IF NOT EXISTS report_links(
 report_id uuid PRIMARY KEY REFERENCES reports,
 digest text UNIQUE,
 expires_at timestamptz NOT NULL
);
