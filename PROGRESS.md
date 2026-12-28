# Progress

Read this first when somebody writes "continue".

## Done
All 8 parts of `docs/PROMPT-website.md`: setup and permission layer; register, login, forgot, invites, photos; admin approvals; home, lists, search, profile, criteria; interests, consent, chat rooms, voice notes, notifications; kundali, compare, meetings, opinion, notes, block, report, privacy, delete; Premium, stories, help, admin; Hindi, sizes, keyboard, speed, security, Hostinger guide.

- Start on this computer: `npm run site` (http://localhost:3100). New sample families: `npm run db:seed -- --reset`. Stop the database: `npm run db:stop`.
- Admin → Import: profiles from a CSV file (sample file, every row checked first, then saved in steps of 100). Admin → a member → Add photo.
- Tests: `npm test`. Upload ZIP: `git archive --format=zip -o mahesh-milan-site.zip HEAD`.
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
- Relations at login: Self, Parents, Brother, Sister, Other relative.
- Free members: main photo only, shortened name, replies only. Everything opens after acceptance or with Premium.
- Two people alone have one simple chat, stored as private, so a family that joins later cannot read it.
- The candidate has not joined yet: the parents' yes counts and there is no private room. A profile made for a candidate who never joins is deleted after 21 days.
- A new profile can look around before approval, but cannot write. Approving a profile also approves its waiting photos.
- Deleting a profile deletes chats, photos and files. Payment records stay for the accounts.
- Share links last 30 days and never show phone numbers. One reminder a day, at most five.
- A 100% complete profile gets 30 days of Premium, once.
- Kundali: Ashtakoot (36 guna), Lahiri ayanamsa, positions from astronomy-engine (MIT licence). Dosha cancellation is left to the pandit.
- Biodata: PDFs with text fill the form. Scans are kept and the person fills the form.
- Terms, privacy and refund texts are drafts: a lawyer should read them.
- OTP: 5 tries, 10 minutes. The admin password needs 10 characters or more.
- For every religion and community (24 Dec 2026). Both are optional fields, with search, partner wishes, CSV and biodata. The admin can still name one community in Settings.
