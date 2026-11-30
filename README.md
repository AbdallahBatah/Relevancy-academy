# Relevancy Academy

Website and content management system (CMS) for Relevancy Academy. One Node.js app with no dependencies: it serves the public website and an admin panel at `/admin`.

## Run it

```
node server.js
```

Requires Node.js 18 or newer. Open `http://localhost:3000` for the website and `http://localhost:3000/admin` for the admin panel.

On first run the server prints a **setup code** in its console. Open `/admin`, enter the code, and choose your username and password. Alternatively set `ADMIN_USER` and `ADMIN_PASSWORD` (10+ characters) as environment variables before the first start.

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | Port to listen on | `3000` |
| `DATA_DIR` | Folder for content, leads and uploads (file storage) | `./data` |
| `ADMIN_USER`, `ADMIN_PASSWORD` | Create the first admin account without the setup code | not set |
| `STORAGE=files` | Force file storage even when a Replit database is present | not set |

## What the admin panel does

- **Leads**: every registration and contact message from the website, with status, notes, search, filters and CSV export. Optional webhook to forward each lead to Zapier, Make.com or a CRM.
- **Courses**: add, edit, reorder, duplicate, publish or unpublish. Each course has its own page content, facts, trainers, photo, FAQ and SEO fields, with a live word count.
- **Trainers**: profile pages with title, stats, quote, contact lines, content, FAQ and SEO.
- **Clients**: client names and logos, shown in equal-size tiles.
- **Pages**: headings, text, numbers, cards, photo galleries, FAQ and SEO for Home, Courses, About, Trainers, Clients, Training Calendar, Register and Contact, plus shared sections.
- **Media library**: upload images and reuse them in any image field.
- **SEO**: meta title and description for every page with length checks. `sitemap.xml`, `robots.txt` and `llms.txt` are generated from the current content on every request, so they are always up to date.
- **Settings**: company name, website address, email, phone, WhatsApp, address, countries served, logos, footer, tracking code, and a switch to hide the site from search engines while testing.
- **Account and backup**: change password, download a backup of all content and leads, restore from a backup.

In any text you can write `{{email}}`, `{{phone}}` or `{{address}}`; the current value from Settings is filled in.

## Where data is stored

- **Any host with a persistent disk** (VPS, Render with a disk, Railway with a volume): data is stored as JSON files in `DATA_DIR`, uploads in `DATA_DIR/uploads`. Back this folder up.
- **Replit**: files written by a published Replit app are not kept across redeploys. When a Replit Key-Value database is available (`REPLIT_DB_URL`), the app stores content, leads and uploaded images there instead. Publish as a **Reserved VM** (one instance), because the app keeps a copy of the content in memory. The Replit database has a 50 MiB total limit, so keep uploads small; the admin panel resizes large photos before upload. This backend was tested against a local stand-in for the Replit database API, not on Replit itself: after the first deploy, add a test lead, redeploy, and confirm the lead is still there.

The first start copies the starting content from `seed/` into storage. After that, edit content in the admin panel, not in `seed/`.

## Before launch

1. In **Settings**, set **Website address** to the live domain. Canonical links, the sitemap and `llms.txt` use it.
2. Serve the site over HTTPS. Session cookies are marked secure when the host forwards `x-forwarded-proto: https`.
3. Download a backup from **Account and backup** on a regular schedule.
4. Review the text of the **Privacy policy** page (Pages > Privacy policy) against the privacy laws of the countries you serve.
5. Use a long, unique admin password and do not share the account.

## Security

