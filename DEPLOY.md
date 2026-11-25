# Putting BUJIU online (free)

Four free services, about 30 minutes, no credit card. Enough for small tests on campus until 23 Dec 2026.

| Part | Service | Free limit that matters for us |
|---|---|---|
| Website, API, live chat | Render, free web service (Singapore) | Sleeps after 15 min without visitors; the first visit after that takes up to 1 minute. 750 hours per month |
| Database | Neon, free plan (Singapore) | 1 GB, far more than we need |
| Login emails | Google Apps Script on bujiufriends@gmail.com | About 100 emails per day (one per sign-in; a sign-in lasts 30 days) |
| 20:00 matching, keeping the server awake | cron-job.org | Free |

Render blocks email (SMTP) on its free plan, which is why the codes go through the Apps Script.

---

## 1. Database: Neon

1. Go to https://neon.tech and sign up (with GitHub or Google).
2. Create a project: name `bujiu`, region **AWS Asia Pacific (Singapore)**, newest PostgreSQL.
3. On the project page click **Connect**. Switch **Connection pooling off**. Copy the connection string; it looks like
   `postgresql://neondb_owner:...@ep-...ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
   This is `DATABASE_URL`. Keep it secret.

## 2. Login emails: Apps Script

1. Make a secret, in the terminal: `openssl rand -hex 24`. This is `MAIL_WEBHOOK_SECRET`.
2. Open https://script.google.com **signed in as bujiufriends@gmail.com** → **New project**. Name it `BUJIU mail relay`.
3. Delete what is in the editor and paste the whole file `deploy/mail-relay.gs`. Save (Cmd+S).
4. **Project Settings** (gear on the left) → **Script Properties** → **Add script property**: name `SECRET`, value = the secret from 1. Save.
5. Back in the **Editor**, choose the function `checkQuota` at the top and click **Run**. Google asks for permission:
   **Review permissions** → bujiufriends@gmail.com → **Advanced** → **Go to BUJIU mail relay (unsafe)** → **Allow**.
   ("Unsafe" only means Google has not reviewed our own script.) The log should say `Emails left today: 100` and `SECRET is set`.
6. **Deploy** → **New deployment** → gear → **Web app**. Execute as: **Me**. Who has access: **Anyone**. **Deploy**.
   Copy the **Web app URL** (ends in `/exec`). This is `MAIL_WEBHOOK_URL`.
7. Test it from your Mac: add both lines to your local `.env`,
   ```
   MAIL_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
   MAIL_WEBHOOK_SECRET=<the secret>
   ```
   then run `npm run mail:test -- <your student ID>` and check your NTU inbox. (While these lines are in `.env`,
   your local server also sends through the script instead of SMTP. Put a `#` in front of them to go back.)

If you change the script later: **Deploy → Manage deployments → pencil → Version: New version → Deploy**. The URL stays the same.

## 3. Server: Render

1. Go to https://render.com and sign up **with GitHub** (the account that can see `FelixZukunft/WebAppGP`).
2. **New** → **Blueprint** → connect the repository `WebAppGP` (allow Render's GitHub app access to it). Render reads `render.yaml`.
3. It asks for four values:
   - `DATABASE_URL`: from step 1
   - `MAIL_WEBHOOK_URL` and `MAIL_WEBHOOK_SECRET`: from step 2
   - `ADMIN_STUDENT_IDS`: the team's student IDs, comma-separated, e.g. `a15725104,b12345678`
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
   - This keeps the site fast while students use it (about 500 of the 750 free hours a month) and makes sure the server is awake at 20:00.
4. **Create cronjob** "BUJIU matching 20:00":
   - URL: `https://<address>/api/cron/matching`
   - Schedule: every day at **20:00**, time zone **Asia/Taipei**
   - **Advanced**: request method **POST**, header `Authorization` with the value `Bearer <CRON_SECRET>` (the word Bearer, a space, the secret)
   - Save, then **Test run**: the answer is a list of rooms (`"groupsFormed": 0` is fine while nobody waits).

## 5. Check it like a real student

- Open the address on your phone, sign in with your NTU student ID; the code arrives by email.
- Ask someone **outside the team** to do the same (acceptance criterion in `MS3_checklist.md`).
- As an admin, open Profile → Admin page, and press "Run the matching now" once a few students wait.

Test accounts (z00000001–3) are **off** online. Do not switch them on (`TEST_ACCOUNTS=on`) while real students use the site.

## After the course

The database holds real students' data. When the tests are over (after 23 Dec 2026), delete the Neon project
(Settings → Delete project) and the Render service, or at least the data.
