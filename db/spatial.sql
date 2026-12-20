CREATE TABLE IF NOT EXISTS wards(
 id text PRIMARY KEY, name text NOT NULL UNIQUE, population integer NOT NULL CHECK(population>=0),
 boundary geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(boundary))
);
CREATE INDEX IF NOT EXISTS ward_shape ON wards USING gist(boundary);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS point geography(Point,4326);
CREATE INDEX IF NOT EXISTS report_spatial ON reports USING gist(point);
CREATE TABLE IF NOT EXISTS department_routes(
 ward text REFERENCES wards(id),category text NOT NULL, department text NOT NULL,
 PRIMARY KEY(ward,category)
);
