# LabTrack

Laboratory borrowing and inventory tracking for CIT. LabTrack replaces the paper borrow slip: the group leader requests the experiment's materials, the NAS (working student) approves and releases them, and returns are inspected and recorded in the app. Missing or damaged items become charges that the lab admin reviews before sending them to accounting.

**Live site:** https://labtrack-cit.vercel.app

## What each role can do

- **Students:** join classes with a code, see announcements, grades and attendance, report missing or broken items during a lab, follow lab day on a "Today in the lab" card with a return countdown (plus a reminder 15 minutes before items are due), and see their whole borrowing record on My lab history.
- **Group leaders:** agree to the lab rules once, request materials from the lab's inventory, show a QR code at the lab desk, track the request until it's checked, and print a borrow receipt (or save it as a PDF).
- **Teachers:** create classes and experiments (with lab manuals), make groups, take attendance, grade per experiment, export to Excel, and end classes at the end of the term.
- **NAS:** see a prep list of what upcoming labs need (with stock warnings), then work the lab desk: scan or type a request code, approve, release with asset tags and a return time, and check returns.
- **Admin:** manage people and roles, labs and their stock, review charges, and see the activity log.

## Tech stack

- **React + TypeScript**, built with **Vite**
- **React Router** for pages
- **Tailwind CSS** for styling (light and dark mode, phone layouts)
- **Supabase** for the database, sign-in (@cit.edu emails only), file storage and live updates
- **Vercel** for hosting: every push to `main` deploys

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in the two Supabase values
npm run dev                  # opens on http://localhost:5173
```

The two values are in Supabase under **Project Settings > API**: the Project URL and the **publishable** key. Never put the secret key in this app.

## Database changes

Every database change is a file in `supabase/migrations/`, named by date and run in order. To set up a new Supabase project, run them oldest first in the Supabase SQL Editor.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app locally |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Check the code |

## Folder layout

```
src/
  auth/        sign-in state shared across the app
  components/  the app frame, dialogs, and pieces shared by pages
  lib/         the Supabase client and helpers (inventory, manuals, Excel, live updates)
  pages/       one file per screen
supabase/
  migrations/  database tables, rules and functions
```
