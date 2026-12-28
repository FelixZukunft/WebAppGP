# 不揪？BUJU

BUJU matches local and international NTU students into small groups (3 to 6) based on a shared interest, for example night markets or a language pair, and gives each group a place to talk. The platform sets no place and no time; the group decides both itself.

Team J, Web Application Programming (IM5068), National Taiwan University, fall 2026.

**Live:** https://bujiu.onrender.com. Signing in there needs an NTU student ID (the code goes to the NTU mailbox). To try every screen without one, run it locally with the test accounts (see "Run it").

| Team | Role |
|---|---|
| 姜宇紘 (Louis) | QA/QC, Chinese word list, safety |
| Felix Zukunft | back end, chat, login mail, hosting |
| Dustin Nothwang | front end, matching |
| 李汪函 (Joanna) | project manager, project plan |

All four of us worked out the screens and the decisions behind them.

## What runs today

| Function | State |
|---|---|
| Sign-in with the NTU student ID and a 6-digit code (no password) | runs |
| Profile with languages, interests and public/private switches | runs |
| The two filter screens with rooms from the database | runs |
| Joining the next matching, alone or with a friend: the friend named by student ID sees an invitation in BUJU and joins with one tap or says no; stepping out again | runs |
| Matching: mixed groups of 3 to 6, every evening at 20:00 or by command | runs |
| Group page with the public profiles of the members | runs |
| Group chat, live (Socket.IO), text only | runs |
| Word filter on chat messages and public profile fields (English and Chinese) | runs |
| Report a message or member, block, leave a group | runs |
| Admin page for the team (`ADMIN_STUDENT_IDS`, and the team's own list in `server/src/env.ts`): reports, suspensions, groups, rooms, matching, decision log | runs |
| Meetup plan: options to vote on, the proposer fixes one, "I'm in", "did we meet?" and "would you come again?" | runs |
| Ready for free hosting: health check, matching by an outside timer, login emails through Apps Script | runs (see `DEPLOY.md`) |
| Email to every member when the matching formed their group | runs |
| Notice after three evenings without a group, with the busiest other room to try | runs |
| Deleting the account (reports and blocks stay on record under the student ID) | runs |
| On a phone BUJU can sit on the home screen and open like an app: the first visit from a phone's browser shows how (iPhone: Safari's steps; Android: Chrome's own dialog or its menu), once; icons from `client/icon/app-icon.svg` with `npm run icons` | runs; the Chinese of this page is still to be read |
| BUJU's name and mark on top of every page, on the sign-in screen and as the home-screen icon: a question mark with a lantern for its dot (`client/src/components/Logo.tsx`, `client/icon/app-icon.svg`) | runs |
| English/Chinese switch on every student screen (sign-in and profile page); a phone set to Chinese starts in Chinese; the admin page stays English | runs; the Chinese of the screens was read and corrected by Chiang on 29 Nov 2026, the word list is still under review, and the texts added on 1 Dec (invitation, day and time of a meetup) are still to be read |

Checked by 165 automated tests against a real PostgreSQL database and by a browser run of 55 steps (see "Tests").

<p>
  <img src="docs/screenshots/01-sign-in.png" width="190" alt="Sign-in screen">
  <img src="docs/screenshots/06-filter-rooms.png" width="190" alt="Room tiles">
  <img src="docs/screenshots/08-waiting.png" width="190" alt="Matching in progress">
  <img src="docs/screenshots/10-groups.png" width="190" alt="Group page">
</p>

## Run it

You need Node.js 22 or newer and Docker.

```bash
cp .env.example .env      # then put a long random string into SESSION_SECRET
npm install
npm run db:up             # PostgreSQL 16 in Docker
npm run db:migrate        # creates the eighteen tables
npm run db:seed           # fills the interests and the starter rooms
npm run dev               # API on http://localhost:3000, website on http://localhost:5173
```

Open http://localhost:5173 (best at phone width).

- **Test accounts (fastest way to try it):** `npm run db:test-accounts` creates three students with finished profiles, already together in one group. Sign in with `z00000001` and code `1`, `z00000002` / `2`, `z00000003` / `3`; no email is sent. Use a second browser or a private window for each. They are switched off in production (`NODE_ENV=production`) unless `TEST_ACCOUNTS=on`.
- **Signing in while developing:** type anything that looks like a student ID, for example `b12345678`. No email is sent unless SMTP settings are in `.env`; the code is printed in the terminal of the server instead.
- **Real emails:** fill in the `SMTP_...` lines in `.env` (`.env.example` shows how with a Gmail account), then run `npm run mail:test -- <your student ID>` and look in your NTU inbox and junk folder. The server checks the mail login when it starts and says so in the terminal. In production (`NODE_ENV=production`) it refuses to start without SMTP settings. One student ID gets at most one code per minute.
- **Trying the matching:** sign in with a few student IDs (at least one local and two international students, or the other way round), let each join the same room, then run `npm run match`. It does right now what the server does on its own at 20:00. (The server checks every 30 seconds and when it starts, runs each evening once, and makes up a 20:00 it slept through until midnight: `server/src/matching/evening.ts`.)
- **Pilot numbers:** `npm run pilot` counts sign-ups, groups, meetup plans, "I'm in" answers, "did we meet?" and "would you come again?" from the database; test accounts, the team and the placeholders below are left out, and it says how many groups had a placeholder.
- **Placeholder internationals (pilot only):** when many local students take part and few international ones, `npm run placeholders` shows per room how many made-up international students the locals waiting there would need for a group; `-- --add` adds them before the matching at 20:00, `-- --stop` takes them out of the rooms again, and `-- --leave` takes them out of the groups they are in after the pilot (the groups and their real students stay). With `PILOT_PLACEHOLDERS=on` set on the server (Render; `render.yaml` sets it during the pilot), every matching does the adding by itself right before it forms the groups, whether the timer, cron-job.org or the admin page starts it; remove the setting when the pilot ends. The local students must be told before they join that some international profiles are placeholders run by the team. A placeholder has "(test)" in its name and an ID no NTU student has (`z99ph0001`, ...), cannot sign in, never gets email, and draws its languages and interests from the same made-up population as `npm run simulate`. Against the live database it needs the production `DATABASE_URL`.
- **One server, as in production:** `npm run build && npm start` serves the website and the API together on http://localhost:3000.

## Online

`DEPLOY.md` shows how to put BUJU online for free: Render (server), Neon (database), a Google Apps Script
on the team's Gmail account (login emails) and cron-job.org (the 20:00 matching). `render.yaml` holds the settings.

## Tests

```bash
npm test                  # 165 tests: the API against a real test database, and the matching rules
npm run check:browser     # 55 steps in a real headless Chrome; needs Google Chrome
npm run check:i18n        # every sentence of the website has a Chinese text in client/src/zh.ts
npm run icons             # draws the home-screen icons (client/public/*.png) from client/icon/app-icon.svg
npm run simulate          # measures the matching on made-up rooms (no database): fit of the groups and time
```

## How the matching works

Every evening, room by room, over everyone waiting there (`server/src/matching/rules.ts`).

**Hard rules.** A group has 3 to 6 students, local and international, neither side above two thirds.
Two friends who named each other for the room sit in the same group or both keep waiting: one names the other by
student ID, the other accepts the invitation (or types the first one's student ID, which counts the same).
Two students with a block between them never share a group.

**Fit between two students**, from 0 to 12, out of their profiles:

| what | points |
|---|---|
| they share a language both can hold a conversation in (native, or learned to intermediate or better) | 3 |
| one speaks a language the other is learning | 2, counted in each direction |
| both learn the same language, at most one level apart | 1 |
| both are here for the same thing ("both" goes with everything) | 1 |
| interests | 3 times the share of all their interests that the two have in common |

The weights are our judgement. The pilot's answers ("did we meet?", "would you come again?") should correct them.

**Search.** Splitting a room into groups with the highest total fit has no quick exact solution, so the matching
searches for a good one: (1) it works out how many groups there are and how many local and international seats each
has, (2) friends are seated first, then again and again the student who fits best into one of the groups, (3) two
students of the same kind change seats as long as that raises the fit of all groups together.
A search that tries millions of further swaps gains another 2 to 3%, so step 3 stops close to what this score allows.

**Measured** with `npm run simulate` on made-up rooms (the shares of locals, languages and interests in them are our
guesses). Fit score of the average pair of students who share a group, the same for the weakest group in the room,
and how many pairs in a group have a language to talk in:

| students in the room | | fit per pair | weakest group | pairs who can talk | time per room |
|---|---|---|---|---|---|
| 30 | random seats | 5.13 | 3.68 | 65% | |
| | best fit first | 5.91 | 3.60 | 74% | |
| | with swaps (the matching) | 6.21 | 4.13 | 78% | under 1 ms |
| 300 | random seats | 5.28 | 2.75 | 69% | |
| | best fit first | 6.97 | 2.27 | 85% | |
| | with swaps (the matching) | 7.26 | 3.55 | 88% | 29 ms |
| 3,000 | random seats | 5.10 | 1.53 | 65% | |
| | best fit first | 7.54 | 2.50 | 84% | |
| | with swaps (the matching) | 7.86 | 2.77 | 88% | 3.2 s |

The first version of step 2 looked at every student and every group again for every seat and took 45 seconds
for 3,000 students; it now keeps each student's fit to each group up to date and takes about one second.

`npm run check:browser` starts its own server and its own empty database, plays one student on a phone-sized screen from sign-in to the group page, and writes the screenshots to `docs/screenshots/`. The other students in those screenshots are test accounts that the script signs up through the same API.

## How the code is organised

```
shared/   what both sides agree on: fixed lists, input rules (Zod), the shapes of the API answers
server/   Node.js + Express + Prisma
  prisma/schema.prisma      the eighteen tables
  src/routes/               one file per area: signIn, me, rooms, invitations, groups, messages, safety, meetups, admin, system
  src/matching/rules.ts     the matching rules as plain functions (no database)
  src/matching/run.ts       reads who is waiting, forms the groups, saves them
  src/matching/simulate.ts  made-up rooms and the measure of how good a set of groups is
  test/                     API tests and matching tests
client/   React + Vite + Tailwind CSS, built for phone width
  src/pages/                HomeScreen (first visit on a phone), SignIn, Profile, Match (two filter screens), Waiting, Groups, GroupChat, Admin
  src/homeScreen.ts         when the home-screen page shows, and Chrome's own "add" on Android
  public/manifest.webmanifest  name, icons and own window when BUJU sits on a home screen
  src/api.ts                every call to the back end
e2e/      the browser run
```

Everything is TypeScript. The front end and the back end import the same input rules from `shared/`, so a profile is checked by the same code in the browser and on the server.

## API

All addresses start with `/api`. Every answer is `{ "data": ... }` or `{ "error": { "code", "message", "fields"? } }`. All calls except the first two need the session cookie.

| Call | What it does |
|---|---|
| `POST /login-codes` | sends a login code to `<student ID>@ntu.edu.tw` |
| `POST /session` | checks the code and signs in (sets an httpOnly cookie) |
| `DELETE /session` | signs out |
| `GET /me` | the signed-in student's profile |
| `PUT /me/profile` | saves the whole profile in one step |
| `GET /options` | the lists to pick from: languages, interests, rooms |
| `GET /rooms` | all rooms, each with the student's own waiting request |
| `POST /rooms/:id/requests` | joins tonight's matching for a room, optionally with a friend, who then sees an invitation |
| `GET /invitations` | students who named the signed-in student as their friend for a room and wait for an answer |
| `POST /invitations/:id/accept` | joins that room's matching together with the friend |
| `POST /invitations/:id/decline` | says no; the one who invited takes part alone and is told |
| `DELETE /requests/:id` | steps out of the matching again |
| `GET /groups` | the student's groups with the members' public profiles |
| `GET /groups/:id` | one group; members only |
| `GET /groups/:id/messages` | the newest 50 chat messages; `?before=<id>` loads older ones |
| `GET`/`POST /groups/:id/meetups` | the group's meetup plans; propose one with 1 to 4 options |
| `PUT /meetups/:id/votes`, `POST /meetups/:id/fix`, `POST /meetups/:id/cancel` | vote; the proposer fixes an option or cancels |
| `PUT /meetups/:id/response` | "I'm in" (`going`) before the date; `met` and `wouldComeAgain` after it |
| `POST /reports` | reports a member, or one message (`messageId`) |
| `GET`/`POST /blocks`, `DELETE /blocks/:userId` | the students one has blocked; block; unblock |
| `POST /groups/:id/leave` | leaves a group |
| `/admin/...` | the admin page (team only): `overview`, `reports`, `students`, `users/:id`, `messages/:id`, `groups`, `rooms`, `matching`, `actions` |
| `POST /groups/:id/messages` | sends a message (word filter first); members get it live over Socket.IO (`/socket.io`) |

## Documents

The milestone reports are in `reports/` (`MS1/`, `MS2/`, `MS3/`, and the report figures in `figures/`).
The slides are in `presentations/`: the rehearsal of 9 December (`BUJU_Rehearsal_MS4.pptx`) and the final presentation of 23 December (`BUJU_Final_with-videos.pptx`).
