-- One reaction for each login and message, as people know it from WhatsApp. It goes with its message and with its login.
CREATE TABLE reaction (
  message_id BIGINT UNSIGNED NOT NULL, member_id INT UNSIGNED NOT NULL, emoji VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL, created BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (message_id, member_id), KEY m (member_id), CONSTRAINT re_msg FOREIGN KEY (message_id) REFERENCES message (id) ON DELETE CASCADE, CONSTRAINT re_m FOREIGN KEY (member_id) REFERENCES member (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
