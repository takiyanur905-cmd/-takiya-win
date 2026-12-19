-- Enforce the private score-history contract used by the account UI.
-- The application reads scores only for the signed-in owner; a legacy public
-- leaderboard policy would expose every user's game history to all visitors.

drop policy if exists "Public leaderboard read" on public.game_scores;
drop policy if exists "Anyone can read demo leaderboard" on public.game_scores;
drop policy if exists "Users can read own demo scores" on public.game_scores;

create policy "Users can read own demo scores"
  on public.game_scores
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke select on public.game_scores from public, anon;
grant select on public.game_scores to authenticated;
