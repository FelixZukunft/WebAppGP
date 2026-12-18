# Putting BUJU online (free)

Four free services, about 30 minutes, no credit card. Enough for small tests on campus until 23 Dec 2026.

| Part | Service | Free limit that matters for us |
|---|---|---|
| Website, API, live chat | Render, free web service (Singapore) | Sleeps after 15 min without visitors; the first visit after that takes up to 1 minute. 750 hours per month |
| Database | Neon, free plan (Singapore) | 1 GB, far more than we need |
| Login emails | Google Apps Script on bujiufriends@gmail.com | About 100 emails per day (one per sign-in, and one per student when a group is formed; a sign-in lasts 30 days) |
| 20:00 matching, keeping the server awake | cron-job.org | Free |

Render blocks email (SMTP) on its free plan, which is why the codes go through the Apps Script.

### Set up for Taiwan

- **Servers in Singapore.** None of the free hosts has a server in Taiwan; Singapore is the closest region that both
  Render and Neon offer for free (about 50 ms from Taipei, so the chat feels instant). Pick Singapore in both, so the
  server and the database sit next to each other.
- **Taipei time everywhere.** Taiwan is UTC+8 all year (no summer time). The server's own timer already uses
  `Asia/Taipei`; set **Asia/Taipei** in cron-job.org too, otherwise the matching runs at 04:00 in the morning.
  The website shows every time in the time zone of the student's phone, so it is right for everyone in Taiwan.
- **Google in Chinese.** If bujiufriends@gmail.com shows Google in Traditional Chinese, the Apps Script buttons are
  named in brackets below, e.g. **Deploy (部署)**.
- **Emergencies.** The report sheet tells students in danger to call **110** (police). Ambulance and fire: **119**.
- **NTU mail.** Codes go to `<student ID>@ntu.edu.tw`. Felix's test on 25 Nov landed in the inbox, not in junk.

---

## 1. Database: Neon

1. Go to https://neon.tech and sign up (with GitHub or Google).
2. Create a project: name `bujiu`, cloud **AWS**, region **Asia Pacific (Singapore)** (`ap-southeast-1`), newest PostgreSQL.
3. On the project page click **Connect**. Switch **Connection pooling off**. Copy the connection string; it looks like
   `postgresql://neondb_owner:...@ep-...ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
   This is `DATABASE_URL`. Keep it secret.

## 2. Login emails: Apps Script

1. Make a secret, in the terminal: `openssl rand -hex 24`. This is `MAIL_WEBHOOK_SECRET`.
2. Open https://script.google.com **signed in as bujiufriends@gmail.com** → **New project (新專案)**. Click the name "Untitled project (未命名的專案)" and name it `BUJIU mail relay`.
3. Delete what is in the editor and paste the whole file `deploy/mail-relay.gs`. Save (Cmd+S).
4. **Project Settings (專案設定)** (gear on the left) → scroll down to **Script Properties (指令碼屬性)** → **Add script property (新增指令碼屬性)**: name `SECRET`, value = the secret from 1. **Save script properties (儲存指令碼屬性)**.
5. Back in the **Editor (編輯器)**, choose the function `checkQuota` at the top and click **Run (執行)**. Google asks for permission:
   **Review permissions (審查權限)** → bujiufriends@gmail.com → **Advanced (進階)** → **Go to BUJIU mail relay (unsafe) (前往「BUJIU mail relay」(不安全))** → **Allow (允許)**.
   ("Unsafe" only means Google has not reviewed our own script.) The log should say `Emails left today: 100` and `SECRET is set`.
6. **Deploy (部署)** → **New deployment (新增部署作業)** → gear → **Web app (網頁應用程式)**.
   Execute as (執行身分): **Me (我)**. Who has access (誰可以存取): **Anyone (所有人)**. **Deploy (部署)**.
   Copy the **Web app URL (網頁應用程式網址)** (ends in `/exec`). This is `MAIL_WEBHOOK_URL`.
7. Test it from your Mac: add both lines to your local `.env`,
   ```
   MAIL_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
   MAIL_WEBHOOK_SECRET=<the secret>
   ```
   then run `npm run mail:test -- <your student ID>` and check your NTU inbox. (While these lines are in `.env`,
   your local server also sends through the script instead of SMTP. Put a `#` in front of them to go back.)

If you change the script later: **Deploy (部署) → Manage deployments (管理部署作業) → pencil → Version: New version (新版本) → Deploy**. The URL stays the same.

## 3. Server: Render

