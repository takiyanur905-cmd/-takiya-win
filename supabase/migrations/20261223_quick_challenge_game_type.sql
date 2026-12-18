-- Add Quick Challenge to the supported saved game score types.
-- The legacy game_scores table is created by supabase/setup.sql rather than
-- the migration chain, so this migration safely skips when that table is absent.
do $$
begin
  if to_regclass('public.game_scores') is not null then
    alter table public.game_scores
      add column if not exists game_type text not null default 'legacy';

    alter table public.game_scores
      drop constraint if exists game_scores_game_type_check;

    alter table public.game_scores
      add constraint game_scores_game_type_check
      check (game_type in (
        'quick_math',
        'word_scramble',
        'number_pattern',
        'general_knowledge_quiz',
        'science_explorer',
        'quick_challenge',
        'legacy'
      ));
  end if;
end
$$;
