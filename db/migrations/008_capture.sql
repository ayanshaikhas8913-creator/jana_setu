CREATE TABLE IF NOT EXISTS capture_challenges(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL REFERENCES problems,
 actor text NOT NULL,version int NOT NULL,issued timestamptz DEFAULT now(),used_at timestamptz,
 distance_m int, accuracy_m int, CHECK(distance_m IS NULL OR distance_m>=0)
);
ALTER TABLE evidence ADD COLUMN IF NOT EXISTS capture_id uuid UNIQUE REFERENCES capture_challenges;
CREATE INDEX IF NOT EXISTS capture_expiry ON capture_challenges(issued) WHERE used_at IS NULL;
