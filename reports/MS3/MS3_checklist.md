## What I Felix did

- Group chat: so groups can plan their meetup
- Word filter, report, block: so students stay safe
- Admin page: so the team can act on reports
- Meetup poll and attendance: to plan meetups and count who met
- More languages, levels and goals: so every student fits in
- Test accounts: to test without login emails
- Free hosting online: so students can use it on their phones
- Deployment guide: so anyone on the team can set it up

Important links:

[script.google.com/u/2/home/projects/1TqiiVw_tKFsHTNDCsDW_w0VFVqs3X3kF097Nm8dNqp8SX6YLVmymMK8T](https://script.google.com/u/2/home/projects/1TqiiVw_tKFsHTNDCsDW_w0VFVqs3X3kF097Nm8dNqp8SX6YLVmymMK8T)

[dashboard.render.com/web/srv-dc3boekipgvc7387iih0/deploys/dep-dc3d72vlk1mc73el7asg?r=2026-11-25%4012%3A23%3A43%7E2026-11-25%4012%3A26%3A58](https://dashboard.render.com/web/srv-dc3boekipgvc7387iih0/deploys/dep-dc3d72vlk1mc73el7asg?r=2026-11-25%4012%3A23%3A43%7E2026-11-25%4012%3A26%3A58)

[console.neon.tech/app/projects/spring-term-18171246/branches/br-wispy-dust-biysvynp?database=neondb&amp;modal=connect_branch](https://console.neon.tech/app/projects/spring-term-18171246/branches/br-wispy-dust-biysvynp?database=neondb&modal=connect_branch)

## Chosen systems (all free)

| Part                  | Choice                                                          | Why                                                                                          |
| --------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Live chat             | Socket.IO on the existing Express server                        | No extra service; falls back to polling on bad networks                                      |
| Word filter           | Own word list (English + Chinese) in `shared/`                | No API, no cost, the team can edit the list                                                  |
| Database online       | Neon PostgreSQL, free plan (1 GB, no credit card)               | Same PostgreSQL as at home                                                                   |
| Web server online     | Render, free web service                                        | Builds from GitHub; free tier sleeps after 15 min idle (first visit takes ~1 min)            |
| Login emails online   | Google Apps Script on bujiufriends@gmail.com, called over HTTPS | Render's free tier blocks SMTP; Apps Script sends as the real Gmail account (~100 mails/day) |
| 20:00 matching online | cron-job.org (free) calls a secret URL at 20:00                 | The free server sleeps, so its own timer would miss 20:00                                    |
