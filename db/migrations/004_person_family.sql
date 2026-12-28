-- Two separate chats instead of rooms: with the person, and with the family. Every line may run twice without harm.
-- us = the two candidates. elders = the two families, without the candidates. lo and hi = the candidate of the profile with the lower (higher) number, with the family of the other profile. all = the old group room, not used any more.
ALTER TABLE message MODIFY room ENUM('all','us','elders','lo','hi') NOT NULL;
ALTER TABLE read_mark MODIFY room ENUM('all','us','elders','lo','hi') NOT NULL;
ALTER TABLE typing MODIFY room ENUM('all','us','elders','lo','hi') NOT NULL;
ALTER TABLE meeting MODIFY room ENUM('all','us','elders','lo','hi') NOT NULL;
-- Old group messages move to one of the new chats of their writer. Nobody gets to read anything that they could not read before.
UPDATE message m JOIN chat c ON c.id = m.chat_id JOIN member w ON w.id = m.by_member JOIN member t ON t.profile_id = IF(m.from_id = c.lo, c.hi, c.lo) AND t.status = 'active' AND (t.rel = 'self') = (w.rel = 'self') SET m.room = IF(w.rel = 'self', 'us', 'elders') WHERE m.room = 'all';
UPDATE message m JOIN chat c ON c.id = m.chat_id JOIN member w ON w.id = m.by_member SET m.room = IF((w.rel = 'self') = (m.from_id = c.lo), 'lo', 'hi') WHERE m.room = 'all';
UPDATE meeting m JOIN chat c ON c.id = m.chat_id JOIN member w ON w.id = m.by_member JOIN member t ON t.profile_id = IF(m.from_id = c.lo, c.hi, c.lo) AND t.status = 'active' AND (t.rel = 'self') = (w.rel = 'self') SET m.room = IF(w.rel = 'self', 'us', 'elders') WHERE m.room = 'all';
UPDATE meeting m JOIN chat c ON c.id = m.chat_id JOIN member w ON w.id = m.by_member SET m.room = IF((w.rel = 'self') = (m.from_id = c.lo), 'lo', 'hi') WHERE m.room = 'all';
INSERT IGNORE INTO read_mark (chat_id, room, member_id, last_id, at) SELECT r.chat_id, IF(w.rel = 'self', 'us', 'elders'), r.member_id, r.last_id, r.at FROM read_mark r JOIN member w ON w.id = r.member_id WHERE r.room = 'all';
INSERT IGNORE INTO read_mark (chat_id, room, member_id, last_id, at) SELECT r.chat_id, IF((w.rel = 'self') = (w.profile_id = c.lo), 'lo', 'hi'), r.member_id, r.last_id, r.at FROM read_mark r JOIN member w ON w.id = r.member_id JOIN chat c ON c.id = r.chat_id WHERE r.room = 'all';
DELETE FROM read_mark WHERE room = 'all';
DELETE FROM typing;
UPDATE notif n JOIN member w ON w.id = n.member_id SET n.route = CONCAT(SUBSTRING_INDEX(n.route, '/', 2), IF(w.rel = 'self', '/person', '/family')) WHERE n.route LIKE 'chat/%/all';
UPDATE notif SET route = CONCAT(SUBSTRING_INDEX(route, '/', 2), '/person') WHERE route LIKE 'chat/%/us';
UPDATE notif SET route = CONCAT(SUBSTRING_INDEX(route, '/', 2), '/family') WHERE route LIKE 'chat/%/elders';
