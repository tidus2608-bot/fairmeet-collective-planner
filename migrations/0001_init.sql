-- FairMeet on Cloudflare D1 (SQLite). Replaces the Supabase/Postgres schema.
-- JSON values (locations, preferences, opening hours) are stored as TEXT.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  password_hash TEXT,
  display_name TEXT NOT NULL,
  is_guest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

CREATE TABLE user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  categories TEXT NOT NULL DEFAULT '["Food","Coffee","Drinks"]',
  min_rating REAL NOT NULL DEFAULT 0,
  max_travel_minutes INTEGER NOT NULL DEFAULT 60,
  price_levels TEXT NOT NULL DEFAULT '[1,2,3,4]',
  keyword TEXT NOT NULL DEFAULT '',
  open_now INTEGER NOT NULL DEFAULT 0,
  cuisine TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE meetups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  organizer_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'Planning',
  invite_code TEXT NOT NULL UNIQUE,
  final_venue TEXT,
  scheduled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE participants (
  id TEXT PRIMARY KEY,
  meetup_id TEXT NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  avatar_url TEXT,
  location TEXT,
  address TEXT,
  transport_mode TEXT NOT NULL DEFAULT 'driving',
  status TEXT NOT NULL DEFAULT 'awaiting',
  max_travel_time INTEGER,
  fairness_importance INTEGER,
  venue_types TEXT,
  venue_prefs TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (meetup_id, user_id)
);
CREATE INDEX participants_user_idx ON participants(user_id);

CREATE TABLE venue_suggestions (
  id TEXT PRIMARY KEY,
  meetup_id TEXT NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Food',
  rating REAL NOT NULL DEFAULT 0,
  address TEXT NOT NULL,
  location TEXT NOT NULL,
  travel_times TEXT,
  ai_theme TEXT,
  in_poll INTEGER NOT NULL DEFAULT 0,
  photo_reference TEXT,
  price_level INTEGER,
  website TEXT,
  phone TEXT,
  opening_hours TEXT,
  google_place_id TEXT,
  worst_minutes INTEGER,
  added_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX venue_suggestions_meetup_idx ON venue_suggestions(meetup_id);

CREATE TABLE poll_votes (
  id TEXT PRIMARY KEY,
  meetup_id TEXT NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
  venue_id TEXT NOT NULL REFERENCES venue_suggestions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vote_type TEXT NOT NULL DEFAULT 'up' CHECK (vote_type IN ('up','down')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (venue_id, user_id)
);
CREATE INDEX poll_votes_meetup_idx ON poll_votes(meetup_id);

CREATE TABLE chat_messages (
  id TEXT PRIMARY KEY,
  meetup_id TEXT NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX chat_messages_meetup_idx ON chat_messages(meetup_id, created_at);

CREATE TABLE message_reactions (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  meetup_id TEXT NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (message_id, user_id, emoji)
);
CREATE INDEX message_reactions_meetup_idx ON message_reactions(meetup_id);
