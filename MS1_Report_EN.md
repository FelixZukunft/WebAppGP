# Milestone 1 — BUJU (不揪？)

*English translation of `MS1_Report_ZH.pdf`*

**A website that gives NTU international students and local students more chances to interact.**

**Group J**

| Member | Role |
|---|---|
| 李汪函 (Li Wang-Han) | PM |
| 姜宇紘 (Chiang Yu-Hung) | QA/QC |
| Dustin Wolfgang Nothwang | Front end and back end |
| Felix Zukunft | Front end and back end |

Submission date: 28 October 2026

---

## 1. Project Overview and Problem Definition

**Project name:** 不揪？(BUJU). "揪" (jiu) is everyday Taiwanese slang for getting people together to do something; "不揪？" ("not gonna invite me?") phrases it as a question — a casual invitation for everyone to join.

**One-sentence summary:** A website that lets NTU international and Taiwanese students get to know each other through small meetups, forming mixed groups of 3–6 people based on language or interests.

### 1.1 The problem

Outside of class, NTU international and local students rarely really get to know each other.
- **Interviewee 1** (German exchange student) spends most free time with roommates and other Germans. He believes friendship requires regular meetings, so it's hard to get close to Taiwanese students.
- **Interviewee 2** (Italian exchange student) feels stuck in a "foreigner bubble" and says loneliness is the hardest part of life in Taiwan.
- The Taiwanese side is the same: **Interviewee 3** only meets exchange students when assigned to the same group in general-education classes, and they only talk about coursework. **Interviewee 4** says Taiwanese students who keep steady contact with foreign friends are rare.

Language is also part of the problem: Interviewee 1 studies Chinese ~12 hours/week but only occasionally gets to speak it outside class; Interviewee 3 understands spoken and written Japanese but isn't fluent speaking it.

### 1.2 Who has this problem

- NTU international students, especially exchange students staying only 1–2 semesters.
- People who have no chance to actually use a foreign language and want international friends but lack opportunities.

### 1.3 Why existing solutions aren't good enough

