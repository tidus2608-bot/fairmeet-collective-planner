-- Saved favourite meeting places, one list per user.
CREATE TABLE favorite_places (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_ref TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Food',
  address TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, place_ref)
);
CREATE INDEX favorite_places_user_idx ON favorite_places(user_id, created_at);
