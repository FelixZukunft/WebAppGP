# MS2 report draft: what I changed in your parts, and what you need to decide

Draft: `MS2_Report_EN_draft.docx`, 8 pages, all six sections in the order of the brief. It is built from Chiang's sections 1 and 2 (`ms2_Q1&Q2.pdf`), Felix's sections 3 and 4 (the v2 version), and two new sections 5 and 6 written from the code. Since 18 Nov both Word files give 8 pages in Microsoft Word itself (see "Page count in Word" below). The figures are in `figures/` (the two diagrams as editable `.svg`). The exported PDFs are no longer in the repository (Felix removed them on 17 Nov); Dustin has current ones. Dustin, 17 Nov 2026, evening.

## Hand-in on 18 Nov (Chiang and Joanna)

Chiang has read the English version: fine as it is. Chiang and Joanna check the Chinese version against the English one and upload to NTU COOL before noon on 18 November (Chiang's message, 17 Nov). Dustin sends a finished zip, `第J組_MS2.zip`: the Chinese PDF, its Word file and the two diagrams as `.svg`, laid out like the Milestone 1 zip. If nothing in the Chinese changes, it can be uploaded as it is. If something changes:

- **Start from the Word file in the zip, or from pull request #3** (branch `dustin/bujiu-name`, the same file). Until it is merged, `main` still holds the older reports, with the first spelling, without the vote in Table 3, and with the page problem described below.
- **The zip** holds one PDF of the report and its editable files (the `.docx`, and `figures/` if you like). The brief gives the file name as `第X組_MS1`, in the Chinese original too. That looks like a leftover from Milestone 1, so `第J組_MS2`.
- **Pages.** The brief says about 6 to 8 pages. Both versions are 8 pages in Word. The last page of the Chinese version has room for about four more lines, the English one for one. After exporting the PDF from Word, check the page count and that no table is split.
- **Wireframes.** Figure 1 is `figures/wireframes.png`, your drawing with the second filter screen moved to the end of the row. If you change the spelling, change it in that picture and swap it in Word with right-click, "Change Picture", so it keeps its size. The same picture is in both language versions. Or send Dustin a new drawing and he rebuilds both.
- **Afterwards** please put the files you uploaded into the repository, or send them to Dustin, so the sentence pairs behind the two versions can be brought in line with them.

## Page count in Word (fixed 18 Nov)

Until 18 Nov the 8 pages were counted in LibreOffice. Opened in Microsoft Word, the same files had 9 pages (English) and 12 (Chinese). The cause: the files name Microsoft JhengHei as the font for Chinese characters. Word has that font and its lines are much taller; LibreOffice does not have it and used another one. Two changes, both in the script that builds the two files:

- Every text paragraph has a fixed line height, so the pages no longer depend on the font a program picks. If you add text in Word, new paragraphs copy it from their neighbours.
- The Chinese text is declared as Traditional Chinese. Before, Word broke lines in front of "，" and "。" (21 lines in the Chinese version started with one); now none does.

No wording changed. The PDFs are now exported through Word, and all 16 pages were looked at in that export.

## Update, 17 Nov evening: after Chiang's and Joanna's reply and Felix's edit

Thank you for `deeper_plan_EN.pdf`. Three things from it are now in the report; the rest is the plan for Milestone 3 and is listed at the end of this file.

| What | Where | Details |
|---|---|---|
| The name is **BUJIU** | Whole report in both languages, the website, the login email, README | Chiang's answer; 不揪 is "bù jiū". Names inside the code (`buju_session`, `@buju/shared`, the database) stay as they are. In sections 3 and 4 this changes one word in three places: the first sentence of 3.1, the caption of Figure 3, and the paragraph on matching in 3.5. The hand-drawn wireframes in Figure 1 still say "BuJu"; Chiang offered to change that (see the hand-in list above) |
| "Vote for more function" | Table 3, the row on voice messages and calls | New text: "Text chat inside the group. Photos in the chat and voice messages stay off until every member of the group agrees to them in a vote (designed; this semester we build the text chat). No calls." It is not a box in Figure 2, because it is not built this semester. Say so if you want it in the figure |
| Section 5.4 | Felix's sentence from `main` (branch main, private, the GitHub username) | Taken over word for word in both languages, so the next build does not overwrite it |

"Search for a group" is now understood as a search among one's own groups. It is not in this report; it is on the list for Milestone 3.

Both versions are still 8 pages. The screenshots in Figure 6 are retaken and show the new name. All 32 tests and 23 browser steps pass with it.

New Chinese sentences, please check them:

- Table 3: 小組內的文字聊天。聊天室的照片與語音訊息預設關閉，要全體組員投票同意才會開啟（已完成設計；這學期先做文字聊天）。不提供通話。
- Table 3: 安全（F3）：敏感字眼審查只適用於文字，其他功能要每位組員都同意才會開啟。實作：這學期能做好的管道只有一種。

## The Chinese version (for Chiang and Joanna)

`MS2_Report_ZH_draft.docx` is the same report in Traditional Chinese, also 8 pages. I translated it; please read it as native speakers and change whatever sounds wrong. It is built from one table of sentence pairs, so if you send me corrections (or mark them in the docx), I put them in and both versions stay in step.

- Where the English kept your sentences, the Chinese uses your own wording: Chiang's from `ms2_Q1&Q2.pdf`, and the findings F1 to F4 as they stand in the submitted Milestone 1.
- Terms I chose and am not sure about: 小組 (for a matched group, as in Milestone 1), 房間方塊 (room tile), 敏感字眼審查 (word filter, the Milestone 1 term), 聚會規劃 (meetup plan), 「我會到」 ("I'm in"), 試辦 (pilot), 中介資料表 (junction table), 來自的國家 (home country), 停用帳號 (suspend an account).
- The button texts in section 2.2 and the screenshots stay in English, because the website is in English so far. The labels inside Felix's three diagrams also stay in English.
- Table captions are not in italics in the Chinese version.

## New since the first draft: the feedback on Milestone 1

The professor's feedback (`MS1_feedback.md`) praises the problem definition and the requirements work, and then asks for four things. The draft now answers each of them. Nothing of this is built yet; it is specified in section 1 and planned in section 6.3.

| The feedback asks for | Where the draft answers it |
|---|---|
| Matching rules, and what happens when the minimum group size is not met | Table 2 (matching row), flow 2, risks in 6.2: nobody is put into a group that breaks the rules; the request is tried again every evening; after three evenings a notice with a busier room; only two or three rooms at the start |
| Activity scheduling and attendance confirmation | New feature "Meetup plan" in Table 2: the group votes on time and place in a poll, each member confirms with "I'm in", and after the date answers "did we meet" and "would I come again". Table 3 says why. Figure 2 shows the steps |
| Safety beyond the word filter: reporting, blocking, administrator, data protection | Feature "Report and block" in Table 2, a row in Table 3, a safety point in 6.2 |
| Small in-person gatherings to measure participation, quality and willingness to come again | Pilot with two or three real groups in Table 12 (3 to 14 Dec), results shown in Milestone 4 |

Dustin's decision behind the second row: BUJIU still sets no place and no time, but it now carries the planning. Table 3 also names interview 1 as a reason for the attendance step (the interviewee's point that people sign up and then do not come), and the meetup plan lets a group start a new poll to meet again, because he named meeting the same people several times as the first condition for friendship.

