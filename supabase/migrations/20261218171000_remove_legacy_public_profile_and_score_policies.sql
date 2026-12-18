-- Remove legacy PUBLIC policies that duplicate authenticated-only policies.
-- Keep the explicitly public leaderboard read policy unchanged.
drop policy if exists "Users can add own scores" on public.game_scores;
drop policy if exists "Users can view own scores" on public.game_scores;
drop policy if exists "Users can view own profile" on public.profiles;
