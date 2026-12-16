# Design rules of BUJU

Read this before changing anything a student sees. It says what BUJU's look is, which rules every new screen
follows, where BUJU stands on a set of design rule sheets, and how to check a change.

Sections 1 and 2 are how BUJU is built. Section 3 measures BUJU against rule sheets that Dustin collected in
November and December 2026 (lists from posts on UI design). Section 4 is open: points where a sheet speaks
against BUJU's look. Nothing in section 4 is decided; the look belongs to the whole team.

## 1. The look as it is

The look follows the team's hand-drawn wireframes: warm paper, sepia ink, a peach marker for "you are here",
and one strong colour for the main action. All of it is defined once, in `client/src/index.css`.

| part | value | used for |
|---|---|---|
| paper, card | `--color-paper`, `--color-card` | the page, and a surface on it |
| ink, soft ink | `--color-ink`, `--color-ink-soft` | text, and quiet text such as hints |
| line | `--color-line`, `--color-line-strong` | borders, always in an alpha colour so they blend into any ground |
| peach | `--color-peach`, `--color-peach-soft` | what is chosen: a chip, the tab of the page you are on |
| lantern | `--color-lantern`, `--color-lantern-dark` | the one main action of a screen, and your own chat messages |
| leaf | `--color-leaf`, `--color-leaf-soft` | "you are in": waiting in a room, a switch that is on |
| radii | 24px tile, 16px inside it, 12px chip | nested corners: inner radius = outer radius minus the inset (padding plus border), so the gap between the two is the same at the sides and round the corner |
| type | the system's sans; a rounded face for headings (`--font-display`) | no web font is loaded |
| shadows | `--shadow-soft`, `--shadow-lift` | in the ink colour, never black |
| texture | `.grain` (a fine noise), `.glow` (a warm light from the top right), contour lines | so a screen is not flat |

Colours are written in OKLCH and gradients are mixed "in oklch". Full-height areas use `dvh`.
Every room has a line drawing and a hue of its own (`client/src/components/RoomArt.tsx`); students have no
photos, their picture is a letter on a colour drawn from their number (`Avatar` in `components/ui.tsx`).
The app is one column of at most 430px, also on a desktop screen. There is no dark theme.

## 2. Rules for every new screen

These are about how a screen behaves and how its parts sit together. They do not depend on the colours.
The browser run counts rules 2, 3, 9, 10 and 13 on every screen and fails when one is broken (section 5).

1. **One main action.** A screen, or the sheet that is open on it, has at most one button in the lantern
   colour. Everything else is a quiet button, a link or a tile. It stands where the hand is: on the groups page
   "Open group chat" comes before the member list.
2. **A field has a label above it that stays when the student types.** A placeholder is an example, never the
   only label, and it fits its field at 390px. Use `Field`, or a small label as in the meetup form. One exception:
   the chat's writing box, whose label is for screen readers.
3. **A button that is off says why**, in a quiet line beside it (`OffReason`) or as its title. A button that is only waiting
   for the server changes its words instead ("Joining…").
4. **An error says what to do next**, not only what went wrong.
5. **An empty list says what will fill it** and offers the way there ("No group yet" with "Find a group").
6. **Never the bare word "Loading…".** Show the shape of what is coming: `Loading` in `components/ui.tsx`.
7. **What is chosen looks chosen**: peach fill and a dark border for a chip, peach for the tab, a leaf outline
   and a "waiting" tag for a room.
8. **An action that cannot be undone asks first** and stands apart from the others (leaving a group, deleting
   the account).
9. **Icons are drawn**, with one stroke weight, like the ones in `components/ui.tsx`. No emoji and no arrow or
   tick character in the app's own parts. A list to pick from is a `SelectBox`: its arrow is drawn and has room
   to its right, where the browser's own sits about 4px from the border.
10. **Running text stays within 45 to 75 characters a line.**
11. **Both languages.** Every sentence a student sees goes through `t("…")` and gets its Chinese in
    `client/src/zh.ts`; `npm run check:i18n` lists what is missing. New Chinese is read by a native speaker.
12. **Phone width first.** Look at 390px, then at a desktop width, then in Chinese, and in the state after the
    action, not only at rest.
13. **Nested corners.** A rounded part in the corner of a rounded box has the box's radius minus its inset
    (padding plus border). Then the gap between the two is the same at the sides and round the corner; a part
    that is too round leaves a bigger gap at the corner. The scale gives two pairs: a 24px box with 12px parts
    at a 12px inset, or with 16px parts at 8px.