## Sections 1 and 2 (Chiang)

| Part | Kept | Changed or added | Why |
|---|---|---|---|
| 1.1 Problem | Your two sentences on exchange students | The local students' side, one sentence that says what BUJIU does, and Table 1 with findings F1 to F4 from Milestone 1 | The brief asks for "interview findings", and sections 3 and 4 refer to F2 and F3 |
| 1.2 Features | Your table and its three features | "Processing" filled in; columns "User" and "Priority"; rows "Sign-in", "Meetup plan", "Report and block" | You asked us to fill in processing; the brief suggests user and priority; the last two rows come from the feedback |
| 1.3 Flows | Both flows | Flow 1 names the student ID and the code. Flow 2: "the next day" is now "at 20:00 the same evening, otherwise tried again the next evening", and it ends with chat, vote and confirmation | That is how the matching is designed and built |
| 1.4 Changes | Your first two sentences and the sentence on filters | The rest is Table 3 with six changes, among them: no place and time set by the platform but a poll; text chat only; no contact details shown; matching once a day; report, block, administrator | Milestone 1 promised meetups, voice messages, calls and "contact only if both sides want it"; the report has to say what became of them |
| 2.1 Wireframes | Your drawing, nothing redrawn | The second filter screen sits at the right end of the row; your handwritten notes are in the caption | Keeps the figure flat |
| 2.2 User flow | Your steps | Redrawn in the colours of the website. Added sign-in and waiting; "Fail" leads back to waiting; chat, "plan the meetup" and "after the date" are dashed (planned). "Vote for more function" is not a box in the figure; it is in Table 3 (see the update at the top) | It is designed but not built this semester |
| 2.3 Screens and requirements | Your three rows | A "Screen" column and two rows (matching in progress, group page) | Covers all five screens |

