-- Files kept in the database. Empty when UPLOAD_DIR is a folder.
CREATE TABLE filebox (kind VARCHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, name VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, data MEDIUMBLOB NOT NULL, created BIGINT UNSIGNED NOT NULL, PRIMARY KEY (kind, name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
