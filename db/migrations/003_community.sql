-- The site is for every religion and community: both are kept with the profile and with the partner wishes.
ALTER TABLE profile ADD COLUMN religion VARCHAR(30) NOT NULL DEFAULT '', ADD COLUMN community VARCHAR(60) NOT NULL DEFAULT '';
ALTER TABLE criteria ADD COLUMN religion VARCHAR(30) NOT NULL DEFAULT 'Any', ADD COLUMN community VARCHAR(60) NOT NULL DEFAULT '';
