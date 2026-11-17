# BUJIU code walkthrough

For all four of us: in the final presentation one member per group is drawn at random for the Q&A, so everyone should be able to explain how the system works. Read this with the code open. The fastest way to own it is to run it and break it once (section 4).

## 1. The one picture

```
phone browser                    one Node.js server                     PostgreSQL
client/ (React)   --fetch-->     server/src/app.ts  --Prisma-->        11 tables
  pages/*.tsx       /api/...       routes/*.ts
  api.ts          <--JSON---       { data } or { error }
        \________ both import shared/src/index.ts ________/
              (fixed lists, input rules, answer shapes)
```

Three folders, one language (TypeScript). `shared/` is the reason a profile is checked by the same rules in the browser and on the server.

## 2. One request, start to finish: "join the night market"

1. `client/src/pages/Match.tsx`, `JoinSheet`: the tap calls `useJoinRoom()`.
2. `client/src/api.ts`, `call()`: `fetch("/api/rooms/4/requests", { method: "POST" })`. The session cookie goes along by itself.
3. `server/src/app.ts`: `requireUser` (in `auth.ts`) reads the cookie, checks the signature, finds the user.
4. `server/src/routes/rooms.ts`: checks the room exists, the profile is complete (else 422), the friend exists (else 422), nobody waits twice (else 409), then `prisma.matchRequest.create`.
5. PostgreSQL stores the row in `match_requests`. A unique index refuses a second waiting request even if two taps arrive together.
6. The answer `{ data: { id, status: "waiting", matchingAt: "20:00" } }` goes back; `api.ts` reloads the rooms; the screen shows "matching in progress".

At 20:00 `server/src/index.ts` (node-cron) calls `matching/run.ts`, which reads everyone waiting, lets `matching/rules.ts` form the groups and saves them in one transaction per group.

## 3. Questions you may get, with the short answer

| Question | Answer |
|---|---|
| Why no passwords? | A 6-digit code goes to `<student ID>@ntu.edu.tw`. Whoever reads that mailbox is an NTU student. Nothing to steal or forget. `routes/signIn.ts` |
| How is the code stored? | Only as a hash with a server secret mixed in (HMAC), 10 minutes, 5 tries. A plain hash of 6 digits could be tried out. `auth.ts` |
| What is the session? | A signed token (JWT) in an httpOnly cookie. Page scripts cannot read it. `auth.ts`, `setSessionCookie` |
| Why PostgreSQL and not MongoDB? | The data is relations (users, interests, groups), and the database enforces rules for us: primary keys, foreign keys, unique constraints. `prisma/schema.prisma` |
| What is a junction table here? | `user_interests` and `group_members`: each turns many-to-many into two one-to-many relations. The composite key stops a double entry |
| What does Prisma do? | It is the ORM: the schema file describes the tables, a migration creates them, and queries are typed (`prisma.user.findUnique`) |
| What are the matching rules? | 3 to 6 students, both sides present, neither above two thirds, friends together; then prefer matching languages and shared interests. `matching/rules.ts` |
| How does the matching work? | Four steps: pair friends, send home the surplus of the larger side, plan the seats per group, seat students (friends first, then always the best fit). Each step is one function |
| Why once a day? | A pool to choose from. The first three students to join would rarely be the best fit |
| How do you know it works? | 32 tests against a real database (`npm test`), one of them runs every pool from 0 to 40 on each side; and a browser run of 23 steps (`npm run check:browser`) |
| What is REST here? | URLs are nouns, the HTTP method is the verb: `POST /session` signs in, `DELETE /session` signs out. Status codes: 400 wrong input, 401 not signed in, 403 not a member, 409 already waiting, 422 profile incomplete |
| What is not built? | Chat, word filter, reports, emails, language switch, deployment. The tables for messages and reports already exist |

## 4. Do this once (20 minutes)

```bash
npm run db:up && npm run dev      # first time: see the README for the set-up steps
```

1. Open http://localhost:5173, sign in as `b12345678`. Where does the code appear? (Terminal of the server.) Find the line in `server/src/mail.ts` that prints it.
2. Type a wrong code. Which status code does the Network tab show, and which line in `routes/signIn.ts` sent it?
3. Save the profile without a native language. Find the rule that refused it in `shared/src/index.ts`. Change its message, reload, see it change in the browser.
4. Join "Night market" twice from the Network tab (resend the request). Which status comes back, and which two places in the code guarantee it?
5. In `server/test/matching.test.ts`, change the expected group sizes in one test and run `npm test`. Read the failure, then undo it.

If you can do these five without looking here, you can explain the system.
