-- Restore the authenticated user's own score-history read policy.
-- The cleanup migration removed this policy based on an assumed public
-- leaderboard policy, but the canonical setup grants no public score reads.
-- Keep score history private to the owning authenticated account.

drop policy if exists "Users can read own demo scores" on public.game_scores;
create policy "Users can read own demo scores"
  on public.game_scores
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke select on public.game_scores from anon;
grant select on public.game_scores to authenticated;
