-- Meetings were removed on 29 Dec 2026. An old proposal stays in its chat as an ordinary message, and its notices no longer count as new.
UPDATE message m JOIN meeting x ON x.id = m.meet_id SET m.kind = 'text', m.text = CONCAT(x.type, ', ', DATE_FORMAT(x.day, '%e %b %Y'), ', ', x.time) WHERE m.kind = 'meet';
UPDATE notif SET is_read = 1 WHERE kind LIKE 'meet%' AND is_read = 0;
