# Keys To Monterey · Home Match Quiz

Open house kiosk, public quiz link, website embed, automatic match emails and an agent dashboard.

| URL | What it is |
| --- | --- |
| `/kiosk` | Dark open house version for the iPad (Add to Home Screen) |
| `/` | Public link in website colors (`?src=youtube` tags the lead source) |
| `/embed` | Version that sits inside keys2monterey.com (via `embed.js` or `[k2m_quiz]`) |
| `/admin` | Password-protected dashboard: leads, MLS CSV upload, settings |

## Setup (full click-by-click guide is in the "Home Match Quiz: Setup Guide" doc)
1. Upload this folder's contents to a private GitHub repo.
2. Resend: add keys2monterey.com, add its DNS records in SiteGround, create an API key.
3. Netlify: import the repo, then set environment variables and redeploy:
   - `RESEND_API_KEY` (required)
   - `ADMIN_PASSWORD` (required, dashboard password)
   - `SITE_URL` = `https://quiz.keys2monterey.com`
   - `FROM_EMAIL` (optional, default `Jordan Horn <jordan@keys2monterey.com>`)
4. Netlify domain `quiz.keys2monterey.com` + CNAME `quiz` → `<site>.netlify.app` in SiteGround.

## How it's built
- `public/`: static pages. `shared.js` holds questions and matching, used by both browser and server.
- `netlify/functions/`: `lead` (save, match, email, alert), `listings`, `admin`, `unsubscribe`.
- Storage: Netlify Blobs (built in, no database account). Email: Resend.
- `wordpress/k2m-quiz-shortcode.php`: `[k2m_quiz]` shortcode for the theme.
