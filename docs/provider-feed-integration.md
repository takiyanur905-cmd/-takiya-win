# Sports and tournament provider integration

This document describes the live-feed adapters already deployed by Takiya Win. They intentionally show an unconfigured/unavailable state until an approved provider is supplied. They do not generate sample fixtures or pretend that static data is live.

## Render environment variables

Configure these as **server-side secrets** in the Render service environment. Never add provider tokens to browser JavaScript, HTML, Git commits, or screenshots.

| Feature | Required variables |
| --- | --- |
| Live Sports | `LIVE_SPORTS_FEED_URL`, `LIVE_SPORTS_FEED_TOKEN` |
| Tournament | `TOURNAMENT_FEED_URL`, `TOURNAMENT_FEED_TOKEN` |

Both URLs must use HTTPS. Tokens are sent as an HTTP Bearer token from the server. Requests time out after 8 seconds. Responses are not cached by the application. Only GET/HEAD are accepted by the public application endpoints.

## Live Sports provider response

The provider must return either a JSON array or an object containing an `events` array. Each usable event needs:

- `id`: stable provider event identifier
- `sport`: sport name
- `competition`: league or competition
- `home`: home participant
- `away`: away participant
- `status`: provider status text

Optional fields: `score` (text) and `startTime` (valid date/time string).

Example shape (illustrative schema only; not a real match):

```json
{
  "events": [{
    "id": "provider-event-id",
    "sport": "Football",
    "competition": "League name",
    "home": "Home team",
    "away": "Away team",
    "status": "Live",
    "score": "1-0",
    "startTime": "2026-12-18T14:00:00Z"
  }]
}
```

## Tournament provider response

The provider must return either a JSON array or an object containing an `events` array. Each usable event needs:

- `id`: stable provider event identifier
- `title`: tournament name
- `game`: game or sport name
- `status`: exactly `ongoing`, `upcoming`, or `completed`

Optional fields: `startTime`, `endTime` (valid date/time strings), `description`, and `result`. The application deliberately strips `result` unless status is `completed`.

Example shape (illustrative schema only; not a real tournament):

```json
{
  "events": [{
    "id": "provider-tournament-id",
    "title": "Open Championship",
    "game": "Quick Challenge",
    "status": "upcoming",
    "startTime": "2026-12-18T14:00:00Z",
    "description": "Provider-published event description"
  }]
}
```

## Before connecting a provider

1. Obtain written approval and official API documentation from the provider.
2. Confirm permitted display/redistribution rights for event names, scores, logos, and schedules.
3. Confirm rate limits, pagination, timezone semantics, status vocabulary, and whether scores are authoritative.
4. Test the provider response against the schemas above in a staging environment.
5. Add the two environment variables for the relevant feed in Render, then redeploy and verify the public endpoint.
6. Rotate the token immediately if it is exposed. Do not paste secrets into ChatGPT or GitHub.

The adapter currently accepts up to 100 events per response and drops malformed records. It does not implement provider-specific pagination or transform proprietary response formats. If the official API differs from these schemas, add a documented server-side adapter and tests rather than changing the browser to call the provider directly.

## Remaining external dependencies

- Live Sports and Tournament require approved provider URLs and tokens.
- Live Casino and Casino Games require the provider's approved launch API/SDK, game identifiers, and permitted domains. A provider name in the catalog does not mean its games can launch.
- Business payments are limited to the requested bKash, Nagad, and Rocket methods. Their Send Money, Cash Out, and Payment actions remain unavailable until the respective official merchant API contracts, approved credentials, callback/signature rules, and a reviewed real-money ledger design are in place. Do not create demo transactions or automatically credit a wallet.
- JILI is a game-provider catalog entry only at this stage; no JILI operator launch API or wallet deposit/withdrawal integration is configured.


## JILI Games provider onboarding

JILI is a **game provider**, not a payment provider. Its public catalog is available at <https://jiligames.com/games>. That catalog is for product discovery only; public "Play Now" links are not operator API documentation and must not be copied as Takiya Win launch URLs.

Before enabling JILI:
1. Obtain an operator/partner account and written approval for the intended market and distribution model.
2. Request the current official integration package: API documentation, operator/agent identifier, credentials, game-list endpoint, launch-session endpoint, callback/webhook contract, wallet debit/credit rules, signature verification, IP allowlist, and sandbox access.
3. Confirm permitted game artwork/title redistribution and the market/licensing requirements for Bangladesh before displaying or launching titles.
4. Map the provider's wallet and settlement callbacks to a reviewed server-side ledger. Never expose JILI secrets in the browser or accept client-reported balances/wins.
5. Add a dedicated server-side adapter only after the actual API contract is received; test signature failures, duplicate callbacks, retries, insufficient balance, session expiry, and rollback before production.

A SiGMA Asia 2024 event-guide PDF lists `jili-service@jiligames.com` as a JILI Games contact. Treat this as a lead, not a verified current API onboarding address; confirm the contact through the official JILI domain before sending business or identity documents. No JILI operator account, API credentials, or official API documentation have been supplied to this repository, so the current JILI entry remains catalog-only and non-launchable.
