# 不揪？(BUJU), Milestone 3: Development Progress, Implementation and Testing

> The text of the Milestone 3 report as handed in on 2 December 2026, in English, for reading and searching.
> What was handed in is the Chinese PDF, `MS3_Report_ZH.pdf` in this folder; the pictures are only there.
> Its numbers and screenshots are those of 28 and 29 November; the last paragraph of section 5 says what changed on 1 December.

Web Application Programming (IM5068), Group J: 李汪函 Li Wang-Han (PM), 姜宇紘 Chiang Yu-Hung (QA/QC), Dustin Wolfgang Nothwang and Felix Zukunft (front end and back end). 2 December 2026.

BUJU is online at https://bujiu.onrender.com. The name is BUJU again, as in Milestone 1; the address keeps the spelling of the Milestone 2 report. Since Milestone 2 we built the group chat, the word filter, report and block, an admin page and the meetup plan, moved the system to a public server, put every student screen into Chinese as well, and gave the matching a score for how well two students fit. Unless another date is given, every number and screenshot comes from runs on 28 and 29 November 2026. Table 1 answers the feedback on Milestone 2.

| The feedback on Milestone 2 asks for | State, and where this report shows it |
|----|----|
| Real email verification, group chat, sensitive-word moderation, report and block, meetup poll with attendance confirmation | All five run (Table 2; Figures 1, 2 and 4; tests T1 and T2). |
| Deployment to a public environment | Online since 25 November on free services (Figure 6). |
| "Only NTU students can log in" validated with real codes sent to NTU mailboxes | A first code reached a team member's NTU inbox on 25 November. On 28 November a second team member signed in on the public site with a code that arrived in that member's NTU mailbox (test T6). |
| The whole flow used by people outside the development team; safety and matching quality tested with real users; the pilot as an acceptance test | Not done yet for people outside the team. On 1 December three team members ran the whole flow together on the public site (section 5). The pilot with two or three groups is the acceptance test (section 6). |

*Table 1: The four requests of the feedback on Milestone 2 and their state.*

# 1. Overall Development Progress (整體開發進度)

Table 2 lists the six core features of Milestone 2 (its Table 2) and the open items of its plan (its Table 12) with their state today. "Completed" means that the feature runs in the public version and is covered by automated tests or by the browser run. No item is blocked.

| Feature | Planned for | Status | Evidence |
|----|----|----|----|
| Sign-in with the NTU student ID and a 6-digit code by email | built; real email by 2 Dec | Completed | Figure 1; T6 |
| Profile creation, rooms, joining the evening's matching alone or with a friend, group page | built | Completed | Figure 1; T5 |
| Matching every evening at 20:00, mixed groups of 3 to 6 | built | Completed | Section 2.3; T3, T4 |
| Chat inside the group, with a word filter in English and Chinese | 2 Dec | Completed | Figure 2; Table 3; T1 |
| Meetup plan: poll on time and place, "I'm in", and after the date "did we meet?" and "would you come again?" | 2 Dec | Completed | Figure 2; Table 3 |
| Report and block; leaving a group; admin page for the team | 9 Dec | Completed | Figures 2 and 4; Table 3; T2. Two points of the design are not built yet (section 4) |
| Public server, database online, login emails, 20:00 timer | 2 Dec | Completed | https://bujiu.onrender.com; Figure 6 |
| Notice after three evenings without a group; deleting the account | 9 Dec | Completed | Figure 3 |
| Email when a group is formed; English/Chinese switch | if time allows | Completed | Figure 3; T3. In the team's run of 1 Dec the email reached the inbox. Chiang read and corrected the Chinese of the screens on 29 Nov |
| Automated tests | 9 Dec | Completed | 127 tests and 42 browser steps, all passed (section 5) |
| Proof with real NTU mailboxes and with users outside the team | asked for in the feedback | In Progress | Two team members' mailboxes so far (T6); students outside the team come with the pilot |
| Pilot: two or three real groups meet | 3 to 14 Dec | Not Started | On schedule; now the acceptance test (section 6) |
| Photos and voice messages after a group vote | designed only | Not Started | Not planned for this semester |

