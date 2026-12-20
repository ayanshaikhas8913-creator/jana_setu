CREATE TABLE IF NOT EXISTS clips(
 id uuid PRIMARY KEY, report_id uuid UNIQUE REFERENCES reports,
 code text,round int,mime text NOT NULL,content text NOT NULL,
 FOREIGN KEY(code,round) REFERENCES evidence, UNIQUE(code,round),
 CHECK ((report_id IS NOT NULL AND code IS NULL AND round IS NULL) OR
        (report_id IS NULL AND code IS NOT NULL AND round IS NOT NULL))
);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS pin_x int;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS pin_y int;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS match_reason text;
