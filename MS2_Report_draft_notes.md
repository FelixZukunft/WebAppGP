# MS2 report draft: what I changed in your parts, and what you need to decide

Draft: `MS2_Report_EN_draft.docx` / `.pdf`, 8 pages, all six sections in the order of the brief. The PDF was made with LibreOffice; if you export from Word, check that it is still 8 pages and that no table is split. The figures are in `figures/` (the two diagrams as editable `.svg`). It is built from Chiang's sections 1 and 2 (`ms2_Q1&Q2.pdf`), Felix's sections 3 and 4 (the v2 version), and two new sections 5 and 6 written from the code. Dustin, 16 Nov 2026.

## Sections 1 and 2 (Chiang)

| Part | Kept | Changed or added | Why |
|---|---|---|---|
| 1.1 Problem | Your two sentences on exchange students | Added the local students' side, one sentence that says what BUJU does, and Table 1 with findings F1 to F4 from Milestone 1 | The brief asks for "interview findings", and sections 3 and 4 refer to F2 and F3 |
| 1.2 Features | Your table and its three features | Filled in "Processing"; added the columns "User" and "Priority"; added the rows "Sign-in" and "Report" | You asked us to fill in processing; the brief suggests user and priority; sections 3 and 4 work with these five areas |
| 1.3 Flows | Both flows | Flow 1 names the student ID and the code. Flow 2: "the next day" is now "at 20:00 the same evening, otherwise the request stays open for the next evening" | That is how the matching is designed and built |
| 1.4 Changes | Your first two sentences and the sentence on filters | The rest is now Table 3. Three changes are new in the list: no place and time set by the platform, text chat only, matching once a day | Milestone 1 promised meetups, voice messages and calls; the report has to say that this changed |
| 2.1 Wireframes | Your drawing, nothing redrawn | The second filter screen sits at the right end of the row; your handwritten notes are in the caption | Keeps the figure flat, so the report stays at 8 pages |
| 2.2 User flow | Your steps | Redrawn. Added sign-in and the waiting step; "Fail" leads back to waiting; chat, report and leave are marked as planned. **"Vote for more function" is left out** | I could not tell what it means. Tell me and I put it back |
| 2.3 Screens and requirements | Your three rows | Added a "Screen" column and two rows (matching in progress, group page) | Covers all five screens |

## Sections 3 and 4 (Felix), on top of v2

- Figures 1 to 3 are now Figures 3 to 5, Tables 1 to 5 are now Tables 5 to 9.
- Table 6 (packages): `react-i18next` and `Socket.IO` carry a `*` (not in the code yet). The row "Running & testing" says supertest and a scripted run in headless Chrome where it said Playwright, because that is what the code uses.
- Table 8 (endpoints): the endpoints that are not built yet carry a `*`.
- Your three figures are slightly smaller (15.9 to 14.6 cm, 12.4 to 11.2 cm wide). With the original sizes the report has 9 pages.
- No sentence of yours is cut.

## Sections 5 and 6 (new)

Written from the code on branch `feature/first-slice`. Every number in them (32 tests, 23 browser steps, nine students in the run) comes from a run on 16 November.

## Decisions I need from you

1. **Table 12, next tasks and weeks.** I filled in who does what and when, following the roles of Milestone 1 and the milestone dates (see point 2). These are proposals. Change what does not fit. One thing to keep in mind: the final project brief says in a footnote that PM and QA/QC are also expected to write some code. That is why Chiang has the test code and the word list, and Joanna the Chinese text file.
2. **Milestones 3 and 4.** Dates as Dustin has them: Milestone 3 on 2 December, Milestone 4 on 16 or 23 December. The plan in Table 12 aims at 16 December, so it holds for both. Correct me if you have other dates.
3. **Group page.** Chiang's note says users can search for a group and select their own. In the design the system forms the groups. The draft follows the design. Fine?
4. **The room tiles.** "Night market", "Beach", "Campus", "Café" are read as "what are you up for", not as a booked place, because BUJU sets no place and no time. Fine?
5. **The name.** 不揪 is "bù jiū" in pinyin, so the Latin spelling would be BUJIU. Is "BUJU" intended?
6. **Repo.** It is private. Before we submit, someone has to make it public or invite the professor.
7. **Report as a fifth feature with priority "Should".** Agree?