*Table 2: State of the planned features on 29 November 2026, with the evidence for each.*

Against the schedule of Milestone 2 the building is ahead and no item is late: everything due on 2 and on 9 December is finished, and so are the two items planned only "if time allows". What the old plan did not contain is the proof with real users that the feedback asks for; it now sets the order of the remaining work (section 6).

# 2. Implementation Results (實際系統實作成果)

Every screen below reads and writes the real PostgreSQL database through the API; there is no mock data. The server has 40 endpoints and one live connection for the chat, and the database has 17 tables (Figure 5). Figures 1 to 4 are screenshots of the running system from the browser run of 29 November.

*(picture: see the PDF)*

*Figure 1: Getting a group, on a phone-sized screen. From left to right: sign-in, profile, room tiles, joining the evening's matching with a friend, waiting until the friend has agreed, group page.*

*(picture: see the PDF)*

*Figure 2: Inside a group. From left to right: chat with a masked word, the report sheet, the member list with a blocked member, proposing a meetup, voting, and the fixed plan with "You're in".*

## 2.1 Three main flows, from the screen to the database (重要功能的實際操作流程)

- **Flow A, getting a group (Figure 1).** The student types the student ID; POST /login-codes sends a code to \<student ID\>@ntu.edu.tw and POST /session checks it. PUT /me/profile saves the profile. A tap on a room calls POST /rooms/:id/requests, which stores a waiting request. At 20:00 the matching forms the groups (section 2.3), writes groups and group_members and sends every member an email. In the run of 29 November nine students waited for the night market (four local, five international): the matching formed a group of five and a group of four, and the two requests for the café stayed waiting, because two students are not a group.

- **Flow B, chat, report and block (Figures 2 and 4).** POST /groups/:id/messages runs the word filter and saves the message; the live connection delivers it to every member who has the chat open. A tap on a message opens the report sheet (POST /reports). POST /blocks hides the sender's messages for the blocker and keeps the two out of the same group in every later matching. The team sees the report on the admin page, can hide the message or suspend the account, and every decision is logged.

- **Flow C, planning the meetup (Figure 2).** A member proposes up to four options with time and place (POST /groups/:id/meetups), the others vote (PUT /meetups/:id/votes), the proposer fixes one option, and each member answers "I'm in" or "Can't come". After the date the app asks "did we meet?" and "would you come again?".

*(picture: see the PDF)*

*Figure 3: Screens added after 25 November. From left to right: the notice after three evenings without a group, deleting the account, and three screens in Chinese (choosing a room, waiting, chat).*

*(picture: see the PDF)*

*Figure 4: The admin page after the browser run: numbers from the database, students waiting per room, the button that starts the matching, and the log of the team's decisions.*

## 2.2 Front end, back end and database together: actual results (前後端整合與資料庫操作的實際結果)

Table 3 shows four calls of flows B and C as the server answered them on 27 November, and the rows they left in PostgreSQL. Three test students in one group sent them through the same API that the website uses.

| Call | Answer of the server | Rows in the database afterwards |
|----|----|----|
| POST /groups/4/messages with a text that contains an English swear word | 201; the text comes back as "Hi all! This ＊＊＊＊ weather will not stop us. …", filtered: true | messages: id 1, group 4, sender 2, the masked text, filtered true, hidden false |
| POST /groups/4/meetups: "Night market on Friday" with two options | 201; phase voting, the two options with ids 1 and 2 | meetups: 1 row; meetup_options: 2 rows |
| POST /reports about message 1, reason harassment | 201; report id 1 | reports: reporter 4, reported student 2, message 1, status open |
| POST /blocks against the sender, then GET /groups/4/messages | 204; then 200 with 0 messages | blocks: blocker 4, blocked 2 |

*Table 3: Calls against the running server on 27 November 2026, the server's answers and the rows in PostgreSQL 16.*

## 2.3 How the matching forms the groups (配對如何分組)

The feedback on Milestone 1 asked for clear matching rules. The matching runs once per room every evening. Four rules always hold: a group has 3 to 6 members; local and international students are both present and neither side is above two thirds; two friends who entered each other's student ID share a group or wait together; a blocked pair never shares a group. Among the seatings that keep these rules, the matching looks for the one whose members fit best. The fit of two students *a* and *b* is a number from 0 to 12:

