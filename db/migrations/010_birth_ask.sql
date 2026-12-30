-- Which families asked another family for the time and place of birth. It goes when the details are filled in.
CREATE TABLE birth_ask (
  from_id INT UNSIGNED NOT NULL, to_id INT UNSIGNED NOT NULL, by_member INT UNSIGNED NULL, created BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (from_id, to_id), KEY t (to_id), CONSTRAINT ba_from FOREIGN KEY (from_id) REFERENCES profile (id) ON DELETE CASCADE, CONSTRAINT ba_to FOREIGN KEY (to_id) REFERENCES profile (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
