BEGIN;
SELECT pg_advisory_xact_lock(374791226);
CREATE TABLE IF NOT EXISTS detailz_guests (
  id text PRIMARY KEY, expires_at timestamptz NOT NULL,
  next_id integer NOT NULL DEFAULT 7
);
ALTER TABLE detailz_guests ADD COLUMN IF NOT EXISTS last_demo_day date;
ALTER TABLE detailz_guests ADD COLUMN IF NOT EXISTS demo_through date;
CREATE INDEX IF NOT EXISTS detailz_expiration ON detailz_guests (expires_at);
CREATE TABLE IF NOT EXISTS detailz_visits (
  guest_id text NOT NULL REFERENCES detailz_guests(id) ON DELETE CASCADE,
  id integer NOT NULL, version uuid NOT NULL DEFAULT gen_random_uuid(),
  client text NOT NULL, phone text NOT NULL, model text NOT NULL, plate text NOT NULL,
  day date NOT NULL, start_at text NOT NULL, end_at text NOT NULL,
  bay integer NOT NULL CHECK(bay BETWEEN 1 AND 3),
  master integer NOT NULL CHECK(master BETWEEN 0 AND 2),
  service integer NOT NULL CHECK(service BETWEEN 0 AND 5),
  status integer NOT NULL DEFAULT 0 CHECK(status BETWEEN 0 AND 3),
  paid boolean NOT NULL DEFAULT false, price integer NOT NULL CHECK(price BETWEEN 0 AND 9999999),
  note text NOT NULL DEFAULT '',
  PRIMARY KEY (guest_id,id),
  CHECK(start_at < end_at),
  CHECK(status <> 3 OR paid)
);
ALTER TABLE detailz_visits ADD COLUMN IF NOT EXISTS auto_demo boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS detailz_active_bay ON detailz_visits (guest_id,day,bay) WHERE status IN (1,2);
CREATE UNIQUE INDEX IF NOT EXISTS detailz_active_master ON detailz_visits (guest_id,day,master) WHERE status=1;
COMMIT;