## Sections 3 and 4 (Felix), on top of v2

- Figures 1 to 3 are now Figures 3 to 5, Tables 1 to 5 are now Tables 5 to 9.
- Table 6 (packages): `react-i18next` and `Socket.IO` carry a `*` (not in the code yet). The row "Running & testing" says supertest and a scripted run in headless Chrome where it said Playwright, because that is what the code uses.
- Table 8 (endpoints): the endpoints that are not built yet carry a `*`.
- 3.5: the sentence on place and time now ends with "helped by a poll and an attendance confirmation (planned, section 6.3)". Table 5: the matching cell of the front-end column is one line shorter. Both were my sentences from v2.
- Your three figures are smaller: 15.9 to 14.6 cm, 12.4 to 10.8 cm, 15.9 to 14.6 cm wide. With the original sizes the report has 9 pages.
- Layout of the whole report: top and bottom margins are 1.5 cm (were 2.0), and the first row of every table is in the peach of the website (was green).
- Apart from the name (see the update at the top), no other sentence of yours is changed, and none is cut. The poll, blocking and the administrator are **not** in your sections 3 and 4: they need a few more tables and endpoints, which belong to Milestone 3.

## Sections 5 and 6 (new)

Written from the code that is now on `main`. Every number in them (32 tests, 23 browser steps, nine students in the run) comes from a run on 16 November.

## Decisions: answered and still open

Answered:

- **Roles in Table 12.** Chiang is fine with PM and QA/QC writing some code. Yes, "word list" means the list of words for the filter.
- **Group page.** "Search for a group" means searching among one's own groups, so the system forming the groups stands.
- **The name.** BUJIU.
- **Repo.** Section 5.4 asks the instructor for a GitHub username (Felix).
- **Gender in the profile.** Chiang, 17 Nov: it slipped into the example in the plan; the report stays as it is, with no gender field.

Still open:

1. **Table 12, next tasks and dates.** Joanna, is the poll screen fine for you? The dates are proposals.
2. **Milestones 3 and 4.** Dates as Dustin has them: Milestone 3 on 2 December, Milestone 4 on 16 or 23 December. The plan aims at 16 December, so it holds for both.
3. **The room tiles.** "Night market", "Beach", "Campus", "Café" are read as "what are you up for", not as a booked place. Fine? This connects to the idea of daily questions below.
4. **Three things from Milestone 1 that the draft does not take up.** Tell me if one of them should go back in:
   - "someone leading" each group (it was part of priority 1 in Milestone 1). With the poll, any member can propose a time.
   - the profile page was Chiang's in the Milestone 1 role table; it is already built in the first slice.
   - "the first sessions are free" and the sentence on later fees. Milestone 2 does not ask about money; willingness to pay is in the interviews of Table 12.

## From `deeper_plan_EN.pdf`, for Milestone 3 (not in this report)

These are not decided. We should talk about them before anyone builds:

- Daily questions from a changing pool, with several answers allowed. Today a student picks one or more room tiles.
- A code to join with a friend. Today the student types the friend's student ID.
- No group with exactly one student who joined alone (2 + 1 + 1 is fine, 2 + 1 is not). Today the rule is only that friends stay together.
- Seeing other members' profiles only after a group vote. Today the group page shows the public fields at once, and each student has a switch for every private detail.
- Leaving a group with a reason, and choosing a member from a list to block or report. Both fit the items already in Table 12.
- The Google Form to test the questions with friends fits the pilot in Table 12.