`fit(a, b) = 3 talk(a, b) + 2 helps(a, b) + 2 helps(b, a) + level(a, b) + goal(a, b) + 3 |Ia ∩ Ib| / |Ia ∪ Ib|`

*talk* is 1 if the two share a language both can hold a conversation in (a native language, or one learned to intermediate level or above), otherwise 0. *helps*(*a*, *b*) is 1 if *a* is a native speaker of a language that *b* is learning. *level* is 1 if both learn the same language at most one level apart, and *goal* is 1 if both came for the same thing (language exchange or meeting friends). *I* is the set of interests a student ticked, so the last term is the share of the two students' interests that both have. The search seats pairs of friends first, then gives each student the seat with the highest fit, and at the end lets two students swap seats as long as the sum of all fits rises. Whoever cannot be seated without breaking a rule waits for the next evening.

On made-up rooms of 300 students, 88% of the pairs inside a group share a language to talk in, against 69% with random seats, and a room of 3,000 students takes about 3 seconds (npm run simulate). This shows that the search works on its own score. It does not show that students like these groups: the weights are our judgement. The pilot's answers to "would you come again?" are the measure that counts.

# 3. Difficulties and How We Handled Them (開發過程中的困難與問題處理)

Three problems mattered most: one came with the move to a public server, one with the Chinese word list and one with the matching. Table 4 answers the five questions of the brief for each of them.

| Problem | Cause | What we tried | How it ended | Still open |
|----|----|----|----|----|
| P1. Login emails cannot leave the public server | The free plan of our host blocks outgoing email (SMTP). On our laptops the same code sends the codes through the project's Gmail account, so the limit only showed when we prepared the deployment. | The direct way first: Gmail over SMTP with an app password, checked with a small command that sends a code to one's own NTU address. It works on a laptop, but the host does not allow it. | The server posts each email over HTTPS to a small Google Apps Script that runs under the project's Gmail account and sends it. The call carries a shared secret, and the script only sends to @ntu.edu.tw addresses. | A free Gmail account sends about 100 emails a day, login codes and group emails together. Enough for the pilot; more users need a mail service of NTU or a paid one. |
| P2. The word filter hit harmless Chinese words | Chinese has no spaces between words. A list entry such as 幹 also matches inside 幹嘛 ("what are you doing"), and 媽的 inside 我媽的 ("my mum's"). | Short entries caught too much. Refusing the whole message, as designed in Milestone 2, would have punished harmless sentences. | Entries are kept specific, and English words are matched as whole words, also with repeated letters and look-alike characters. Tests hold harmless look-alikes (幹嘛, 我媽的, "assume", "cockpit"). The filter replaces the word with ＊ and delivers the rest. | The list is a first version. Chiang and Li review it as native speakers and plan to move it from plain swear words to phrases used to harass someone. The pilot will show what is missing. |
| P3. The matching split friends, against its own rule | Pairs of friends were seated first. When no group had two free seats left, the two were seated one by one and could land in different groups. None of our hand-written test rooms had this shape. | A test that builds 3,000 made-up rooms of 0 to 90 students and checks every rule in each of them. It found the gap at once: 83 of 8,564 pairs of friends were split (1.0%). | A pair that cannot sit together now waits together, and the room is planned again without the two. The test over 3,000 rooms is part of the automated tests and counts 0 split pairs. | The price is one more evening of waiting for such a pair. |

*Table 4: Three problems of this milestone with cause, attempts, outcome and what is still open.*

# 4. Design Changes Since Milestone 2 (系統設計變更與調整)

The architecture of Milestone 2 holds: one Node.js server offers the API and the website, React runs in the phone browser, and PostgreSQL is reached through Prisma. Six parts of the design changed. Table 5 compares them and names where each change shows in the code; Figures 5 and 6 are the updated database design and the updated architecture of the public version.

