/**
 * leaderboard.js — Supabase-backed daily leaderboard
 *
 * SETUP: Replace SUPABASE_URL and SUPABASE_ANON_KEY with your project values.
 * See README.md for full setup instructions.
 */

const SUPABASE_URL  = 'https://vcemhajvizpwxujiklge.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZW1oYWp2aXpwd3h1amlrbGdlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU3NjgzMDQsImV4cCI6MjA5MTM0NDMwNH0.cPnzxqZ6zLKUY25wF4Wk8lyStuEODogeaqNYY0sLp7Y';

const LB = {
  async fetch(puzzleDate) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/scores` +
        `?puzzle_date=eq.${puzzleDate}` +
        `&order=time_seconds.asc,moves.asc` +
        `&limit=20`,
        { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` } }
      );
      if (!res.ok) return [];
      return await res.json();
    } catch { return []; }
  },

  async submit(puzzleDate, name, timeSeconds, moves) {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/scores`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON,
          Authorization: `Bearer ${SUPABASE_ANON}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ puzzle_date: puzzleDate, name, time_seconds: timeSeconds, moves }),
      });
      return res.ok;
    } catch { return false; }
  },
};

window.LB = LB;