14. **A set of fields that repeats gets a box.** The options of a meetup each have their own, so it is clear
    which day, time and place belong together. Inside a box the fields are of one kind: one corner, one fill,
    one size. A single field or a single group needs no box.
15. **A page reached by a link opens at its top, and a page comes back where it was left.** `ScrollKeeper`
    (`client/src/scroll.tsx`) does both; change the address through the router, so it hears of it.

## 3. Where BUJU stands, measured

`npm run check:browser` measures every screen at the moment it takes its screenshot, 37 states in English and
Chinese, and writes the table to `docs/screenshots/design-check.txt` (`e2e/design.ts`). The numbers below are
that table on 2 Dec 2026, main `473cfbf9`. What a script cannot count was judged on the screenshots.

### 3a. Behaviour: what was open, and what is left

The first measure, on 1 Dec 2026, found the points below. All but the last two were closed the same night
(pull requests 15 and 16), the three silent buttons on 10 Dec, and the browser run now holds them at zero.

| found on 1 Dec | now |
|---|---|
| fields with only a placeholder on 10 of 36 screens (meetup form, admin note) | labels above them; the chat box is the one exception |
| "Send" in the chat off without a word | it says why, as its title |
| the bare word "Loading…" in six places | shapes of what is coming; after four seconds the first screen says that BUJU is waking up |
| the calendar emoji and the characters →, › and ✓ | drawn icons |
| three nested corners with a bigger gap at the corner than at the sides | even; the meetup's option box is 24px with 12px fields |
| the browser's own arrow on a list, 4px from the border | `SelectBox` with a drawn arrow |
| "Open group chat" under the whole member list | right under the head of the card |
| a page reached by a link opened where the last page was scrolled to (the groups page at 380px) | `ScrollKeeper` |
| read from the code, not reached by the run: "Send report" without a reason, "Sign in" with fewer than 6 digits and "Add" without a language are off without a word | a quiet line under each says why (`OffReason`); the run now stops at all three, and the field for another language got its label |
| a fixed meetup cannot be moved: the proposer calls it off and the group plans again | open; a feature, not a matter of looks |

### 3b. The rule sheets, point by point

**"Follow these design rules in every UI you build"** (16 Nov). BUJU was built to this sheet.

| rule | here |
|---|---|
| nested rounded corners | yes, measured: no pair differs between its sides and its corner (rule 13) |
| borders in alpha colours | yes, `--color-line` |
| palette in OKLCH, gradients "in oklch" | yes |
| icon stroke matched to the text | yes, one weight in `ui.tsx` and `RoomArt.tsx` |
| dark mode by lighter surfaces | there is no dark theme |
| `100dvh` | yes |
| a texture against flat screens | grain, glow and contour lines |

**"20 signs of AI design slop"** (22 Nov). A list of things to avoid. Several of them are BUJU's look by choice;
those are named in section 4.

| # | sign | here |
|---|---|---|
| 1 | Tags & pills | On 21 of 37 screens: 24 small chips on the profile, the switches, the chat's "Send" button, the "waiting" and "you" tags. |
| 2 | Excessive italics | None. |
| 3 | Instrument Serif | None; no serif at all. |
| 4 | Negative kerning | Two places: the title of the sign-in screen and the large "20:00" (both -1.6px). |
| 5 | Over-the-top detailed UI | The groups page gives every member three to four lines (119 words for a group of five). |
| 6 | Overusing dividers | Ruled rows on 24 of 37 screens: member lists, the chat's header and writing box, the admin tables. |
| 7 | Color shades & opacities | 3 to 9 fills on a screen; the most on the profile. |
| 8 | Containers with borders | On 27 of 37 screens: tiles, cards, list rows, the admin page's boxes. |
| 9 | Overly detailed diagrams | None; the room drawings are a few strokes. |
| 10 | Verbose, redundant text | Under 135 words at rest on every screen but the profile form (214 to 293). |
| 11 | Code breadcrumbs | None. |
| 12 | Section numbering | "Option 1", "Option 2" in the meetup form, as an order. |
| 13 | Eyebrows | "BUJU" above the title of the sign-in screen. A room tile shows the name in the other language small above the name: an eyebrow by form, a translation by function. |
| 14, 15 | Dithering, ASCII images | None. |
| 16 | Squircles | Radii over 14px on every screen (16px buttons and fields, 24px tiles). |
| 17 | Excessive mono fonts | None. |
| 18 | ALL CAPS subtitles | The letter-spaced "BUJU" on the sign-in screen; nothing else. |
| 19 | Gradient backgrounds | On 34 of 37 screens: the glow, the room tiles, the avatars, the head of a group card. |
| 20 | Periods in titles | The line under the sign-in title ends with one. |

