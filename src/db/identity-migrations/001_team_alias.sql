ALTER TABLE users ADD COLUMN team_alias TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX users_team_alias ON users(team_alias COLLATE NOCASE) WHERE team_alias <> '';
