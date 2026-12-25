CREATE TABLE IF NOT EXISTS media_assets (
 id uuid PRIMARY KEY,
 mime text NOT NULL,
 pending text,
 withdrawn boolean NOT NULL DEFAULT false
);
