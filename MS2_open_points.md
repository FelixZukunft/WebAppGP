# MS2: what is still open before we submit

State: Monday 16 Nov 2026. Deadline: Wednesday 18 Nov, 14:20, on NTU COOL. One zip per team with the PDF and its editable files, report of about 6 to 8 pages.

## Where each section stands

| Section | Weight | Who (as agreed in the chat) | State |
|---|---|---|---|
| 1. Requirements and functional spec | 15% | Chiang, Joanna | Draft (`ms2_Q1&Q2.pdf`); points below still open |
| 2. User interface and flow | 15% | Chiang, Joanna | Draft with five wireframes and a user flow; points below still open |
| 3. Architecture, front end and back end | 20% | Felix, Dustin | Written (`MS2_Q3&Q4_EN_v2.docx`); waits for Felix's OK |
| 4. Database and API | 15% | Felix, Dustin | Written (same file) |
| 5. Implementation progress and evidence | 25% | Felix, Dustin | Nothing yet: there is no code in the repo |
| 6. Tests, risks and next steps | 10% | Chiang, Joanna | Nothing yet |

Sections 3 and 4 are 35 of the 95 points. Section 5 is the largest single part, and the brief calls it the key of this milestone: design drawings alone are not enough.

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
- [ ] Shorten to about three pages when the report is put together. The two sections are four pages now, and the whole report should be about six to eight.
- [ ] Figure and table numbers shift once sections 1 and 2 stand in front.

## Section 5

- [ ] Code. Dustin is building a first slice on branch `feature/first-slice`: the database with all eleven tables, sign-in by code, profile, rooms and join requests, the screens at phone width, and tests. Felix: if you have already started coding, say so, so nothing is built twice.
- [ ] Screenshots of the running website.
- [ ] A list of finished functions and a list of unfinished ones.
- [ ] The repo link. This repo is private, so the professor cannot open it. Before submitting, make it public or invite him (Felix is the admin).

## Section 6

- [ ] At least five test cases that cover the main functions and the important exceptions. Cases that were really run are marked as such.
- [ ] Known issues and test results so far.
- [ ] Unfinished items with a planned date for each.
- [ ] Work plan for Milestones 3 and 4. Does anyone have the two dates?
- [ ] The next tasks of each member.

## The report as a whole

- [ ] One document in the order of the brief, about 6 to 8 pages.
- [ ] Written in English first; the final version is then translated into Chinese, and Chiang or Joanna check the Chinese.
- [ ] Every figure and every table has a number and a caption (asked for in the final project brief).
- [ ] No heading alone at the bottom of a page, no table split over two pages.
- [ ] Zip named `第J組_MS2` with the PDF and the editable files. The brief still says `MS1` in the file name, which looks like a leftover from the first milestone.
- [ ] Who uploads to NTU COOL?
