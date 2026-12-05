# LabTrack

Laboratory borrowing and inventory tracking for CIT. LabTrack replaces the paper borrow slip: the group leader requests the experiment's materials, the NAS (working student) approves and releases them, and returns are inspected and recorded in the app.

## Tech stack

- **React + TypeScript**, built with **Vite**
- **React Router** for pages
- **Tailwind CSS** for styling (CodeChum-style look, dark mode, phone layouts)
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
  components/  the app frame (top bar, side rail, phone bottom bar) and icons
  lib/         the Supabase client and the @cit.edu email check
  pages/       one file per screen
```

## Roles

Faculty, Student (one Group Leader per group), NAS, and Admin. See the planning doc for each role's process and screens.
