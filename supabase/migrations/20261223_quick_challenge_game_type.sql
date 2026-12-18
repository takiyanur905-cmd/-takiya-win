-- Add Quick Challenge to the supported saved game score types.
-- Existing score rows and all prior game types remain valid.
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