| Part | Milestone 2 design | Now | Why, and where it shows |
|----|----|----|----|
| Sending a chat message | Sent and received over the live connection | Sent with POST /groups/:id/messages; the live connection only delivers | One path for input rules, word filter and errors, and the chat still works after a reload if the connection drops. API: two endpoints (routes/messages.ts) |
| Word filter | A message with a listed word is refused | The word is replaced with ＊ and the rest is delivered | Refusing whole messages punished harmless sentences (problem P2). Database: column filtered in messages (shared/src/wordFilter.ts) |
| Reports | A message with two reports is hidden automatically; the administrator can remove a student from a group or suspend the account | Every report goes to the team's admin page. The team hides the message or suspends the account, and each decision is logged | The automatic rule and removing a student from one group are not built yet; for now the team decides each report by hand (section 6). Database: table admin_actions; API: 13 endpoints (routes/admin.ts) |
| Database | 11 tables | 17 tables: six new ones for blocks, the team's decisions and the meetup plan (Figure 5) | Milestone 2 had left these tables to this milestone. Five new migrations |
| Matching | Rules on group size, mix and friends; then "it prefers matching languages and shared interests". A friend is named by student ID | The same rules, and a blocked pair never shares a group. The preference is now a fit score from the whole profile (section 2.3). Friends count only when each entered the other's ID | Safety, and the request for clear matching rules. Nobody is put into a group by somebody else's choice. Code only (matching/rules.ts), no change to the database |
| Hosting, login emails and the 20:00 timer | The server in a Docker container; emails over SMTP; a timer inside the server | Render and Neon in Singapore; emails through an Apps Script relay; an outside timer starts the matching at 20:00 (Figure 6) | Every service had to be free. The free host blocks SMTP (problem P1) and puts the server to sleep, so a timer inside it would miss 20:00. Architecture: render.yaml; API: /health, /cron/matching |

*Table 5: The design of Milestone 2 against the build, with the reason for each change and where it shows in the code, the database or the API.*

*(picture: see the PDF)*

*Figure 5: Updated database design: 17 tables, the six new ones in colour. Votes and responses also point to users; these two lines are left out to keep the figure readable.*

*(picture: see the PDF)*

*Figure 6: Updated architecture of the public version. The hosting, the mail relay, the outside timer and the way the matching chooses are new; the rest of the server is as designed in Milestone 2.*

The system still follows the requirements of Milestone 2: its six core features run as specified there. For the student three things differ: an offensive word no longer stops a message, a friend has to agree, and a reported message is hidden by the team, because the automatic rule is not built yet.

# 5. System Testing and Test Results (系統測試與測試結果)

We test on three levels. 127 automated tests (Milestone 2: 32) cover the API, against a real PostgreSQL database, and the matching. A scripted browser run plays 42 steps (Milestone 2: 23) on a phone-sized screen in headless Chrome, in English and in Chinese, and fails on any error in the browser console. A sign-in with a real mailbox checks the public site. On 29 November 2026 all 127 tests and all 42 steps passed. Table 6 lists six test cases with their actual results.

| ID | Purpose | Steps or input | Expected result | Actual result | Status |
|----|----|----|----|----|----|
| T1 | Word filter on a chat message | A member sends a message that contains an English swear word | The message is saved and delivered with the word masked, and is marked as filtered | 201; the word arrives as ＊＊＊＊, filtered: true; the database holds only the masked text | Pass |
| T2 | Report, admin decision, suspension | Browser run: report a message; on the admin page hide it and suspend the sender; the suspended student opens the site | The report is listed with the message; the message disappears for everyone; the student is signed out and cannot sign in | As expected (browser steps 27 to 30); each decision appears in the log (Figure 4) | Pass |
| T3 | The matching forms valid groups | Nine students (4 local, 5 international) wait for the night market, two friends for the café; the matching runs | Mixed groups of 3 to 6; the café requests wait; every member of a new group gets the email | A group of five and a group of four; both café requests are still waiting; nine emails (browser steps 18, 19 and 31) | Pass |
| T4 | The rules of the matching hold in any room | 3,000 made-up rooms of 0 to 90 students, with friends and blocks; the matching runs on each | No group breaks one of the four rules; nobody is lost or seated twice | No rule broken in any room. The version before failed this test with 83 split pairs (problem P3) | Pass |
| T5 | Friends count only when both agree | Browser run: a student joins the café and enters a friend's ID; then the friend joins and enters the student's ID | First "Waiting for b00000001 to enter your student ID", then "Together with b00000001" | As expected (browser steps 13 and 14) | Pass |
| T6 | A real code reaches a real NTU mailbox | A team member requests a code for the own student ID: on a laptop (25 Nov), on the public site (28 Nov) | The email arrives in the NTU mailbox and the code signs in | 25 Nov: arrived in the inbox, not in junk. 28 Nov: the code arrived and signed a second team member in on the public site | Pass |

