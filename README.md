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

## Structure

```
server.js          HTTP server, routing, admin API, lead capture, security checks
lib/store.js       storage (files or Replit database)
lib/render.js      public page templates, sitemap, robots, llms.txt
admin/             admin panel (plain HTML, CSS and JavaScript)
public/assets/     website CSS, JavaScript and images
seed/              starting content
```
