# Threat Model

## Project Overview

"HMM Check" (hmm-spielberechtigung) is a small read-only informational web app
that helps users check player eligibility ("Spielberechtigung") for the Hamburg
team chess championship (HMM) against the published ranking lists of the
Hamburger Schachverband. Stack: Node.js + Express 5 backend (`server/`),
React 19 + Vite frontend (`src/`), TypeScript, Zod for input validation,
Cheerio for HTML scraping. There is no database, no authentication, no user
accounts, and no persisted user data. All data originates from the public
federation website (hamburger-schachverband.de) plus a bundled seed JSON for
the 2026 season.

## Assets

- **Availability of the service** -- the app's only real asset. There are no
  user secrets, credentials, PII stores, payment data, or application signing
  keys. The bundled ranking data is public information.
- **Server outbound request capacity** -- the backend makes outbound HTTP
  requests to the federation site; this capacity can be abused for
  amplification/DoS.

## Trust Boundaries

- **Browser to Express API** -- all client requests cross this boundary. All
  endpoints are public (no auth by design). Inputs are validated with Zod and
  allowlists (club codes, leagues, season range 2000-2100).
- **Express to federation website** -- the server fetches and parses remote
  HTML. The remote host is a fixed constant; only query parameters derived from
  validated/allowlisted values are appended. The remote response is untrusted
  input to the Cheerio parser.
- **No server/database boundary** -- there is no database.

## Scan Anchors

- Production entry points: `server/index.ts` (Express routes:
  `/api/health`, `/api/clubs`, `/api/data/status`, `/api/data/teams`,
  `/api/data/refresh`, `/api/check`).
- Outbound/SSRF-relevant code: `server/scraper.ts` (`fetchRankingData`,
  `getRankingSourceUrl`), `server/team-appearances.ts` (`getTeamResultsUrl`,
  `fetchTeamAppearances`). Remote host is a hardcoded constant; season is a
  validated integer; team/league/division map through allowlists; query values
  are URL-encoded via `URLSearchParams`. No user-controlled host/scheme.
- Business logic: `server/eligibility.ts` (pure rule evaluation, no side
  effects).
- Frontend: `src/App.tsx`. Uses React (auto-escaping); no
  `dangerouslySetInnerHTML`. External links use server-constructed URLs pointing
  at the fixed federation host with `rel="noreferrer"`.
- Dev-only: Vite middleware runs only when `NODE_ENV !== production`
  (`server/index.ts` lines 223-229). `tests/` are not production-reachable.

## Threat Categories

### Denial of Service

Every endpoint is unauthenticated and there is no rate limiting. `/api/check`
triggers outbound-request fan-out (one fetch per club team) and `/api/data/refresh`
triggers a fresh outbound fetch per season. An unauthenticated client could spam
these to amplify load against the server and the federation site. Impact is
bounded (fixed remote host, request timeouts of 2.5s/12s, per-season single-flight
refresh promise, ~101 possible season cache entries), so this is low severity, but
rate limiting / basic abuse protection is the main hardening opportunity. Request
body size is already capped (`express.json({ limit: '20kb' })`).

### Tampering / Injection

No SQL, shell, or template sinks. Inputs are validated with Zod and allowlists.
Remote HTML is parsed with Cheerio into typed data; parsed strings (player names,
divisions) are rendered through React and are auto-escaped. No injection path
identified.

### Information Disclosure

No secrets, credentials, or PII are handled or logged. Error messages are
user-facing German strings without stack traces. No disclosure concern.

### Spoofing / Elevation of Privilege

There are no roles, no authentication, and no privileged actions. All data is
public and read-only (aside from in-memory cache refresh). No access-control
model to violate.
