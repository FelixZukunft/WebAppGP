# Milestone 2 Draft — Sections 1 & 2

*English version of `ms2_Q1&Q2.pdf`. The PDF already contains a Chinese draft followed by the team's own English version; this file merges both. Note: the user-flow diagram and wireframes are images in the PDF and are not reproduced here.*

## 1. Requirements and Feature Specifications

### Updated problem statement and interview findings

Exchange students have trouble finding opportunities for meaningful interaction with local students. They also want more chances to use and learn Mandarin in everyday situations. To address these needs, we want to create a platform where exchange students and local students can connect.

### Core features: inputs, processing, expected outputs

| Core feature | Input | Processing | Expected output |
|---|---|---|---|
| Matching | User's matching preferences | *(not decided yet — to be filled in by the developers)* | A group that matches the user's preferences |
| Profile creation | User information | *(not decided yet)* | A personal profile page |
| Chat | Message text | *(not decided yet)* | The message is visible to other group members |

> The "Processing" column is still open — the draft explicitly asks the dev team (Felix/Dustin) to fill it in.

### Main user flows

1. **Sign-up and profile creation:** First-time users see a sign-up screen. The platform guides them through entering the personal information needed for matching.
2. **Group matching:** After creating a profile, users go to the matching screen and specify what they're looking for in group members (e.g., languages, interests). **If suitable matches exist by the next day**, the platform forms a group and members can start interacting.

### Changes to requirements based on interviews or implementation

The overall flow stayed mostly the same. After the interviews, two areas need the most attention: **which filters to offer** and **how to keep interactions high-quality**.
- Platform-side rules: restrictions on wording (word filtering) and a **report system** for inappropriate behavior.
- Identity restrictions: **NTU students only**, users must provide their **student ID number**.
- The exact filter criteria don't change the code much, so they'll be refined through testing and follow-up interviews during development.

## 2. UI and Interaction Flow Design

### User flow

*(Diagram in the PDF; it shows a matching step that branches into "match!" and "Fail".)*

### Mapping UI to requirements

| UI design | Requirement |
|---|---|
| Filter options are selected by clicking buttons | Keep interactions aligned with the platform's intended purpose; easier to use |
| Users choose whether certain profile details are public | Keep interactions aligned with the platform's intended purpose (safety/privacy) |
| First sign-up requires a verification code sent to the user's NTU email | Identity verification |

### Wireframes and operation paths

*(See the picture on page 2 of the PDF.)*
