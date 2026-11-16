# 3. System Architecture and Front-End / Back-End Design (系統架構與前後端設計)

## 3.1 System architecture diagram (系統架構圖)

BUJU is one web app. A React front end runs in the student's phone browser, and a Node.js back end does the real work: login, matching, chat and moderation. All data lives in a PostgreSQL database. 

We serve the website and the API from **one server**. That way the login cookie is a normal first-party cookie, which Safari on iPhone doesn't block. It also means one deployment, no CORS setup, and one URL to put on a poster.

```mermaid
flowchart LR
    subgraph Phone["📱 Phone browser"]
        UI["React app"]
    end
    subgraph Server["🖥️ Node.js server (Docker)"]
        API["REST API"]
        WS["Socket.IO chat"]
        MOD["Moderation"]
        MATCH["Nightly matching"]
    end
    DB[("PostgreSQL")]
    MAIL["Nodemailer → SMTP"]
    UI -- "HTTPS + JSON" --> API
    UI <-- "WebSocket" --> WS
    API --> MOD
    WS --> MOD
    API <--> DB
    WS <--> DB
    MATCH <--> DB
    API -- "login code" --> MAIL
    MATCH -- "group ready" --> MAIL
```

We ensure scalability as the server keeps no state in memory, because sessions live in a signed cookie and everything else lives in the database. If BUJU spreads beyond NTU, we can run several copies of the server behind a load balancer. The only addition then is **Valkey**, a free open-source version of Redis, which passes chat messages between those copies.

## 3.2 What the front end and back end are each responsible for (前端與後端各自負責什麼)

|                         | **Front end** (React, in the browser)                   | **Back end** (Node.js, on the server)                                                        |
| ----------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Login**         | Email field, code field                                       | Accepts only `@ntu.edu.tw` addresses, sends and checks the 6-digit code, sets the session cookie |
| **Profile**       | Tap-to-select languages, interests and goal; privacy switches | Checks every value and only ever shows other users the fields someone has made public              |
| **Matching**      | Lists the rooms; shows whether you're waiting or matched      | Saves join requests and forms groups of 3–6 every night                                           |
| **Chat & safety** | Live messages, report button                                  | Checks group membership, filters bad words, saves and sends messages, handles reports              |


## 3.3 How front end and back end exchange data (前後端如何交換資料，例如透過 API)

- **REST API (HTTPS + JSON)** handles one-off actions: logging in, saving a profile, joining a room, reporting someone. Every response has the same shape, `{ data }` or `{ error: { code, message } }`, so the front end handles errors in one place.
- **WebSocket (Socket.IO)** is used only for chat, because the server has to *push* new messages out. With REST alone, every phone would have to keep asking "anything new?", which is slow and drains the battery.

The session cookie is sent automatically on both channels, so the server always knows who is talking.

## 3.4 Frameworks, languages, and main packages used (使用的框架、語言及主要套件)

We use **TypeScript** throughout. We've both built a web application with it before, and it works on both the front end and the back end. Both sides share the same type definitions in a `shared/` folder, so if the server renames a field, the front end won't build until it's fixed too. Everything below is open source and free (MIT, Apache 2.0, BSD or the PostgreSQL license). These are our current choices, and some may change as we build and learn.

| Area                        | Choice                                                                  | Why                                                                                                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Front end**         | React + Vite, React Router, Tailwind CSS, TanStack Query, react-i18next | The most widely used stack, with lots of help online. Mobile-first styling is fast to build. Loading and caching are handled for us. The app is available in English and 繁體中文.                                                        |
| **Back end**          | Node.js + Express, Socket.IO, node-cron                                 | Simple and well known, which is plenty for about 15 endpoints. Chat messages arrive instantly. Matching runs every night inside the same server.                                                                                          |
| **Database**          | PostgreSQL + Prisma                                                     | Our data is full of relationships (see 4.1). Prisma gives us a readable schema, migrations and typed queries.                                                                                                                             |
| **Security & email**  | Zod, JWT in an httpOnly cookie, helmet, express-rate-limit, Nodemailer  | The same input checks run in the browser and on the server. Page scripts can't read the cookie, so sessions are hard to steal, and rate limits stop people from guessing codes. Nodemailer sends login codes through a free SMTP mailbox. |
| **Running & testing** | Docker Compose, Vitest, Playwright                                      | One command starts the whole system anywhere. Unit tests cover the matching, and an end-to-end test covers the main flow.                                                                                                                 |

## 3.5 How data flows from user action to the back end and back to the screen (資料如何從使用者操作流向後端，再回到畫面)

Sending a chat message shows the full round trip:

```mermaid
sequenceDiagram
    actor A as Sender
    participant FE as React app
    participant BE as Server
    participant DB as PostgreSQL
    actor B as Group members
    A->>FE: Types message, taps Send
    FE->>BE: message:send {groupId, text}
    BE->>DB: Is the sender in this group?
    BE->>BE: Word filter
    alt inappropriate
        BE-->>FE: rejected
        FE-->>A: "Please keep it respectful"
    else clean
        BE->>DB: Save message
        BE-->>B: message:new
        BE-->>FE: ok
        FE-->>A: Message shown as sent
    end
```

We block a bad message **before** anyone sees it. Hiding it afterwards would be too late, because the person it targets has already read it, and safety was a must-have in our interviews (F3).

**Matching** follows the same pattern. The student taps "Join room", the API saves a waiting request, and the screen shows "We'll find your group tonight at 20:00". At 20:00 the server forms groups, saves them, and emails everyone. When students next open the app, their new group is there. We match in a nightly batch instead of instantly so there's a pool of people to choose from: the first three people to join would rarely be the best fit. Every group must include both local and international students, neither side can be more than ⅔ of the group, and groups have 3–6 people. Those rules come straight from findings F2 and F3. Within these rules, we prefer people whose native language someone else in the group is learning, and people with shared interests.

