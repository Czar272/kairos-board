-- Esquema inicial de Kairos Board (diseño h1-api.md §2.1). Contrato de las pruebas: no cambiar sin actualizar el diseño.
CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  github_id     INTEGER NOT NULL UNIQUE,
  login         TEXT    NOT NULL,
  avatar_url    TEXT,
  created_at    TEXT    NOT NULL,
  last_login_at TEXT    NOT NULL
) STRICT;

CREATE TABLE sessions (
  id_hash    TEXT    PRIMARY KEY,              -- sha256 hex del valor de la cookie
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE projects (
  id                 TEXT    PRIMARY KEY,      -- p_ + 16 [a-z2-7]
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name               TEXT    NOT NULL,
  name_key           TEXT    NOT NULL,         -- nombre recortado, en NFC y en minúsculas (unicidad por usuario)
  token_hash         TEXT    NOT NULL UNIQUE,  -- sha256 hex del token completo
  token_hint         TEXT    NOT NULL,         -- "kbt_" + 4 primeros caracteres + "…"
  token_created_at   TEXT    NOT NULL,
  created_at         TEXT    NOT NULL,
  updated_at         TEXT    NOT NULL,
  latest_body        TEXT,                     -- snapshot tal cual se recibió; NULL hasta el primero
  latest_hash        TEXT,                     -- contentHash (§4.6)
  latest_received_at TEXT,                     -- cuándo cambió el contenido por última vez
  last_seen_at       TEXT,                     -- último push aceptado (creado o sin cambios)
  rate_window_start  TEXT,
  rate_count         INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, name_key)
) STRICT;
CREATE INDEX projects_user ON projects(user_id, created_at);

CREATE TABLE project_days (
  project_id   TEXT    NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day          TEXT    NOT NULL,               -- snapshot.today (fecha local del usuario)
  percent      INTEGER,                        -- NULL si weight_total = 0
  weight_done  REAL    NOT NULL,
  weight_total REAL    NOT NULL,
  received_at  TEXT    NOT NULL,
  PRIMARY KEY (project_id, day)
) STRICT, WITHOUT ROWID;
