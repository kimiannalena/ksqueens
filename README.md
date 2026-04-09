# ♛ Queens — Setup Guide

A LinkedIn-style Queens puzzle game with daily puzzles, shareable links, and a leaderboard.

---

## Project structure

```
queens-game/
├── index.html       — game UI
├── style.css        — styling
├── puzzle.js        — puzzle generator (seeded, unique solutions)
├── leaderboard.js   — Supabase leaderboard client
├── app.js           — game controller
└── README.md        — this file
```

---

## Step 1 — Set up Supabase (free leaderboard backend)

1. Go to [supabase.com](https://supabase.com) and create a free account
2. Create a new project (remember the password)
3. In the left sidebar → **SQL Editor** → New query → paste and run:

```sql
create table scores (
  id            bigserial primary key,
  puzzle_date   date        not null,
  name          text        not null,
  time_seconds  integer     not null,
  moves         integer     not null,
  created_at    timestamptz default now()
);

-- Index for fast daily leaderboard queries
create index on scores (puzzle_date, time_seconds, moves);

-- Row Level Security: allow anyone to read and insert, nobody to update/delete
alter table scores enable row level security;

create policy "anyone can read scores"
  on scores for select using (true);

create policy "anyone can insert scores"
  on scores for insert with check (true);
```

4. Go to **Settings → API**
5. Copy:
   - **Project URL** (looks like `https://xxxxxxxxxxxx.supabase.co`)
   - **anon / public** key (long string starting with `eyJ…`)

6. Open `leaderboard.js` and replace:
```js
const SUPABASE_URL  = 'https://YOUR_PROJECT.supabase.co';
const SUPABASE_ANON = 'YOUR_ANON_KEY';
```

---

## Step 2 — Deploy to GitHub Pages

1. Create a new GitHub repository (e.g. `queens-game`)
2. Push all files:

```bash
cd queens-game
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/queens-game.git
git push -u origin main
```

3. In GitHub → repo Settings → **Pages**
4. Source: **Deploy from a branch** → branch: `main` → folder: `/ (root)`
5. Save — your site will be live at:
   `https://YOUR_USERNAME.github.io/queens-game/`

---

## Step 3 — Fix CORS for Supabase (if needed)

In Supabase → **Settings → API → CORS Allowed Origins**, add:
```
https://YOUR_USERNAME.github.io
```

---

## Features

| Feature | How it works |
|---------|-------------|
| **Daily puzzle** | Seeded from today's date — same puzzle for everyone, no backend needed |
| **Unique solution** | Generator backtracks until only 1 solution exists |
| **Grid sizes** | Cycles 6×6 → 10×10 as puzzle numbers increase |
| **Shareable link** | Encodes the full grid in the URL — anyone with the link plays the same puzzle |
| **Leaderboard** | Stored in Supabase; top 20 times shown per day |
| **Timer** | Starts on page load, stops on solve |
| **Hints** | Reveals one correct crown at a time |

---

## Customising

**Change colors** — edit `PALETTE` and `PALETTE_DARK` arrays in `app.js`

**Change grid sizes** — edit `sizeForPuzzleNum()` in `puzzle.js`

**Change puzzle epoch** (day #1) — edit `const epoch = new Date('2025-01-01')` in `puzzle.js`

**Custom domain** — point a domain to GitHub Pages in repo Settings → Pages → Custom domain

---

## Local development

Just open `index.html` in a browser. No build step needed.

For leaderboard testing, run a local server (avoids CORS issues):
```bash
npx serve .
# or
python3 -m http.server 3000
```
