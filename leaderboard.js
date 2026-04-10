/**
 * leaderboard.js — Supabase-backed daily leaderboard
 *
 * SETUP: Replace SUPABASE_URL and SUPABASE_ANON_KEY below with your values.
 * Until you do, the leaderboard section will simply show "Not configured yet."
 */

const SUPABASE_URL  = 'https://YOUR_PROJECT.supabase.co';
const SUPABASE_ANON = 'YOUR_ANON_KEY';

const _supabaseReady = (
  SUPABASE_URL  !== 'https://YOUR_PROJECT.supabase.co' &&
  SUPABASE_ANON !== 'YOUR_ANON_KEY'
);

const LB = {
  async fetch(puzzleDate) {
    if (!_supabaseReady) return null;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/scores` +
        `?puzzle_date=eq.${puzzleDate}` +
        `&order=time_seconds.asc,moves.asc` +
        `&limit=20`,
        {
          headers: {
            apikey: SUPABASE_ANON,
            Authorization: `Bearer ${SUPABASE_ANON}`,
          },
        }
      );
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  async submit(puzzleDate, name, timeSeconds, moves) {
    if (!_supabaseReady) return false;
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/scores`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON,
          Authorization: `Bearer ${SUPABASE_ANON}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          puzzle_date: puzzleDate,
          name,
          time_seconds: timeSeconds,
          moves,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  isConfigured() {
    return _supabaseReady;
  },
};

window.LB = LB;
