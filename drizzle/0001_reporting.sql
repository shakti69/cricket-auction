CREATE TABLE IF NOT EXISTS franchise_records (room TEXT NOT NULL REFERENCES rooms(id), id TEXT NOT NULL, name TEXT NOT NULL, budget INTEGER NOT NULL, max_squad INTEGER NOT NULL, PRIMARY KEY(room,id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS player_records (room TEXT NOT NULL REFERENCES rooms(id), id TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, set_id TEXT NOT NULL, status TEXT NOT NULL, franchise_id TEXT, price INTEGER NOT NULL, PRIMARY KEY(room,id));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS player_results ON player_records(room,status,franchise_id);
