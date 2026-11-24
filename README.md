# 不揪？BUJIU

BUJIU matches local and international NTU students into small groups (3 to 6) based on a shared interest, for example night markets or a language pair, and gives each group a place to talk. The platform sets no place and no time; the group decides both itself.

Team J, Web Application Programming (IM5068), National Taiwan University, fall 2026.

## What runs today

| Function | State |
|---|---|
| Sign-in with the NTU student ID and a 6-digit code (no password) | runs |
| Profile with languages, interests and public/private switches | runs |
| The two filter screens with rooms from the database | runs |
| Joining tonight's matching, alone or with one friend; stepping out again | runs |
| Matching: mixed groups of 3 to 6, every evening at 20:00 or by command | runs |
| Group page with the public profiles of the members | runs |
| Group chat, word filter, reports, emails to group members, English/Chinese switch | not built yet (Milestone 3) |

Checked by 32 automated tests against a real PostgreSQL database and by a browser run of 23 steps (see "Tests").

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
npm run db:migrate        # creates the eleven tables
npm run db:seed           # fills the interests and the starter rooms
npm run dev               # API on http://localhost:3000, website on http://localhost:5173
```

Open http://localhost:5173 (best at phone width).

- **Signing in while developing:** type anything that looks like a student ID, for example `b12345678`. No email is sent unless SMTP settings are in `.env`; the code is printed in the terminal of the server instead.
- **Real emails:** fill in the `SMTP_...` lines in `.env` (`.env.example` shows how with a Gmail account), then run `npm run mail:test -- <your student ID>` and look in your NTU inbox and junk folder. The server checks the mail login when it starts and says so in the terminal. In production (`NODE_ENV=production`) it refuses to start without SMTP settings. One student ID gets at most one code per minute.
- **Trying the matching:** sign in with a few student IDs (at least one local and two international students, or the other way round), let each join the same room, then run `npm run match`. It does right now what the server does on its own at 20:00.
- **One server, as in production:** `npm run build && npm start` serves the website and the API together on http://localhost:3000.

## Tests

```bash
npm test                  # 32 tests: the API against a real test database, and the matching rules
npm run check:browser     # 23 steps in a real headless Chrome; needs Google Chrome
```

`npm run check:browser` starts its own server and its own empty database, plays one student on a phone-sized screen from sign-in to the group page, and writes the screenshots to `docs/screenshots/`. The other students in those screenshots are test accounts that the script signs up through the same API.

## How the code is organised

```
shared/   what both sides agree on: fixed lists, input rules (Zod), the shapes of the API answers
server/   Node.js + Express + Prisma
  prisma/schema.prisma      the eleven tables
  src/routes/               one file per area: signIn, me, rooms, groups
  src/matching/rules.ts     the matching rules as plain functions (no database)
  src/matching/run.ts       reads who is waiting, forms the groups, saves them
  test/                     API tests and matching tests
client/   React + Vite + Tailwind CSS, built for phone width
  src/pages/                SignIn, Profile, Match (two filter screens), Waiting, Groups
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
| `POST /rooms/:id/requests` | joins tonight's matching for a room, optionally with a friend |
| `DELETE /requests/:id` | steps out of the matching again |
| `GET /groups` | the student's groups with the members' public profiles |
| `GET /groups/:id` | one group; members only |

## Documents

The milestone reports are in the top folder of this repo (`MS1_…`, `MS2_…`).
