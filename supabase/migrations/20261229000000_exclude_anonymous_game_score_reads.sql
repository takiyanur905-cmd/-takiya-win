-- Restrict game-score history to permanent authenticated accounts that own the row.
-- Supabase anonymous sign-ins use the authenticated Postgres role; check the JWT
-- is_anonymous claim in addition to auth.uid() so temporary users cannot read scores.

drop policy if exists "Users can read own demo scores" on public.game_scores;

create policy "Users can read own demo scores"
  on public.game_scores
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select (auth.jwt() ->> 'is_anonymous')::boolean) is false
  );