| Existing solution | What it offers | Shortcomings |
|---|---|---|
| Language apps (Duolingo, HelloTalk, Tandem) | Self-study or online 1-on-1 chat [5, 6] | No one to meet in person; Duolingo is mostly used to keep a streak (I2) |
| Student clubs | Activities together with Taiwanese students | Not friendly to introverts |
| Language exchange nights (Meetup, Accupass) | Weekly at cafés/bars, ~NT$100–300 [1–4] | Costs money; people end up talking to friends they already know |
| Dinner with strangers (Timeleft) | Paid dinner, questionnaire matches 4–6 strangers [7, 8] | Participants may not want to interact with other nationalities (the goal isn't local–international exchange) |
| Buddy course (NTU ICL) | One partner per semester; in ICL an international and a Taiwanese student interact with school children together [9] | Interaction may be merely an obligation of the course: language partner never replied (I1); whether the other side replies is an "unknown" (I3) |

**Current cost:** mainly missed opportunities to interact and practice. I1 studies Chinese ~12 h/week but almost never uses it in conversation; I2 feels lonely and pays for a Duolingo subscription, which he'd cancel if he found a good language exchange; I3 learns mostly via TV shows and videos, so speaking stays weak.

### 1.4 Why this website is worth building

Students are already willing to spend time and money to meet people and practice languages: Taipei has weekly language exchange nights [1–4], and Timeleft sells stranger dinners in Taipei [7, 8]. What's missing is a channel focused on current NTU students where both sides have equal information.
Through online sign-up, group matching, and follow-up contact, our site can reliably connect NTU local and international students, combining online convenience with guaranteed offline interaction.

## 2. User Interviews and Needs

### 2.1 Interview method

Semi-structured interviews based on a 7-topic guide (Appendix A), in the interviewee's language. Each started broad (e.g., how do you meet people at NTU), then moved to language practice; our idea was only presented near the end. All interviewees agreed to note-taking and anonymous quoting; interviews 1 and 2 were also recorded. Notes are in Appendix B. Quotes from interviews 1 and 2 were translated by us.

### 2.2 Interviewees

| # | Date | Format | Interviewee (anonymous) | Relation to problem | Interviewer |
|---|---|---|---|---|---|
| 1 | 10/24 | Phone, 40 min, German | German exchange master's student, Chinese beginner | Learning Chinese, has looked for a language partner | Dustin |
| 2 | 10/24 | In person, English | Italian exchange student, Chinese beginner (Duolingo only) | Wants to meet locals; can't take Chinese classes | Felix |
| 3 | 10/24 | Phone, Chinese | NTU 4th-year Taiwanese student, learning English and Japanese | Local perspective; only meets exchange students in class | Chiang Yu-Hung |
| 4 | 10/25 | Phone, Chinese | NTU 3rd-year Taiwanese student, learning English, French, Japanese | Local perspective; interested in language exchange but little time | Li Wang-Han |

### 2.3 Interview questions

Main questions for international students (interviews 3 and 4 used an adapted Chinese version for Taiwanese students, Appendix A):
1. How is life in Taiwan? Anything harder than expected?
2. Who do you mostly spend time with here? Do you know any Taiwanese students?
3. Are you learning Chinese? How is it going?
4. Do you speak Chinese with anyone outside class?
5. Have you heard of language exchange events or meetups? What do you think?
6. Of what we discussed, what's hardest for you here? Have you spent money on it?
7. What should a website connecting international and Taiwanese students do for you? 1-on-1 or small group? What would you want to know about others before meeting?

### 2.4 Summary of answers

**I1 (German exchange student):** Studies Chinese ~12 h/week but rarely speaks it outside class. The language partner his home university matched him with never replied; Taipei language exchange events were full. He prefers spending 30–60 min with one person over free mingling, but would join if NTU's Office of International Affairs promoted it. He stressed the platform must **not become a dating app** and lose its purpose; people need at least 20–30 minutes together to really start talking.

**I2 (Italian exchange student):** Mostly with European exchange students; even in the cycling club there's no real chance to chat with Taiwanese members. Uses Duolingo only, mainly to keep the streak. Feels lonely in Taiwan, so is willing to **pay for shared activities**, but not for a tutor. Thinks **small groups feel safer and less like dating**.

**I3 (NTU 4th-year):** Only meets exchange students in gen-ed group work, discussing coursework only. Probably wouldn't join a language exchange or pay for one, but thinks enough Taiwanese NTU students would be interested. Suggests **small meetups of 4–6** to eat, study or just chat. Suggests profiles **should not show gender, photo or name** to prevent harassment. Some people may just want to chat or ask about good food/places in other countries.

**I4 (NTU 3rd-year):** Taiwanese students with steady foreign friends are rare. Practices languages via podcasts, anime and YouTube; thinks practicing with people helps but has never joined a language exchange — interested, but not always has time. Suggests focusing on **two-way exchange**, attracting both people who want to practice languages and those who want foreign friends, and adding **online interaction** for introverted or busy students.

### 2.5 Key findings

| # | Finding | Evidence (I = interviewee) | Implication for us |
|---|---|---|---|
| F1 | Without fixed, reliable slots, interaction and practice don't happen | I1: partner never replied, exchanges full. I2: wants "regular meetings, not just once". I3: whether ICL buddy replies is unknown. | We arrange fixed, regular meetups |
| F2 | Shared activities alone don't start conversations — people need to be grouped | I1: mixed groups split by nationality. I2: cycling club has no "conversation trigger". I3: in class only coursework is discussed | We form groups based on language, interests, etc. |
| F3 | People must feel safe; it must not be opposite-sex dating matching | I1: women may not want to meet a man alone. I2: must differ from dating apps. I3: profiles should hide gender, photo, name | System forms groups of 3–6; users choose which profile info to make public |
| F4 | Taiwanese students may join for language *or* for friendship | I3: may not care about language exchange; thinks more people want to chat/make friends (said after hearing our idea). I4: interested; two-way exchange attracts both types | Language groups and interest groups coexist |

### 2.6 How the findings changed our plan

Our original idea was a language-exchange platform just for NTU students, with profiles and **1-on-1 matching**.
After weighing all four interviewees, we decided to provide a channel where users with shared motivations are brought together via system-provided filter criteria, so users can freely choose whether the focus is **practicing a language or making friends**.
Safety is also key: users should freely choose whether to make personal info public, and disclose as little as possible.

## 3. Target Users and Usage Scenario

### 3.1 Primary users

International students who want to meet Taiwanese students, and Taiwanese students who want to practice a foreign language or befriend international students.

### 3.2 How users handle it today

Via clubs, group projects and chance conversations; Taiwanese students mainly meet exchange students in gen-ed group work or the ICL buddy course. For language: classes, apps like Duolingo and Pleco, TV shows and videos. Language partner programs and exchange nights didn't work for I1.

### 3.3 Scenario

Jonas (fictional) is a German exchange student who spends most of his time with other Germans. On the initial filter page he selects "make friends" as motivation and "food" as interest, so the system puts him into a 4-person group of different nationalities who all like food, and the conversation starts.

## 4. Solution and Core Features

**How it solves the problem:** Students no longer need to find people or a reason to meet themselves. We categorize rooms by language or interest; the site forms mixed small groups from people who confirmed attendance, and contact continues only if both sides want it.

The interviews determined what the site must do well, in priority order. Matching serves these goals — simple and reliable first, clever later:
1. **Groups actually talk (F2):** small size, shared language, shared interests shown beforehand, someone leading.
2. **Taiwanese students have a reason to join (F4):** language rooms and interest rooms coexist.
3. **People feel safe (F3):** system-formed groups, minimal personal info disclosed, inappropriate-word moderation.

| # | Feature | Purpose / reason | Based on |
|---|---|---|---|
| 1 | Profile creation | Log in with NTU email to verify student status | F3 |
| 2 | Filter mechanism | UI shows options for native language, language to learn, interests, purpose of use — used for grouping | F2, F4 |
| 3 | System grouping | System matches users by their selections and creates groups of 3–6; a user can join the same group together with one friend | F2, F3 |
| 4 | Sensitive-word moderation | Checks user posts for sexual, violent or other inappropriate words, to prevent sexual harassment etc. | F3 |
| 5 | Diverse communication | Group messaging, voice messages, and calls | F1 |

### 4.1 Use cases

**UC1.** As a student (local or international), I can log in with my NTU email, choose my native language, languages to learn, interests and purpose, and be placed by the system into a group of 3–6, so I don't need to find people myself (Fig. 1).

**UC2.** As a group member, I can send messages, voice messages or calls in the group, and the system moderates inappropriate words to make interaction safer (Fig. 2).

*Fig. 1: UC1 — student logs in, selects criteria, and is placed into a 3–6 person group. Shaded boxes are system steps.*
*Fig. 2: UC2 — when a member posts, the system checks for inappropriate words. Shaded boxes are system steps.*
*(The diagrams themselves are images in the PDF and are not reproduced here.)*

## 5. Scope and Feasibility

**In scope this semester:** the five features above, usable in a mobile browser; initially 2–3 rooms (at least one interest room).

**Out of scope this semester:** payments, swipe matching, 1-on-1 matching, external event organizers, games, native app, and help with course reviews, clubs or administrative procedures (suggested by I3, not yet confirmed with exchange students).

**Planned tech and process:** The site has front end, back end and database; details in later milestones. The main technical work is **group matching**. Two-week iterations, each ending with a working version.

**MVP:** Users log in with NTU email, create a profile and select criteria; the system forms groups of 3–6; members can communicate in the group, with inappropriate-word moderation.

**Monetization:** Later possibly a small fee after more features, semester membership, or paid premium features; possibly free for Taiwanese students. I2 would pay for shared activities, I3 wouldn't pay, I1 only pays for tools proven useful. We'll ask about willingness to pay in follow-up interviews.

**Risks and mitigation:**

| Risk | Mitigation |
|---|---|
| Too few users, especially Taiwanese students | Language and interest rooms coexist; times fit busy schedules; only 2–3 rooms at first so sign-ups aren't spread thin; first sessions free; promote via our own networks, student clubs, ICL buddy course and NTU Office of International Affairs |
| Group splits into two camps, or nobody talks | Small groups, shared language, shared interests shown beforehand, activity itself provides topics |
| Feels like dating, or someone is harassed | System forms groups, users can't pick people; can hide gender, name or photo; inappropriate-word moderation |

## 6. Team Roles and Preliminary Schedule

| Member | Role | Responsibilities |
|---|---|---|
| Li Wang-Han | PM | Schedule, coordination, reports; room and meetup pages |
| Chiang Yu-Hung | QA/QC, front end | Test cases, meetup testing, follow-up interviews; profile page |
| Dustin Wolfgang Nothwang | Front end & back end | Server, database, group matching and sign-up page — split with Felix |
| Felix Zukunft | Front end & back end | Server, database, group matching and sign-up page — split with Dustin |

| Weeks | Phase | Main work | Owner | Milestone |
|---|---|---|---|---|
| 5–8 | Requirements analysis | Interviews, problem definition, this report | All | MS1, 10/28 |
| 9–11 | Design | System architecture, data model, screens, matching rules | Dustin, Felix | MS2, 11/18 |
| 12–14 | Development | Profile, filters, system grouping, sensitive-word moderation, group communication | All; back end: Dustin, Felix | MS3 |
| 14–15 | Testing | Test cases, user testing, fixes | Chiang Yu-Hung, all | MS4 (rehearsal) |
| 15 | Validation | Follow-up interviews, feedback and willingness to pay | Li Wang-Han, Chiang Yu-Hung | |
| 16 | Final | Final report and live demo | All | Final demo, 12/23 |

## References

1. Accupass. Aye Taipei Sundays Language Exchange & International Social Board Games Party. https://www.accupass.com/event/2510100947552516733620
2. Meetup. Taiwan Travelling & Language Exchange. https://www.meetup.com/languageexchange/
3. Eventbrite. Mondays Taipei Language Exchange Social Game Party. https://www.eventbrite.com/e/mondays-taipei-language-exchange-social-game-party-tickets-1118611740829
4. Meetup. Multilingual Cafe Language Exchange. https://www.meetup.com/polyglottw/
5. Univext (2026). HelloTalk Review 2026. https://univext.com/en/blog/358/hellotalk-review-2026
6. TalkDrill (2026). HelloTalk vs Tandem: Language Exchange App Comparison. https://www.talkdrill.com/blog/compare/hellotalk-vs-tandem/
7. Timeleft. Dinners with strangers. https://timeleft.com/dinners-with-strangers/
8. Taipei Times (7 September 2025). Safety in numbers. https://www.taipeitimes.com/News/feat/archives/2025/09/07/2003843356
9. NTU Department of Chemistry. ICL, a cultural exchange program/course (Phys1038/StuAct1008). https://ann.ch.ntu.edu.tw/post/14417/

[1]–[8] accessed 23 Oct 2026; [9] accessed 25 Oct 2026.

## Appendix A: Interview Guide

The full guide is in the zip: `Interview_Guide.pdf` (Part A: international student version, Part B: Taiwanese student version) and `Interview_Leitfaden_DE.pdf` (German version used in interview 1). Interview 2 was in English following Part A. Interviews 3 and 4 used these adapted Chinese questions:
1. Do you think it's easy for an NTU student to meet foreigners? In what situations?
2. How do you usually learn languages?
3. Do you think practicing with others helps?
4. Have you heard of or joined language exchange events? How was it?
5. If a platform helped organize language exchange events, would you be interested?
6. If the platform were not just language exchange but let Taiwanese and exchange students interact, what features could it have?
7. If you went abroad on exchange, what problems might you face? (interview 3 only)

## Appendix B: Interview Records

Notes for each interview are in the zip, without names. Recordings and the interview-1 transcript are kept by the interviewer as agreed with the interviewee.

| # | Date & time | Format | Language | Interviewer | Consent | File |
|---|---|---|---|---|---|---|
| 1 | 2026/10/24 13:49, 40 min | Phone, recorded | German | Dustin | Notes, anonymous quotes, recording | Interview1_notes.pdf |
| 2 | 2026/10/24 ~15:00 | In person, recorded | English | Felix | Notes, anonymous quotes | Interview2_notes.pdf |
| 3 | 2026/10/24 ~22:00 | Phone | Chinese | Chiang Yu-Hung | Notes, anonymous quotes | Interview3_notes.pdf |
| 4 | 2026/10/25 ~21:00 | Phone | Chinese | Li Wang-Han | Notes, anonymous quotes | Interview4_notes.pdf |
