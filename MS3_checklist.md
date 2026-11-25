# Milestone 3: what we build, step by step

From the feedback on MS2: real email verification, group chat, sensitive-word moderation,
report and block, meetup poll with attendance, a public deployment, and a pilot with 2–3 groups
as acceptance criterion. Everything runs on free services.

Legend: [x] done · [ ] open · 👤 = something a team member has to do by hand

## Chosen systems (all free)

| Part | Choice | Why |
|---|---|---|
| Live chat | Socket.IO on the existing Express server | No extra service; falls back to polling on bad networks |
| Word filter | Own word list (English + Chinese) in `shared/` | No API, no cost, the team can edit the list |
| Database online | Neon PostgreSQL, free plan (1 GB, no credit card) | Same PostgreSQL as at home |
| Web server online | Render, free web service | Builds from GitHub; free tier sleeps after 15 min idle (first visit takes ~1 min) |
| Login emails online | Google Apps Script on bujiufriends@gmail.com, called over HTTPS | Render's free tier blocks SMTP; Apps Script sends as the real Gmail account (~100 mails/day) |
| 20:00 matching online | cron-job.org (free) calls a secret URL at 20:00 | The free server sleeps, so its own timer would miss 20:00 |

## Checklist

### 0. Starting point
- [x] 34 tests pass, Gmail login of bujiufriends@gmail.com works locally

### 1. Real email verification with NTU addresses ✅ (25 Nov)
- [x] 👤 (Felix, 25 Nov: arrived in the inbox, not junk) Each team member runs `npm run mail:test -- <own student ID>` and checks NTU inbox **and** junk folder
- [x] 👤 If it lands in junk: mark "not junk" and tell the pilot students to check junk
- [ ] 👤 Sign in on the local site with the real code from the email (not the terminal)

### 2. Group chat ✅ (25 Nov)
- [x] Messages table used: send, load history (50 per page), live updates (Socket.IO)
- [x] Only current members can read and write; text only, max 1000 characters, max 20 per minute
- [x] Chat screen behind "Open group chat" on the group page; 9 new tests, 4 new browser steps

### 3. Sensitive-word moderation ✅ (25 Nov)
- [x] Word list EN + ZH in `shared/src/wordFilter.ts`; matching words are replaced with ＊ before saving
- [x] A message made only of such words is refused; a filtered one says "some words were hidden"
- [x] Display name, real name and home country with such words are refused
- [x] Tests, also that harmless look-alikes (幹嘛, 我媽的, assume, cockpit) pass
- [ ] 👤 Chiang / Joanna: read the Chinese list and add words local students would actually use

### Extra (asked 25 Nov) ✅
- [x] 36 languages (11 shown, the rest behind "More languages") and "Other…" to type any language
- [x] Six levels for a language being learned, Beginner (A1) to Fluent (C2)
- [x] "What I want from <language>": conversation, friends, travel, studies, work, culture, pronunciation, reading & writing; the group sees it
- [x] Test accounts z00000001-3 with codes 1-3, together in one group (`npm run db:test-accounts`), off in production

### 4. Report and block ✅ (25 Nov)
- [x] Report a message (tap it in the chat) or a member (member list), with one of six reasons and details
- [x] Block a member: their messages are hidden for you (also live), the matching never groups you again (rule 5)
- [x] Leave a group
- [x] Suspended accounts are signed out at once, cannot sign in again, and are left out of the matching
- [x] Admin page for `ADMIN_STUDENT_IDS` (link in the profile), six tabs:
  overview (numbers, waiting per room, "Run the matching now"), reports (hide message, suspend, reviewed/dismiss),
  students (search, suspend/unsuspend), groups (close/reopen), rooms (add, switch off/on), log of every decision with its note
- [x] 14 new tests, 4 new browser steps
- [ ] 👤 Team: agree who is on the admin list, and a rule for decisions (e.g. suspend after 2 reports from different students, or 1 serious one)

### 5. Meetup poll and attendance ✅ (25 Nov)
- [x] A member proposes 1–4 options (time + place, up to 60 days ahead); everyone ticks what works
- [x] The proposer fixes one ("most votes" is marked) or cancels; each member answers "I'm in" / "Can't come"
- [x] After the date: "Did we meet?" and "Would you come again?" (private: only the own answer is shown); "Plan the next meetup"
- [x] Changes show up live in every open chat; one open plan per group at a time
- [x] 4 new tests, 2 new browser steps
- [ ] 👤 Try it with the test accounts (z00000001-3); to try "after the date", plan a meetup a few minutes ahead

### 6. Public deployment
- [x] Login emails through Apps Script (`deploy/mail-relay.gs`, only @ntu.edu.tw); `/api/health`; `/api/cron/matching` with secret
- [x] The matching cannot run twice at once; `render.yaml`; step-by-step guide in `DEPLOY.md`; 4 new tests
- [ ] 👤 Follow `DEPLOY.md`: Neon, Apps Script, Render, cron-job.org
- [ ] 👤 Someone outside the team signs up with a real NTU address on the public URL

### 7. Pilot with 2–3 groups (acceptance criterion)
- [ ] Results script: groups formed, "I'm in", "did we meet", "would come again", reports
- [ ] 👤 Recruit 9–18 students (mixed local / international), run matching, let them meet
- [ ] 👤 Collect the numbers for the final presentation
