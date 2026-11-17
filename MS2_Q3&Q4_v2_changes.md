# MS2 sections 3 and 4, v2: what changed and why

`MS2_Q3&Q4_EN_v2.docx` is your `MS2_Q3&Q4_EN.docx` with the changes below. Layout, Figures 1 and 2, the table design and most of the wording are yours and unchanged. It is still 4 pages.

## Changes that need your OK

| Change | Why |
|---|---|
| URLs without verbs: `POST /login-codes`, `POST /session`, `DELETE /session`, `DELETE /groups/:id/members/me` (were `/auth/request-code`, `/auth/verify-code`, `/auth/logout`, `/groups/:id/leave`) | The lecture slide "RESTful API" says a URL must not contain a verb, and uses `POST /session` and `DELETE /session` for login and logout. |
| Sign-in by student ID: the student types the ID, the code goes to `<student ID>@ntu.edu.tw` | Chiang's wireframe says "sign in with your NTU student ID". The NTU address is the student ID, so nothing changes in the database. |
| Rooms are the tiles on the two filter screens of the wireframes ("Language exchange", "Night market", …) | Connects sections 3 and 4 to the wireframes in section 2. No change to the data model. |
| New sentence in 3.5: BUJU sets no place and no time; the group decides both in its chat | Team decision (Dustin, 16 Nov), so the "Where do you want to meet?" tiles read as a preference, not a booking. |
| 3.5 says the chat is text only, and that private messages, voice and calls from Milestone 1 are not part of this version | Milestone 1 promised them; section 1 has to list this as a changed requirement. |
| `GET /groups/:id` added (members with their public profile fields) | The user flow in section 2 has "check others' profiles". |
| `friendEmail` renamed to `friendStudentId` | Follows from sign-in by student ID. |

## Corrections

- "Ten tables" is now "eleven tables": `email_codes` was in the field table but not counted.
- Figure 3 is redrawn (`figures/er_diagram.svg`, editable) with `email_codes` and the two links between `users` and `reports`.
- The field table marks primary and foreign keys, and names `user_interests` and `group_members` as junction tables (terms from the database lectures).
- Statements about things that do not exist yet are now worded as planned: "every screen reads and writes the real database" and "unit tests cover the matching".
- Every table has a caption (the final project brief asks for one on every figure and table).
- No table breaks across two pages, and every page starts with a heading.

## Removed

- The outlook on several server copies, a load balancer and Valkey: the brief does not ask for it.
- "We've both built a web application with it before": put it back if you want it in.

## Not changed

Figures 1 and 2, the stack, the matching rules, the four APIs in 4.4 and all table layouts.