**Real functionality:** every screen reads and writes the real database through the API. The only data we prepare in advance is the list of languages, the list of interests, and three starter rooms.

---

# 4. Database and API Design (資料庫與 API 設計)

## 4.1 Design of tables or main data collections (資料表或主要資料集合的設計)

We use a relational database, PostgreSQL, because almost every question our app asks connects several kinds of data. It also **enforces rules for us**, such as nobody joins the same group twice. With a document database like MongoDB, we'd have to check those rules by hand in code. We keep the model small: ten tables, and none of them exists just for show.

```mermaid
erDiagram
    USERS ||--o{ USER_LANGUAGES : "speaks / learns"
    USERS ||--o{ USER_INTERESTS : likes
    INTERESTS ||--o{ USER_INTERESTS : ""
    USERS ||--o{ MATCH_REQUESTS : "asks to join"
    ROOMS ||--o{ MATCH_REQUESTS : receives
    ROOMS ||--o{ GROUPS : contains
    GROUPS ||--o{ GROUP_MEMBERS : has
    USERS ||--o{ GROUP_MEMBERS : "belongs to"
    GROUPS ||--o{ MESSAGES : has
    USERS ||--o{ MESSAGES : writes
    MESSAGES ||--o{ REPORTS : "reported in"
```

## 4.2 Important fields and relationships between data (重要欄位及資料之間的關係)

| Table                           | How we name the fields                                                                                                                       | Why it's designed this way                                                                                                                                                                                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **users**                 | `email` (unique, NTU only), `display_name`, `student_type` (local / international), `goal`, `show_real_name`, `show_home_country` | There are **no gender or photo fields**, because interviewees asked for this to prevent harassment (F3), and data we never collect can't leak. We don't need a separate student-ID field because the NTU email already contains the student ID. `student_type` drives the "every group is mixed" rule. |
| **user_languages**        | `user_id`, `language_code`, `kind` (native / learning), `level`                                                                       | A person can speak several languages and learn several, so this is a list rather than a single column. The matching reads it directly.                                                                                                                                                                         |
| **interests, rooms**      | Names in English and Chinese, `type` (language / interest)                                                                                  | New interests or rooms are added as data, not code, so we can keep refining the filters after more interviews.                                                                                                                                                                                                 |
| **match_requests**        | `user_id`, `room_id`, `friend_user_id` (optional), `status`                                                                           | Kept separate from groups so we can show "waiting since Monday" and expire old requests. Each user can have only one open request per room.                                                                                                                                                                    |
| **groups, group_members** | `room_id`, `status`; `left_at`                                                                                                          | Someone who leaves a group gets `left_at` set instead of being deleted, so we still know who was in the group if a report comes in later.                                                                                                                                                                    |
| **messages, reports**     | `group_id`, `sender_id`, `text`, `hidden`; `reason`, `status`                                                                     | After 2 reports a message is hidden from the group, but admins can still review it. An index on `(group_id, created_at)` makes chats load quickly.                                                                                                                                                           |
| **email_codes**           | `email`, `code_hash`, `expires_at`, `attempts`                                                                                        | Codes are stored hashed and expire after 10 minutes, with at most 5 tries. That means we never need to store passwords.                                                                                                                                                                                        |

## 4.3 Main planned APIs (預計提供的主要 API)

All endpoints start with `/api` and need the session cookie, except login.

| Area          | Endpoints                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| Login         | `POST /auth/request-code`, `POST /auth/verify-code`, `POST /auth/logout`                                       |
| Profile       | `GET /me`, `PUT /me/profile`, `DELETE /me`, `GET /options` (lists of languages, interests and rooms)         |
| Matching      | `GET /rooms`, `POST /rooms/:id/requests`, `DELETE /requests/:id`                                               |
| Groups & chat | `GET /groups`, `GET /groups/:id/messages`, `POST /groups/:id/leave`, socket `message:send` / `message:new` |
| Safety        | `POST /reports`                                                                                                    |

## 4.4 Three main APIs with purpose, input and output (至少列出 3 個主要 API，說明用途、輸入與輸出)

| API                                    | Purpose                                                                                                                           | Input                                                                                               | Output                                                                                                                                                                                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`PUT /me/profile`**          | Saves everything the matching needs, plus the user's privacy choices                                                              | `{ displayName, studentType, goal, languages: [{code, kind, level}], interestIds, showRealName }` | `200` with the saved profile, or `400` naming the field that failed. The whole profile is saved in one step, so a half-saved profile can't happen.                                                                                     |
| **`POST /rooms/:id/requests`** | Puts the student in the queue for tonight's matching. They can bring one friend, which makes joining less scary for shy students. | `{ friendEmail? }`                                                                                | `201 { id, status: "waiting", matchingAt: "20:00" }`. Errors: `409` already waiting, `422` profile incomplete.                                                                                                                       |
| **`GET /groups/:id/messages`** | Opens a chat and loads older messages when the user scrolls up                                                                    | `?before=<messageId>&limit=30`                                                                    | `200 { messages: [{ id, text, sender, createdAt }], hasMore }`. Returns `403` if the user isn't in the group. We load "messages before this one" instead of page numbers so messages don't repeat or go missing while new ones arrive. |
| **`POST /reports`**            | The safety net for anything the word filter misses                                                                                | `{ reportedUserId, messageId?, reason }`                                                          | `201 { id, status: "open" }`. After 2 reports, the message is hidden for everyone in the group.                                                                                                                                          |
