-- When this person opened the profile for the first time. The first ten families are free to see, the rest come with Premium.
ALTER TABLE visit ADD COLUMN since BIGINT UNSIGNED NOT NULL DEFAULT 0;
UPDATE visit SET since = at WHERE since = 0;
