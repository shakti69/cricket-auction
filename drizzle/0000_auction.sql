CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, revision INTEGER NOT NULL, state TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY COLLATE NOCASE, role TEXT NOT NULL CHECK(role IN ('admin','auctioneer','operator','viewer')));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS organizer (singleton INTEGER PRIMARY KEY CHECK(singleton=1), uid TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id), revision INTEGER NOT NULL, actor TEXT NOT NULL, command TEXT NOT NULL, logged TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(room,revision));
