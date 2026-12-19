"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const client = fs.readFileSync("js/supabase-auth-score.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const sql = fs.readFileSync("supabase/setup.sql", "utf8");
const walletIdempotencySql = fs.readFileSync("supabase/migrations/20261219053222_wallet_request_idempotency.sql", "utf8");

test("account UI exposes the complete sign-up, login, recovery, and profile controls", () => {
  for (const id of [
    "signupBtn", "loginBtn", "googleLoginBtn", "forgotBtn", "sendResetBtn",
    "updatePasswordBtn", "saveProfileBtn", "logoutBtn", "profileUsername",
    "profilePhone", "authMessage", "profileMessage"
  ]) assert.match(html, new RegExp('id="' + id + '"'), "missing account control: " + id);
});

test("account client uses Supabase auth for registration, login, OAuth, recovery, and logout", () => {
  for (const pattern of [
    /supabase\.auth\.signUp\(/,
    /supabase\.auth\.signInWithPassword\(/,
    /supabase\.auth\.signInWithOAuth\(/,
    /supabase\.auth\.resetPasswordForEmail\(/,
    /supabase\.auth\.updateUser\(/,
    /supabase\.auth\.signOut\(/
  ]) assert.match(client, pattern);
});

test("password and profile inputs are validated before account updates", () => {
  assert.match(client, /password\.length < 8/);
  assert.ok(client.includes('!/[A-Za-z]/.test(password)'));
  assert.ok(client.includes('!/[0-9]/.test(password)'));
  assert.match(client, /username\.length < 2 \|\| username\.length > 40/);
  assert.ok(client.includes('phone && !/^[+0-9() .-]{7,24}$/.test(phone)'));
  assert.match(client, /updateUser\(\{\s*data:\{username, phone\}\s*\}\)/);
});

test("recent game activity is scoped to the signed-in user and capped at 20 rows", () => {
  assert.match(client, /\.eq\('user_id',user\.id\)/);
  assert.match(client, /\.limit\(20\)/);
  assert.match(client, /currentUser\?\.id !== user\.id/);
});

test("account switching clears previous activity immediately and starts a scoped refresh", () => {
  assert.match(client, /if \(previousUserId !== \(user\?\.id \|\| null\)\) \{[\s\S]*?profileUpdateRequestId \+= 1;[\s\S]*?activityRequestId \+= 1;/);
  assert.match(client, /if \(activitySummary\) activitySummary\.textContent = ''/);
  assert.match(client, /if \(recentScores\) recentScores\.replaceChildren\(\)/);
  assert.match(client, /if \(user\) loadRecentActivity\(user\)/);
});

test("wallet is explicitly demo-only and never represented as withdrawable money", () => {
  assert.match(html, /Cash Demo has no real monetary value and cannot be withdrawn or used for payments/);
  assert.match(html, /শুধু ডেমো ব্যালেন্স/);
  assert.match(client, /DEMO-ONLY WALLET/);
  assert.match(client, /DEMO-ONLY WALLET TRANSFERS/);
});

test("wallet mutations use guarded database RPCs rather than direct client ledger writes", () => {
  assert.match(client, /rpc\('ensure_takiya_wallet'\)/);
  assert.match(client, /rpc\('convert_takiya_rewards'/);
  assert.match(client, /rpc\('find_takiya_wallet_recipient'/);
  assert.match(client, /rpc\('transfer_takiya_cash_demo'/);
  assert.doesNotMatch(client, /from\(['"]wallet_transactions['"]\)\s*\.insert/);
  assert.match(sql, /revoke all on public\.wallet_transactions from anon, authenticated/i);
  assert.match(sql, /grant select on public\.wallet_transactions to authenticated/i);
});

test("wallet transfer validates amount, prevents self-transfer, and protects account-switch races", () => {
  assert.match(client, /Enter a valid amount with up to 2 decimals/);
  assert.match(client, /recipientSearchRequestId/);
  assert.match(client, /walletTransferRequestId/);
  assert.match(client, /transferRequestId !== walletTransferRequestId \|\| currentUser\?\.id !== transferUserId/);
  assert.match(sql, /u\.id <> auth\.uid\(\)/i);
  assert.match(sql, /where user_id = v_sender and cash_demo >= p_amount/i);
});

test("wallet mutations reuse stable idempotency keys across retries", () => {
  assert.match(client, /pendingRewardConversion/);
  assert.match(client, /pendingWalletTransfer/);
  assert.match(client, /crypto\.randomUUID\(\)/);
  assert.match(client, /p_request_key:requestKey/);
  assert.match(walletIdempotencySql, /wallet_transactions_sender_request_key_uidx/i);
  assert.match(walletIdempotencySql, /pg_advisory_xact_lock\(hashtextextended/i);
  assert.match(walletIdempotencySql, /Request key was already used for a different wallet operation/i);
  assert.match(walletIdempotencySql, /p_request_key uuid/i);
});

test("referral list ignores stale requests after account or language changes", () => {
  assert.match(client, /let referralRequestId = 0/);
  assert.match(client, /const requestId = \+\+referralRequestId/);
  assert.match(client, /requestId !== referralRequestId \|\| currentUser\?\.id !== ownerId/);
  assert.match(client, /document\.addEventListener\('takiya-language-changed', loadReferralDownline\)/);
});

test("bKash, Nagad, and Rocket payment actions remain disabled until merchant integration", () => {
  const start = html.indexOf('id="businessPaymentMethods"');
  const end = html.indexOf('<!-- GAMES -->', start);
  assert.ok(start >= 0 && end > start, "business payment section must exist");
  const section = html.slice(start, end);
  for (const id of ["bkashPaymentMethod", "nagadPaymentMethod", "rocketPaymentMethod"]) {
    const at = section.indexOf('id="' + id + '"');
    assert.ok(at >= 0, "missing payment method " + id);
    const card = section.slice(at, section.indexOf("</div>", at));
    const buttons = [...card.matchAll(/<button\b([^>]*)>/g)];
    assert.ok(buttons.length > 0, "expected payment actions for " + id);
    assert.ok(buttons.every(match => /\bdisabled(?:\s|=|>)/i.test(match[1])), id + " actions must remain disabled");
  }
});

test("score persistence accepts only the active account, bounded integer scores, and known game types", () => {
  assert.match(client, /const scoreOwner = currentUser/);
  assert.match(client, /!Number\.isInteger\(gameScore\)/);
  assert.match(client, /gameScore < 0 \|\| gameScore > 100000/);
  assert.match(client, /!allowedGameTypes\.includes\(gameType\)/);
  assert.match(client, /if \(currentUser\?\.id !== scoreOwner\.id\) return false/);
  assert.match(client, /quick_challenge/);
  assert.match(client, /number_pattern/);
});

test("password recovery and account recovery states are connected to real Supabase actions", () => {
  assert.match(client, /function showForgot\(\)/);
  assert.match(client, /function showRecovery\(\)/);
  assert.match(client, /resetPasswordForEmail\(/);
  assert.match(client, /updateUser\(\{\s*password\s*\}\)/);
  assert.match(client, /PASSWORD_RECOVERY/);
  assert.match(html, /id="recoveryArea"/);
  assert.match(html, /id="confirmPassword"/);
});

test("account profile metadata is rendered as text and never injected as HTML", () => {
  assert.match(client, /userEmail/);
  assert.match(client, /userName/);
  assert.doesNotMatch(client, /\$\(['"](?:userEmail|userName)['"]\)\.innerHTML/);
});

test("wallet history is read-only in the browser and scoped to the current account", () => {
  assert.match(client, /from\('wallet_transactions'\)\s*\.select\(/);
  assert.match(client, /sender_id\.eq\.\$\{user\.id\},recipient_id\.eq\.\$\{user\.id\}/);
  assert.match(client, /\.limit\(30\)/);
  assert.doesNotMatch(client, /from\(['"]wallet_transactions['"]\)\s*\.(?:insert|update|upsert|delete)/);
});


test("referral invite links are tied to the signed-in user and preserve the current page", () => {
  assert.match(client, /const inviteUrl = \(\) => \{/);
  assert.match(client, /new URL\(location\.origin \+ location\.pathname\)/);
  assert.match(client, /url\.searchParams\.set\('ref', currentUser\.id\)/);
  assert.match(client, /if\s*\(!currentUser\?\.id\)\s*throw new Error\('login required'\)/);
});

test("signup accepts only a UUID-shaped referral id from the invite URL", () => {
  assert.match(client, /new URLSearchParams\(location\.search\)\.get\('ref'\)/);
  assert.match(client, /\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[1-8\]\[0-9a-f\]\{3\}-\[89ab\]\[0-9a-f\]\{3\}-\[0-9a-f\]\{12\}\$/i);
  assert.match(client, /data:\{username, phone, \..\.\(referrerId \? \{referrer_id:referrerId\} : \{\}\)\}/);
});

test("referral attribution is captured once by the auth-user trigger and rejects self-referrals", () => {
  assert.match(sql, /after insert on auth\.users/i);
  assert.match(sql, /v_referrer_id = new\.id/i);
  assert.match(sql, /not exists \(select 1 from auth\.users where id = v_referrer_id\)/i);
  assert.match(sql, /on conflict \(referred_user_id\) do nothing/i);
  assert.match(sql, /revoke all on public\.takiya_referrals from public, anon, authenticated/i);
});

test("referral downline RPC is scoped to the authenticated referrer and exposes no contact details", () => {
  const start = sql.indexOf("create or replace function public.get_takiya_referrals()");
  const end = sql.indexOf("$$;", start + 10);
  assert.ok(start >= 0 && end > start, "downline RPC must exist");
  const fn = sql.slice(start, end);
  assert.match(fn, /where r\.referrer_id = auth\.uid\(\)/i);
  assert.match(fn, /returns table\(username text, joined_at timestamptz\)/i);
  const returnedColumns = fn.match(/returns table\(([^)]*)\)/i)?.[1] || '';
  assert.doesNotMatch(returnedColumns, /email|phone|user_id/i);
  assert.match(fn, /limit 100/i);
});

test("payment actions remain unavailable without a verified provider integration", () => {
  assert.match(html, /businessPaymentMethods/);
  assert.match(html, /disabled/);
  assert.match(client, /DEMO-ONLY WALLET/);
});


test("wallet balance response rejects negative, fractional reward points and non-finite cash", () => {
  assert.match(client, /const rewardPoints = Number\(balance\.reward_points \?\? 0\)/);
  assert.match(client, /Number\.isSafeInteger\(rewardPoints\) \|\| rewardPoints < 0/);
  assert.match(client, /!Number\.isFinite\(cashDemo\) \|\| cashDemo < 0/);
  assert.match(client, /throw new Error\('Wallet balance response is invalid'\)/);
  assert.match(client, /cash\.textContent = cashDemo\.toFixed\(2\)/);
});

test("referral downline ignores null, array, and primitive rows from a malformed RPC response", () => {
  assert.match(client, /rows = Array\.isArray\(data\)\s*\? data\.filter\(item => item && typeof item === 'object' && !Array\.isArray\(item\)\)/);
  assert.match(client, /rows\.forEach\(item => \{/);
  assert.match(client, /name\.textContent = item\.username \|\|/);
});

test("wallet and referral requests remain scoped to the current account after asynchronous completion", () => {
  assert.match(client, /requestId !== walletRequestId \|\| currentUser\?\.id !== user\.id/);
  assert.match(client, /requestId !== referralRequestId \|\| currentUser\?\.id !== ownerId/);
  assert.match(client, /transferRequestId !== walletTransferRequestId \|\| currentUser\?\.id !== transferUserId/);
  assert.match(client, /if \(requestId === recipientSearchRequestId\) recipientSearchButton\.disabled = false/);
});


test("login failure does not replace the active account or claim a successful login", () => {
  const start = client.indexOf("$('loginBtn').addEventListener");
  const end = client.indexOf("// GOOGLE LOGIN", start);
  assert.ok(start >= 0 && end > start, "email login handler must exist");
  const handler = client.slice(start, end);
  assert.match(handler, /if \(error\) throw error/);
  assert.match(handler, /catch\(error\) \{\s*message\('সমস্যা: আবার চেষ্টা করুন।'\)/);
  assert.doesNotMatch(handler.slice(handler.indexOf("catch(error)")), /updateAccount\(null\)|সফলভাবে লগইন হয়েছে/);
});

test("logout failure keeps the current account visible instead of clearing it locally", () => {
  const start = client.indexOf("$('logoutBtn').addEventListener");
  const end = client.indexOf("// COMMUNITY:", start);
  assert.ok(start >= 0 && end > start, "logout handler must exist");
  const handler = client.slice(start, end);
  assert.match(handler, /const \{error\} = await supabase\.auth\.signOut\(\)/);
  assert.match(handler, /if \(error\) throw error/);
  assert.match(handler, /catch\(error\) \{\s*message\('লগআউট হয়নি। আবার চেষ্টা করুন।'\)/);
  assert.ok(handler.indexOf("if (error) throw error") < handler.indexOf("updateAccount(null)"));
  assert.doesNotMatch(handler.slice(handler.indexOf("catch(error)")), /updateAccount\(null\)/);
});

test("profile update ignores late success and failure after the active account changes", () => {
  const start = client.indexOf("// UPDATE PROFILE");
  const end = client.indexOf("// LOGOUT", start);
  assert.ok(start >= 0 && end > start, "profile update handler must exist");
  const handler = client.slice(start, end);
  assert.match(handler, /const ownerId = currentUser\.id/);
  assert.match(handler, /const requestId = \+\+profileUpdateRequestId/);
  assert.match(handler, /requestId !== profileUpdateRequestId \|\| currentUser\?\.id !== ownerId/);
  assert.match(handler, /requestId === profileUpdateRequestId && currentUser\?\.id === ownerId && status/);
  assert.match(handler, /const profileSaved = await saveProfile\(data\.user\)/);
});

test("wallet transfer retries reuse the same request key for an identical transfer", () => {
  assert.match(client, /const transferFingerprint =/);
  assert.match(client, /pendingWalletTransfer\.fingerprint !== transferFingerprint/);
  assert.match(client, /pendingWalletTransfer = \{fingerprint:transferFingerprint, requestKey:createWalletRequestKey\(\)\}/);
  assert.match(client, /p_request_key:requestKey/);
  assert.match(walletIdempotencySql, /pg_advisory_xact_lock\(hashtextextended\(v_sender::text \|\| ':' \|\| p_request_key::text, 0\)\)/);
  assert.match(walletIdempotencySql, /where sender_id = v_sender and request_key = p_request_key/);
  assert.match(walletIdempotencySql, /v_existing\.recipient_id <> p_recipient_id or v_existing\.amount <> p_amount/);
  assert.match(walletIdempotencySql, /return query select v_sender_balance, v_recipient_name/);
});

test("referral attribution accepts only a valid invite UUID and records one referrer per new user", () => {
  assert.match(client, /const referrerId =/);
  assert.match(client, /data:\{username, phone, \.\.\.\(referrerId \? \{referrer_id:referrerId\} : \{\}\)\}/);
  assert.match(sql, /after insert on auth\.users/i);
  assert.match(sql, /values \(new\.id, v_referrer_id\)\s*on conflict \(referred_user_id\) do nothing/i);
  assert.match(sql, /v_referrer_id = new\.id/i);
});

test("referral account switch invalidates the previous pending RPC and clears old rows", () => {
  const start = client.indexOf("async function loadReferralDownline()");
  const end = client.indexOf("const inviteUrl", start);
  assert.ok(start >= 0 && end > start, "referral loader must exist");
  const loader = client.slice(start, end);
  assert.match(loader, /const requestId = \+\+referralRequestId/);
  assert.match(loader, /downlineList\.replaceChildren\(\)/);
  assert.match(loader, /const ownerId = currentUser\.id/);
  assert.match(loader, /requestId !== referralRequestId \|\| currentUser\?\.id !== ownerId/);
  assert.match(loader, /if \(!currentUser \|\| !supabase\)/);
});


test("profile upsert is keyed to the supplied user and stale completion cannot refresh another account", () => {
  const start = client.indexOf("async function saveProfile(user)");
  const end = client.indexOf("// DEMO-ONLY WALLET", start);
  assert.ok(start >= 0 && end > start, "profile save helper must exist");
  const helper = client.slice(start, end);
  assert.match(helper, /id:user\.id/);
  assert.match(helper, /onConflict:'id'/);
  assert.ok(helper.indexOf("if (currentUser?.id !== user.id) return") < helper.indexOf("await loadRecentActivity(user)"));
  assert.ok(helper.indexOf("if (currentUser?.id !== user.id) return") < helper.indexOf("window.loadTakiyaReferralDownline"));
});

test("ambiguous wallet transfer failure retains its idempotency key until retry or account change", () => {
  const start = client.indexOf("const transferFingerprint =");
  const end = client.indexOf("recipientConfirmButton.disabled = true", start);
  assert.ok(start >= 0 && end > start, "wallet transfer request setup must exist");
  const setup = client.slice(start, end);
  assert.match(setup, /if \(!pendingWalletTransfer \|\| pendingWalletTransfer\.fingerprint !== transferFingerprint\)/);
  assert.match(setup, /const requestKey = pendingWalletTransfer\.requestKey/);
  const transferStart = client.indexOf("const {data, error} = await supabase.rpc('transfer_takiya_cash_demo'");
  const transferEnd = client.indexOf("//", transferStart);
  const handler = client.slice(transferStart, transferEnd > transferStart ? transferEnd : transferStart + 2400);
  assert.match(handler, /pendingWalletTransfer = null/);
  assert.ok(handler.indexOf("pendingWalletTransfer = null") < handler.indexOf("} catch (error)"));
  assert.match(handler, /if \(transferRequestId !== walletTransferRequestId \|\| currentUser\?\.id !== transferUserId\) return/);
});

test("account switch invalidates pending wallet transfer and conversion request keys", () => {
  const start = client.indexOf("function updateAccount(user)");
  const end = client.indexOf("// COMMUNITY:", start);
  assert.ok(start >= 0 && end > start, "account transition handler must exist");
  const handler = client.slice(start, end);
  assert.match(handler, /walletTransferRequestId \+= 1/);
  assert.match(handler, /pendingWalletTransfer = null/);
  assert.match(handler, /pendingRewardConversion = null/);
  assert.match(handler, /recipientSearchRequestId \+= 1/);
});


test("profile update generations invalidate stale requests and protect the current account save lock", () => {
  assert.match(client, /let profileUpdateRequestId = 0/);
  const accountStart = client.indexOf("function updateAccount(user)");
  const accountEnd = client.indexOf("// KEYBOARD SUBMISSION", accountStart);
  assert.ok(accountStart >= 0 && accountEnd > accountStart, "account transition handler must exist");
  const accountHandler = client.slice(accountStart, accountEnd);
  assert.match(accountHandler, /profileUpdateRequestId \+= 1/);
  assert.match(accountHandler, /if \(profileButton\) profileButton\.disabled = false/);

  const start = client.indexOf("// UPDATE PROFILE");
  const end = client.indexOf("// LOGOUT", start);
  assert.ok(start >= 0 && end > start, "profile update handler must exist");
  const handler = client.slice(start, end);
  assert.match(handler, /const requestId = \+\+profileUpdateRequestId/);
  assert.match(handler, /requestId !== profileUpdateRequestId \|\| currentUser\?\.id !== ownerId/);
  assert.match(handler, /if \(requestId === profileUpdateRequestId && currentUser\?\.id === ownerId\) \{/);
  assert.match(handler, /saveProfileButton\.disabled = false/);
  assert.match(handler, /if \(saveProfileButton\.disabled\) return/);
  assert.ok(handler.indexOf("if (saveProfileButton.disabled) return") < handler.indexOf("const requestId = ++profileUpdateRequestId"),
    "a duplicate click must not invalidate the request already holding the save lock");
});
