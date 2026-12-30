# Progress

Read this first when somebody writes "continue".

## Done
All 8 parts of `docs/PROMPT-website.md`: setup and permission layer; register, login, forgot, invites, photos; admin approvals; home, lists, search, profile, criteria; interests, consent, chats, voice notes, notifications; kundali, opinion, notes, block, report, privacy, delete; Premium, stories, help, admin; Hindi, sizes, keyboard, speed, security, Hostinger guide.

- Start on this computer: `npm run site` (http://localhost:3100). New sample families: `npm run db:seed -- --reset`. Stop the database: `npm run db:stop`.
- Admin → Import: profiles from a CSV file (sample file, every row checked first, then saved in steps of 100). Admin → a member → Add photo.
- Tests: `npm test`. Upload ZIP: `git archive --format=zip -o maheshmilan-site.zip HEAD`.
- Going live: `DEPLOY-VERCEL.md` or `DEPLOY-HOSTINGER.md`.
- On Vercel files live in the table `filebox`, the database is TiDB Cloud, timed work runs once a day. Every push runs all tests on MariaDB, MySQL and TiDB (GitHub Actions).

## Not tested, because it needs the owner's accounts
Real SMS (MSG91), real email, real payment and refund (Razorpay), browser push, the Hostinger server itself, real phones, a screen reader program.

## Left
Nothing from the prompt. The phone app is a separate project and can use `/api/v1` with a token.

## Decisions
- Import: rows wait in Approvals, no SMS is sent, the owner of the mobile number logs in with a code. Name, bride or groom, birth date, height, marital status and mobile are needed. An unclear needed cell stops the row, an unclear extra cell is left empty and told. The same person (name and birth date) is never added twice. No button removes a whole import.
- One API door: `app/api/v1/[...path]/route.ts` -> `server/api.ts`. Cookie on the web, token in the app. Rules live on the server only.
- Interests, chats and contact numbers work only between a bride's and a groom's family. Two brides or two grooms may only look.
- Profile code is `SB` + number. One phone on several profiles: choose the profile after the password.
- Two separate logins (29 Dec 2026, asked by the owner): the login page starts with **Son / Daughter** or **Parents / Family**. The wrong choice is refused, but only after the right password (`ofKind` in `server/data/auth.ts`). Each login has its own mobile number and password on one Profile ID. The last step of registration can make the second login at once: a link to send. With a Profile ID the family also says who: Parents, Brother, Sister, Other relative. An app that sends no `rel` still works.
- Free members: main photo only, shortened name, replies only. Everything opens after acceptance or with Premium.
- Chats (28 Dec 2026, asked by the owner): no group chat and no switch on top. With every connected profile there are two separate chats in the list, **the person** and **the family**. Who reads what is decided in one place, `Place` in `server/data/access.ts`: `us` = both candidates alone, `lo`/`hi` = one candidate with the family of the other, `elders` = both families without the candidates. The candidate never learns that the other side writes to the own family. One look everywhere (29 Dec 2026): the list has one card per profile, on top the person with their photo (pink), below it the family as a blue circle, never the same picture twice. Under the name and at the start of the chat it says who sees it.
- Chat tabs (29 Dec 2026, drawn by the owner, replaces "no switch on top"): one card per profile, and inside one name with two tabs, **Self** and **Family**, each with its own number of new messages. The tabs are small and on the right, the whole chat is pink for Self and blue for Family. They are still two separate private chats.
- Chat, second round (29 Dec 2026, owner): the list shows only photo, name and the number of new messages. Self and Family are folder tabs on the right, and only the box that belongs to the open tab is pink or blue (replaces "the whole chat"). The sentence about who reads the chat appears once per login and device, ready-made sentences and "They will see this from" are gone, emoji were added (`ui/emoji.ts`), and Escape closes the open chat.
- Chat, third round (29 Dec 2026, owner): name and tabs share one row; the two tabs have the same width, no gap, and the open one slides and curves into its box. The emoji window (`ui/emoji.tsx`, names in `ui/emoji-data.json` from Emojibase, MIT) holds every emoji the device can draw, with search in English, Hindi and Hinglish and a cross. Windows browsers cannot draw country flags, so they are left out there. Everybody can react to a message (table `reaction`, one for each login and message); only those who share that chat see it, and no notification is sent. Home shows chats side by side.
- Chat, fourth round (29 Dec 2026, owner): looks like Messenger. Round photos without rings, small name above and time below each group, no Self/Parents labels on messages, no side lines, no white frame or border around the chat. Read marks are gone for everybody (the server no longer sends them) and so is Listen in chats. The number of new messages stays 6 seconds on the tab that opens, so it is clear who wrote.
- Chat, fifth round (29 Dec 2026, owner chose from pictures): no name in a chat with the bride or groom. In a family chat the name and relation (Kavita, Mother) stand inside the bubble, only when another person starts to write. The time stands beside the bubble and shows only on press and hold, or under the mouse, and the bubble never changes its size (it was inside at first; the owner did not want the bubble to grow). A bubble is as wide as its longest line (`fit` in `chat.tsx`); the same hold opens the reactions and, on phones, Copy. Parents say Mother or Father when they register, join or on the Family page (`PUT family/me`); older logins stay "Parents" until they choose.
- Chat on phones (29 Dec 2026, owner): the name at the top is always one line. A tap on Self or Family moves the tab at once with position and opacity only, and the other messages are drawn two frames later (`turn` in `ThreadBox`), so slow phones stay smooth.
- Compare was removed on 29 Dec 2026, asked by the owner. The old address `/compare` leads to the matches.
- Meetings and the calendar were removed on 29 Dec 2026, asked by the owner. `/meets` leads to the chats. Update 007 turned old proposals into ordinary messages; the table `meeting` stays but nothing uses it.
- A chat takes photos (made smaller, without location data) and PDF files up to 4 MB. Nobody outside the chat can open them, the admin cannot either.
- Somebody who uses a profile alone has only the person chat. While the candidate has no login yet, only the family chat is there and the parents' yes counts. A profile made for a candidate who never joins is deleted after 21 days.
- Before our team has approved a profile, it sees three good matches in full (chosen once, `profile.peek`). All others are blurred: the server sends only the Profile ID, age, height, state, match and a small blurred photo. Search filters still count for them, but nobody is found by name. It cannot send interests or write. Families it already talked to stay open. Approving a profile also approves its waiting photos.
- Every page of a downloaded biodata has our logo, name and address at the top and at the bottom.
- The live site on Vercel adds missing table updates itself: the first request of a new version waits for them (`ready()` in `server/data/migrate.ts`). The admin button stays for the case that this fails.
- Deleting a profile deletes chats, photos and files. Payment records stay for the accounts.
- Share links last 30 days and never show phone numbers. One reminder a day, at most five.
- A 100% complete profile gets 30 days of Premium, once.
- Photo request: a full "Ask for a photo" button under an empty photo on the profile, the small one on cards. The family that asked is told when the photo is approved; a declined photo keeps the request open.
- Kundali box on a profile: always shown for a possible match. Without a score it says why, and "Ask for birth details" tells the other family once; when they fill them in, the families that asked are told. Registration asks for time and place of birth too, both optional.
- Kundali: Ashtakoot (36 guna), Lahiri ayanamsa, positions from astronomy-engine (MIT licence). Moon and Mars are tested against NASA JPL Horizons. Six couples were compared with Drik Panchang: 47 of 48 numbers are the same (Yoni deer and cow: 3 here, 2 there). The page has two sides, girl and boy; the own side fills in by itself. Members are matched from the Guna button of a profile or from the best matches. Nadi and Bhakoot dosha show when a classical rule cancels them (the points stay 0); a remedy is left to the pandit. Traditions differ by a point or two in Gana and Yoni.
- Profile views (30 Dec 2026): a notification for each family that opens a profile, at most once a week per family. The first 10 families are free to see, the rest with Premium (`FREE_VISITORS` in `lib/lists.ts`). The server sends only a number for the hidden ones.
- Biodata: PDFs with text fill the form. Scans are kept and the person fills the form.
- Terms, privacy and refund texts are drafts: a lawyer should read them.
- OTP: 5 tries, 10 minutes. The admin password needs 10 characters or more.
- For every religion and community (24 Dec 2026). Both are optional fields, with search, partner wishes, CSV and biodata. The admin can still name one community in Settings.