*Table 6: Six test cases with expected and actual results. T1 was run through the API on 27 November (Table 3); T2, T3 and T5 are steps of the browser run of 29 November; T4 is one of the automated tests; T6 was run with real mailboxes.*

No test failed on 29 November. On 1 December three of the four team members ran the flow together on the public site: joining a room with a friend, a group formed from the admin page, the email about the new group in the inbox, the live chat, a meetup plan with a vote, and a report with hiding the message all worked. The run showed two weak points, and both were changed the same evening. One phone showed the day and time field of the meetup plan as raw text, so the form now has BUJU's own lists for day and time. A friend named by student ID saw nothing, so the friend now gets an invitation in the app and joins with one tap or says no; this adds three endpoints and one column, and T5 and Figure 1 show the flow before that change. With these changes 139 automated tests and 46 browser steps pass. What these tests cannot show is whether real students get through the flow without help, and whether the groups that the matching forms actually meet. That is the purpose of the pilot.

# 6. Remaining Work and Plan (剩餘工作與後續開發規劃)

- **Not built.** Photos and voice messages after a group vote stay out of this semester. Two points of the Milestone 2 design for reports are not built yet: hiding a message automatically after two reports, and removing a student from a single group. Until then the team hides messages and suspends accounts by hand (Table 7).

- **Open points.** The free server and the free mail account (about 100 emails a day) are enough for the pilot. Chiang read and corrected the Chinese texts of the screens on 29 November, so a phone set to Chinese now opens the site in Chinese; the texts added on 1 December and the word list are still to be reviewed (P2). The weights of the fit score are a judgement (section 2.3). In the team's run of 1 December the matching was started from the admin page; the run at 20:00 by itself has not been watched on the public site yet.

- **Must be done before the rehearsal on 9 December.** A matching at 20:00 watched on the public site, the review of the word list, and the start of the pilot, the acceptance test that the feedback asks for: two or three mixed groups of students outside the team sign in with their NTU mailboxes and are matched. By the final presentation the groups have met, and we count sign-ups, groups formed, plans fixed, "I'm in" answers and the answers to "did we meet?" and "would you come again?", together with every report and block.

Table 7 is the new schedule. It starts from today's state: the building planned up to 9 December is done, so the time until the rehearsal (Milestone 4) and the final presentation belongs to the pilot and to what it changes.

| Work | When | Who |
|----|----|----|
| A matching at 20:00 watched on the public site (three members ran the rest of the flow on 1 Dec); review of the word list; agree on the admin list and on when an account is suspended | by 3 Dec | Everyone; Chiang and Li (word list) |
| Recruit 9 to 18 students for two or three groups (own networks, student clubs, the ICL buddy course) | 3 to 6 Dec | Li, Chiang, with everyone |
| Pilot, first part: the recruited students sign in and are matched, and the groups plan their meetup in the app | 6 to 9 Dec | Everyone; Li coordinates |
| Rehearsal (Milestone 4): problem, solution and progress, with the first numbers of the pilot | 9 Dec | Everyone |
| Pilot, second part: the groups meet and answer the two questions; the team checks reports and the admin page every day; npm run pilot reads the numbers from the database | 9 to 16 Dec | Everyone; Li coordinates |
| Changes that follow from the pilot, among them the weights of the fit score; the two open points of the report handling; return to the four interviewees | 14 to 21 Dec | Everyone |
| Final presentation with a demo of the website; final report, slides and README | 23 Dec | Li, with everyone |

*Table 7: New schedule from 2 December, by work, date and member.*
