"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const setup = fs.readFileSync("supabase/setup.sql", "utf8");
const cleanup = fs.readFileSync(
  "supabase/migrations/20261226000000_remove_redundant_game_score_read_policy.sql",
  "utf8"
);
const repair = fs.readFileSync(
  "supabase/migrations/20261227000000_restore_own_game_score_read_policy.sql",
  "utf8"
);
const client = fs.readFileSync("js/supabase-auth-score.js", "utf8");
const anonymousFix = fs.readFileSync("supabase/migrations/20261229000000_exclude_anonymous_game_score_reads.sql", "utf8");
const privacyFix = fs.readFileSync(
  "supabase/migrations/20261228000000_enforce_private_game_score_reads.sql",
  "utf8"
);

test("recent game activity remains readable only by the authenticated score owner", () => {
  assert.match(client, /from\(['"]game_scores['"]\)[\s\S]*?\.select\('score,game_type,created_at'\)[\s\S]*?\.eq\('user_id',user\.id\)/);
  assert.match(setup, /create policy "Users can read own demo scores"[\s\S]*?for select[\s\S]*?to authenticated[\s\S]*?using \(auth\.uid\(\) = user_id\)/i);
  assert.match(repair, /create policy "Users can read own demo scores"[\s\S]*?for select[\s\S]*?to authenticated[\s\S]*?using \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(repair, /revoke select on public\.game_scores from anon/i);
  assert.match(repair, /grant select on public\.game_scores to authenticated/i);
  assert.doesNotMatch(repair, /to public|to anon[\s,]*authenticated/i);
});

test("the prior cleanup migration's public-read assumption is not repeated", () => {
  assert.match(cleanup, /drop policy if exists "Users can read own demo scores"/i);
  assert.match(repair, /Restore the authenticated user's own score-history read policy/i);
});


test("production privacy migration removes legacy public score access", () => {
  assert.match(privacyFix, /drop policy if exists "Public leaderboard read"/i);
  assert.match(privacyFix, /drop policy if exists "Anyone can read demo leaderboard"/i);
  assert.match(privacyFix, /create policy "Users can read own demo scores"[\s\S]*?to authenticated[\s\S]*?using \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(privacyFix, /revoke select on public\.game_scores from public, anon/i);
  assert.match(privacyFix, /grant select on public\.game_scores to authenticated/i);
});

test("score history excludes anonymous Supabase Auth users", () => {
  assert.match(anonymousFix, /auth\.uid\(\)\) = user_id[\s\S]*?auth\.jwt\(\)[\s\S]*?is_anonymous[\s\S]*?is false/i);
  assert.match(anonymousFix, /to authenticated/i);
  assert.doesNotMatch(anonymousFix, /to public|to anon[\s,]*authenticated/i);
});

test("score RLS policies evaluate Supabase auth claims through initplans", () => {
  assert.match(
    anonymousFix,
    /\(select auth\.uid\(\)\) = user_id[\s\S]*?\(select \(auth\.jwt\(\) ->> 'is_anonymous'\)::boolean\) is false/i
  );
});


test("public schema revokes anonymous table grants and prevents unsafe future defaults", () => {
  const anonGrants = fs.readFileSync(
    "supabase/migrations/20261230000000_revoke_anon_public_table_privileges.sql",
    "utf8"
  );
  assert.match(anonGrants, /revoke all privileges on all tables in schema public from anon/i);
  assert.match(anonGrants, /alter default privileges for role postgres in schema public\\s+revoke all on tables from anon/i);
  assert.match(anonGrants, /alter default privileges for role supabase_admin in schema public\\s+revoke all on tables from anon/i);
  assert.doesNotMatch(anonGrants, /from authenticated|from service_role/i);
});
