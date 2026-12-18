-- Public leaderboard read already grants the same SELECT visibility to all roles.
-- Remove the redundant authenticated-only owner policy to avoid evaluating two
-- permissive SELECT policies for signed-in users.
drop policy if exists "Users can read own demo scores" on public.game_scores;
