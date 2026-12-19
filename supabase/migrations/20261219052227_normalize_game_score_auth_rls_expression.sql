-- Keep score history private to permanent authenticated owners while using
-- statement-scoped JWT/UID expressions for predictable RLS evaluation.
drop policy if exists "Users can read own demo scores" on public.game_scores;
create policy "Users can read own demo scores"
  on public.game_scores
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and ((select auth.jwt()) ->> 'is_anonymous') = 'false'
  );
