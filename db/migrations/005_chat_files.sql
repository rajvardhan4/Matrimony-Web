-- Photos and PDF files in the chat: the name and the size that the other side sees.
ALTER TABLE message MODIFY kind ENUM('text','voice','meet','file') NOT NULL DEFAULT 'text';
ALTER TABLE message ADD COLUMN name VARCHAR(160) NOT NULL DEFAULT '', ADD COLUMN size INT UNSIGNED NOT NULL DEFAULT 0;
