CREATE TABLE IF NOT EXISTS users (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          text NOT NULL CHECK (name <> ''),
  username      text NOT NULL UNIQUE CHECK (username = lower(username) AND username <> ''),
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('admin', 'staff')),
  active        boolean NOT NULL DEFAULT true,
  -- 0 = Sunday ... 6 = Saturday
  work_days     integer[] NOT NULL DEFAULT '{1,2,3,4,5}',
  start_time    time NOT NULL DEFAULT '09:00',
  end_time      time NOT NULL DEFAULT '15:00',
  failed_logins integer NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS locations (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name     text NOT NULL UNIQUE CHECK (name <> ''),
  lat      double precision CHECK (lat BETWEEN -90 AND 90),
  lng      double precision CHECK (lng BETWEEN -180 AND 180),
  radius_m integer NOT NULL DEFAULT 150 CHECK (radius_m BETWEEN 30 AND 2000),
  CHECK ((lat IS NULL) = (lng IS NULL))
);

CREATE TABLE IF NOT EXISTS qr_codes (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  location_id integer NOT NULL REFERENCES locations(id),
  kind        text NOT NULL CHECK (kind IN ('in', 'out')),
  token       text NOT NULL UNIQUE,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS qr_codes_one_active_idx ON qr_codes (location_id, kind) WHERE active;

CREATE TABLE IF NOT EXISTS attendance (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         integer NOT NULL REFERENCES users(id),
  work_date       date NOT NULL,
  -- expected hours copied at check-in, so later schedule changes do not rewrite history
  start_time      time NOT NULL,
  end_time        time NOT NULL,
  in_at           timestamptz NOT NULL DEFAULT now(),
  in_location_id  integer NOT NULL REFERENCES locations(id),
  in_distance_m   integer NOT NULL,
  plan_location   text,
  plan_rooms      text,
  out_at          timestamptz,
  out_location_id integer REFERENCES locations(id),
  out_distance_m  integer,
  done_location   text,
  done_rooms      text,
  UNIQUE (user_id, work_date),
  CHECK (out_at IS NULL OR out_at >= in_at)
);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON attendance (work_date);
