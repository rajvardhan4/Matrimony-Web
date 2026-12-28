-- The few profiles that a family sees in full before our team has approved its own profile. Chosen once, so changing the wishes cannot open more.
ALTER TABLE profile ADD COLUMN peek VARCHAR(60) NOT NULL DEFAULT '';
