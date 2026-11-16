# MS2: what is still open before we submit

State: Monday 16 Nov 2026, evening (updated after the first code was pushed). Deadline: Wednesday 18 Nov, 14:20, on NTU COOL. One zip per team with the PDF and its editable files, report of about 6 to 8 pages.

## Where each section stands

| Section | Weight | Who (as agreed in the chat) | State |
|---|---|---|---|
| 1. Requirements and functional spec | 15% | Chiang, Joanna | Draft (`ms2_Q1&Q2.pdf`); points below still open |
| 2. User interface and flow | 15% | Chiang, Joanna | Draft with five wireframes and a user flow; points below still open |
| 3. Architecture, front end and back end | 20% | Felix, Dustin | Written (`MS2_Q3&Q4_EN_v2.docx`); waits for Felix's OK |
| 4. Database and API | 15% | Felix, Dustin | Written (same file) |
| 5. Implementation progress and evidence | 25% | Felix, Dustin | A first slice runs on branch `feature/first-slice`; the section is drafted from it |
| 6. Tests, risks and next steps | 10% | Chiang, Joanna | Drafted by Dustin from the code (10 test cases, 8 of them run); waits for Chiang and Joanna |

Sections 3 and 4 are 35 of the 95 points. Section 5 is the largest single part, and the brief calls it the key of this milestone: design drawings alone are not enough.

**Update 17 Nov:** the feedback on Milestone 1 is in `MS1_feedback.md`, and the draft now answers its four points (meetup poll and attendance, group size not met, safety beyond the word filter, a pilot with real groups); see the first table in `MS2_Report_draft_notes.md`.

**A draft of the whole report is on this branch, in English and in Chinese (8 pages each):** `MS2_Report_EN_draft.docx` / `.pdf` and `MS2_Report_ZH_draft.docx` / `.pdf`. Chiang, Joanna: the Chinese is Dustin's translation and needs your read. `MS2_Report_draft_notes.md` lists what was changed in each of your parts and seven decisions that are still yours. Please read your own sections and answer those seven points; after that the final version is translated into Chinese and zipped.

## Section 1

The brief asks for: updated problem definition and interview findings, final list of core features, input, processing and expected output per feature, at least two main user flows, and whether requirements changed.

- [ ] The "Processing" column of the feature table is still open ("not sure, need you to check"). Dustin and Felix fill it from sections 3 and 4.
- [ ] One feature list for the whole report. The draft has three features (matching, profile, chat), Milestone 1 had five, and sections 3 and 4 work with five areas: sign-in, profile, matching, group chat, safety.
- [ ] Name the interview findings F1 to F4 from Milestone 1. Sections 3 and 4 refer to F2 and F3.
- [ ] A priority column. The brief suggests a table with feature, user, expected result and priority.
- [ ] List what changed since Milestone 1:
  - sign-in with the student ID, code sent to the NTU address
  - text chat inside the group only; private messages, voice messages and calls are not part of this version
  - matching once a day at 20:00 instead of at once
  - BUJU sets no place and no time; the group decides both in its chat
  - a report button next to the word filter

## Section 2

- [ ] Second filter screen, "Where do you want to meet?": in sections 3 and 4 these tiles are rooms that say what kind of outing a student is up for (night market, beach, campus, café). They are not a booked place. Chiang, Felix: is that reading fine for you?
- [ ] "Vote for more function" in the user flow has no counterpart in the API. What is meant, and do we keep it?
- [ ] The group page says users can search for groups. In the design the system puts students into groups. One of the two has to change.
- [ ] The profile wireframe shows a photo. The database has no photo field (finding F3: no photos), so sections 3 and 4 call it a generated avatar.
- [ ] One short table that says which screen covers which requirement (the draft has a start).

## Sections 3 and 4

- [ ] Felix: OK on v2? The list of changes with reasons is in `MS2_Q3&Q4_v2_changes.md`.
- [x] Length: in the full draft the two sections keep every sentence; the three figures are slightly smaller, and the whole report has 8 pages.
- [ ] Figure and table numbers shift once sections 1 and 2 stand in front.

## Section 5

- [x] Code. Branch `feature/first-slice`: the database with all eleven tables, sign-in by code, profile, the two filter screens, joining a room, the matching (every evening at 20:00, or `npm run match`), and the group page. `README.md` on that branch says how to run it. Felix: please look at the branch before you write code of your own, so nothing is built twice.
- [x] Tests: 32 automated tests (`npm test`) and a browser run of 23 steps (`npm run check:browser`) pass.
- [x] Screenshots of the running website: `docs/screenshots/` on that branch.
- [x] Lists of finished and unfinished functions: in the report draft.
- [ ] Not built yet (Milestone 3): group chat, word filter, reports, emails, English/Chinese switch, deployment.
- [ ] The repo link. This repo is private, so the professor cannot open it. Before submitting, make it public or invite him (Felix is the admin).
- [ ] Merging `feature/first-slice` into `main`: Felix's call.

## Section 6

- [x] Test cases: ten in the draft, eight of them really run, two (word filter, reports) with the expected result only.
- [x] Known issues and test results so far: in the draft.
- [ ] Unfinished items with a planned week, and the next tasks of each member: the draft has a proposal. Chiang, Joanna, Felix: check your own rows.
- [ ] Work plan for Milestones 3 and 4: the draft plans with Milestone 3 on 2 December and Milestone 4 on 16 December (it may be 23 December). Say so if you have other dates.

## The report as a whole

- [ ] One document in the order of the brief, about 6 to 8 pages.
- [ ] Written in English first; the final version is then translated into Chinese, and Chiang or Joanna check the Chinese.
- [ ] Every figure and every table has a number and a caption (asked for in the final project brief).
- [ ] No heading alone at the bottom of a page, no table split over two pages.
- [ ] Zip named `第J組_MS2` with the PDF and the editable files. The brief still says `MS1` in the file name, which looks like a leftover from the first milestone.
- [ ] Who uploads to NTU COOL?