- Passwords are stored as salted scrypt hashes. Sign-in is rate limited per address and per account.
- The session cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` behind HTTPS. Every admin change needs a CSRF token.
- The admin panel is served with a strict Content-Security-Policy and is excluded from search engines.
- All CMS text is escaped on output. Links typed in the CMS are limited to web, mail and phone addresses. The only raw HTML is the tracking-code field in Settings, which is why admin access must stay limited to people you trust.
- Uploads are accepted only when the file content is a real PNG, JPG, WebP, GIF or AVIF image (SVG is not accepted), up to 8 MB.
- Public forms have a spam honeypot, size limits and rate limits. Leads are never served publicly.
- Rate limits use the visitor address reported by the host's proxy (`x-forwarded-for`). Run the app behind your host's HTTPS proxy, not directly on the open internet.

## Tests

```
npm test
```

Starts the app on a temporary data folder and runs 53 checks: every page in the sitemap, redirects, security headers, lead validation, admin protection and that a change in the admin panel shows on the website.

## Structure

```
server.js          HTTP server, routing, admin API, lead capture, security checks
lib/store.js       storage (files or Replit database)
lib/render.js      public page templates, sitemap, robots, llms.txt
admin/             admin panel (plain HTML, CSS and JavaScript)
public/assets/     website CSS, JavaScript and images
seed/              starting content
tests/smoke.js     automated checks (npm test)
```

## Arabic version, WhatsApp button and chat assistant

- **Arabic (RTL)**: every page also exists under `/ar/...` with the same address (for example `/ar/courses/agentic-ai-automation`). English is the default language. Pages carry `hreflang` links, the sitemap lists both languages and `llms.txt` has an Arabic section. Arabic pages use the Tajawal font.
- **Editing Arabic**: Admin > **Arabic (العربية)**. Pages, courses, trainers, company texts and interface texts (menus, buttons, forms) each have an Arabic editor. Anything left empty falls back to English. The admin panel itself stays in English. Arabic content is stored in `pages_ar`, `courses_ar`, `trainers_ar`, `settings_ar` and `strings`.
- **WhatsApp button**: floating button on every page. The number is Settings > Contact details > WhatsApp number. Switch it off under Settings > Chat assistant and WhatsApp.
- **Chat assistant** (`lib/chat.js`, `POST /api/chat`): answers visitors in English and Arabic using the academy's courses, modules, FAQs, trainers and contact details. Its built-in search is the fallback; when Gemini or Claude is configured below, the matching content is sent to the AI provider to draft the answer. Unknown questions are handed to WhatsApp and the contact page. Its wording is under Arabic > Interface texts (`chat_*`, `chip_*`).

## AI chat assistant (Gemini)

The assistant has two modes and picks one automatically:

1. **AI mode**: when the secret `GEMINI_API_KEY` is set, each question is answered by Gemini (default model `gemini-3.8-flash`). The server first finds the passages of the website that match the question (course details, modules, FAQs, trainers, contact details, in the visitor's language) and sends only those, along with the question and recent chat history, to Gemini. The model is instructed to answer only from those passages, never invent prices or dates, refuse unrelated requests and hand unknown questions to WhatsApp or the contact page. If both Gemini and Anthropic keys are configured, Gemini is used.
2. **Site search** (no key, AI switched off, daily limit reached, or the AI service fails): the built-in search answers, so the chat keeps working.

Connect Gemini on Replit:

1. Create an API key in [Google AI Studio](https://aistudio.google.com/api-keys).
2. In the Repl open **Tools > Secrets** and add `GEMINI_API_KEY` with the key as its value. Never put the key in the code or in the CMS.
3. Restart the app (or redeploy). Admin > Dashboard > Site status shows `Chat assistant: AI answers (model)` when it is active.

Optional variables: `GEMINI_MODEL` (default `gemini-3.8-flash`), `CHAT_DAILY_LIMIT` (AI answers per day before falling back to site search, default 1500). Existing Claude support remains available with `ANTHROPIC_API_KEY` and optional `CHAT_MODEL` when no Gemini key is configured.

Controls in Admin > Settings > Chat assistant and WhatsApp: switch the chat or AI mode off, and add extra instructions for the AI (tone, what to suggest). Cost protection: 20 AI answers per visitor per 10 minutes, the daily limit above, questions capped at 400 characters and answers at 600 tokens. Questions and matching site content are sent to the selected AI provider for answering; this app does not store chat questions. Google's published Gemini model information says free-tier prompts may be used to improve its products, while paid-tier prompts are not; check the current Google AI Studio terms for your account before using sensitive content.