**"10 design tips for better UI/UX"** (1 Dec). Section 2 is built from this list; 3a says what is open.

| # | tip | here |
|---|---|---|
| 1 | Main button same spot | The lantern button closes a form or a sheet, full width; on the groups page it leads the card. |
| 2 | Labels above inputs | Yes (rule 2). |
| 3 | Errors explain the fix | Yes: "Choose a display name with at least 2 characters", "That code is not right. 4 tries left." |
| 4 | Preserve scroll position | Yes (rule 15). |
| 5 | Show progress | Buttons say what they wait for; the waiting page shows 20:00 and the evenings waited; a screen shows the shape of what is coming. |
| 6 | Selected states | Yes (section 2, rule 7). |
| 7 | Separate destructive actions | Leaving a group and deleting the account ask first. Deleting uses the lantern colour, which is also the colour of every main action. |
| 8 | Empty states teach | Yes: "No group yet", the hello note of an empty chat. |
| 9 | Explain disabled buttons | Yes: "Send" as its title, "Sign in", "Send report" and "Add" in a quiet line under them. |
| 10 | Readable line length | Yes, no line over 75 characters. |

**"10 design tips", second list** (1 Dec, motion), **"9 tricks"** (1 Dec) and **"20 things to look less AI-made"**
(27 Nov), in short. Held: staging the focus (a sheet dims the page), large hit areas (buttons of 44 to 52px),
few choices at once, a huge clear header and one real detail on the first screens (the name, "20:00"), depth
in three planes (paper, cards, sheets), one light source, grainy gradients. Not there: a pulse that confirms,
page transitions, tabular numbers, curly apostrophes (14 straight ones in the English texts), sound. One trick
names BUJU's pairing directly: "kill cream + orange" (section 4).

## 4. Open, for the team

Where a sheet speaks against the look BUJU has. Each of these is a choice the team made or inherited from the
wireframes, and the sheets disagree with each other on some (the sheet of 16 Nov asks for gradients and
textures, the one of 22 Nov lists gradients as a sign of slop). So none of this is a defect. It is written down
so the team can decide once, with pictures, and not screen by screen.

| point | what the sheets say | where it shows |
|---|---|---|
| pill shapes | 22 Nov, sign 1; they also stand outside BUJU's own radius scale (24, 16, 12) | 24 small chips on the profile, the chat's "Send" button, tags, switches |
| cards and rows with a border | 22 Nov, sign 8 | 27 of 37 screens |
| lines between rows | 22 Nov, sign 6 | member lists, chat header and writing box, admin |
| gradients | 22 Nov, sign 19, against 16 Nov and 27 Nov, which ask for grainy gradients | room tiles, glow, avatars |
| radii of 16 and 24px | 22 Nov, sign 16 | every screen |
| warm paper with an orange-red | 1 Dec, "kill cream + orange" | every screen |
| the label "BUJU" and the period on the sign-in screen | 22 Nov, signs 13, 18, 20 | sign-in |
| tight letter-spacing on the two large headings | 22 Nov, sign 4 | sign-in, waiting |
| delete in the colour of every main action | 1 Dec, tip 7 | delete sheet |
| the Match tab wears the filter symbol (two sliders) | none; in the wireframes this tab was the filter, the name changed and the symbol stayed. A symbol for matching could be two overlapping circles | the navigation on every screen |

## 5. Checking a change

1. Write the step in `e2e/main-flow.ts` first and see it fail.
2. `npm run typecheck`, `npm test`, `npm run check:i18n`.
3. `npm run check:browser`: the whole flow in a real headless Chrome, the screenshots in `docs/screenshots/`,
   and the design table in `docs/screenshots/design-check.txt` (`npm run check:design` prints it). The run fails
   when a screen breaks a rule that is held at zero: a field without a label, a button that is off without a
   reason, a line over 75 characters, an emoji or arrow character, a nested corner with an uneven gap. The
   counts of the look (pills, borders, gradients and so on) are reported and not judged.
4. Open the screenshots of every screen the change touched: 390px, a desktop width, Chinese, and the state after
   the action.
5. Hold a new screen against section 2, rule by rule.