1. Go to https://render.com and sign up **with GitHub** (the account that can see `FelixZukunft/WebAppGP`).
2. **New** → **Blueprint** → connect the repository `WebAppGP` (allow Render's GitHub app access to it). Render reads `render.yaml`,
   which already picks the **free** plan and the **Singapore** region.
3. It asks for four values:
   - `DATABASE_URL`: from step 1
   - `MAIL_WEBHOOK_URL` and `MAIL_WEBHOOK_SECRET`: from step 2
   - `ADMIN_STUDENT_IDS`: the team's student IDs, comma-separated, e.g. `a15725104,b12345678`.
     Team members listed in `TEAM_ADMIN_STUDENT_IDS` (`server/src/env.ts`) are admins without this setting.
   `SESSION_SECRET` and `CRON_SECRET` are made by Render.
4. **Apply**. The first build takes about 5 minutes (it installs, builds the website, creates the tables, fills the rooms).
5. Your address is shown at the top, e.g. `https://bujiu.onrender.com`. Check `https://<address>/api/health`: it should say `{"data":{"ok":true}}`.
   In the service's **Logs** you should see `[mail] ready: login codes are sent through the Apps Script mail relay`.

From now on, every push to `main` deploys again by itself.

## 4. Timers: cron-job.org

1. Sign up at https://cron-job.org (free).
2. Copy `CRON_SECRET` from Render: your service → **Environment** → `CRON_SECRET` → eye icon.
3. **Create cronjob** "BUJIU keep awake":
   - URL: `https://<address>/api/health`
   - Schedule: every 10 minutes, **hours 8 to 23** only (custom schedule), time zone **Asia/Taipei**
     (8:00 to midnight Taiwan time: students are awake, the server is fast)
   - This keeps the site fast while students use it (about 500 of the 750 free hours a month) and makes sure the server is awake at 20:00.
4. **Create cronjob** "BUJIU matching 20:00":
   - URL: `https://<address>/api/cron/matching`
   - Schedule: every day at **20:00**, time zone **Asia/Taipei**
   - **Advanced**: request method **POST**, header `Authorization` with the value `Bearer <CRON_SECRET>` (the word Bearer, a space, the secret)
   - Save, then **Test run**: outside 20:00 to midnight the answer is `"status": "not_due"`, which proves the secret
     works. Between 20:00 and midnight it is `"matched"` (with the rooms) or `"already_matched"`.
   - **Notifications**: turn on the mail for a failed run, after 1 failure. While tonight's matching has failed the
     address answers HTTP 500 (`"failed"`, or `"retry_pending"` while the server waits to try again, each with the
     error), so cron-job.org counts the run as failed and mails. The GitHub backup fails the same way.
5. **Check both jobs after saving.** On 9 Dec 2026 neither reached the server: it slept from 16:34 to 21:11 and the
   20:00 matching was missed. In cron-job.org each job must be **enabled**, show time zone **Asia/Taipei**, and its
   **History** must show recent runs with status 200. In Render's **Logs**, `==> Running 'npm start'` between
   8:00 and 23:00 Taiwan time means the server had fallen asleep, so the keep-awake job is not working.

### Backup timer: GitHub

`.github/workflows/evening-matching.yml` wakes the server at 19:50 and asks for the matching at 20:02 and 20:30.
In GitHub: **Settings → Secrets and variables → Actions → New repository secret**, twice:
`BUJU_URL` = `https://bujiu.onrender.com` and `CRON_SECRET` = the same value as on Render.
Check it once with **Actions → Evening matching (backup timer) → Run workflow**.

### Why the matching cannot be missed or run twice any more

Every evening gets one row in the table `matching_runs` before its matching starts. The server checks every 30 seconds
and right after it starts. cron-job.org and GitHub ask as well. Whoever comes first runs the matching, and the others
only learn that it ran. A server that was asleep at 20:00 makes up the matching as soon as anything wakes it (a
timer or a student opening the site), until midnight. A failed run is tried again every 2 minutes. The admin page
shows the last evening matching: when it ran, what started it and how many groups it formed. Check it the morning after.

## 5. Check it like a real student

- Open the address on your phone, sign in with your NTU student ID; the code arrives by email.
- Ask someone **outside the team** to do the same (acceptance criterion in `reports/MS3/MS3_checklist.md`).
- As an admin, open Profile → Admin page, and press "Run the matching now" once a few students wait.
- After the matching, every member of a new group gets the email "Your BUJU group is ready" with a link to the groups page.
  The link uses the address Render gives the service (`RENDER_EXTERNAL_URL`); set `PUBLIC_URL` only for an own domain.
- `npm run pilot` (with the `DATABASE_URL` of Neon in `.env`) prints the pilot numbers: sign-ups, groups, meetup plans, "I'm in",
  "did we meet?", "would you come again?", reports and blocks.

Test accounts (z00000001–3) are **off** online. Do not switch them on (`TEST_ACCOUNTS=on`) while real students use the site.

## After the course

The database holds real students' data. When the tests are over (after 23 Dec 2026), delete the Neon project
(Settings → Delete project) and the Render service, or at least the data.
