# Velvet Noir

A 3D multiplayer social casino with a film-noir look. Nine games share one casino floor: Teen Patti, Texas Hold'em, Blackjack, European Roulette, Vintage Slots, Baccarat, Noir Dice, Crimson Hi-Lo, and the Daily Lucky Wheel. Around them are a jazz stage, a bar, missions, VIP tiers and cosmetics.

Velvet Chips are **play money**. You can't cash them out or withdraw them. Earned Velvet Cash unlocks Collector Packs (bonus chips, VIP passes and cosmetics) with zero real-money purchases anywhere.

## Architecture

```
apps/
  web/              Next.js client: Three.js floor, HUD, modals; "Solo House" offline mode
  server/           Authoritative Express + Socket.io game server
packages/
  shared-events/    Typed client <-> server event contracts, catalogs (jazz acts, store bundles)
  game-engines/     Pure, provably-fair game logic (poker, teen patti, blackjack, roulette, slots, baccarat, dice, wheel, hi-lo)
  db/               Drizzle schema + EconomyRepository (PostgreSQL or in-memory), progression rules, account security
  shared-protocol/  Protobuf wire schema
infrastructure/docker/  Local PostgreSQL + Redis (docker compose)
```

- **The server is authoritative.** Clients send intents such as `join_lobby`, `place_bet` and `slot_spin`. The server validates each one, runs the engines and broadcasts per-player views, so hidden cards and seeds never leak to other players.
- **State lives in two places.** The `StateStore` (Redis, or memory if Redis isn't configured) holds live wallets, lobbies and provably-fair seed commitments. The `EconomyRepository` (PostgreSQL) is the durable record: accounts, bankroll ledger, XP, missions, cosmetics, VIP passes, daily-wheel state and **session-token hashes**.
- **Sessions survive restarts.** Each player's session token is stored only as a SHA-256 hash. After a restart, a `join_lobby` for an existing `playerId` must present that player's token, or the server rejects it with `INVALID_SESSION`.
- **Solo House** is the browser-only offline casino. It uses the same engines and the same jazz lineup as the server, so the client works even when the server is down.

## Local development

Requirements: Node 22+ and pnpm 10 (`corepack enable`).

```bash
pnpm install

# Optional: real persistence (PostgreSQL + Redis). On a fresh volume the schema is applied automatically.
docker compose -f infrastructure/docker/docker-compose.yml up -d
export DATABASE_URL=postgresql://velvet:velvet_noir_dev@localhost:5432/velvet_noir
export REDIS_URL=redis://localhost:6379

pnpm dev:server   # game server on http://localhost:4000 (memory fallback without DATABASE_URL / REDIS_URL)
pnpm dev:web      # web client on http://localhost:3000 (NEXT_PUBLIC_SERVER_URL defaults to :4000)
```

If the server isn't running, choose **Play Solo House (Offline)** at the lobby gate to play entirely in the browser.

To apply database migrations to an existing database, run the files in order:

```bash
for f in packages/db/drizzle/*.sql; do psql "$DATABASE_URL" -f "$f"; done
```

## Tests

```bash
pnpm -r typecheck     # every workspace
pnpm -r test          # vitest in every workspace
pnpm --filter @velvet-noir/server test   # server only (integration tests use real socket.io clients)
pnpm build            # production build of the web client
pnpm --filter @velvet-noir/web smoke     # browser smoke test, after a build
```

The smoke test (`apps/web/scripts/smoke-cards.mjs`) starts the built client, deals Hold'em, Teen Patti, Blackjack and Baccarat in the Solo House at desktop and phone size, and fails if any 3D card is not at rest on its spot or the page throws. Playwright is not a repo dependency: install it or set `PLAYWRIGHT_PATH`. `SMOKE_SHOTS=<dir>` keeps screenshots and `SMOKE_URL` targets a running server. Card positions are read through a probe that exists only when the address has `?smoke`; it reports no ranks, suits or owners.

CI (`.github/workflows/ci.yml`) runs install, typecheck, test and build on every push and pull request.

## HTTP API (server)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | none | Liveness, store kinds, `persistent` flag |
| GET | `/api/lobbies`, `/api/rooms`, `/api/leaderboard` | none | Public lobby / tier / leaderboard data |
| GET | `/api/economy/:playerId` | session | Player wallet, XP, missions |
| POST | `/api/economy/:playerId/reload` | session | House Reload for a busted player |
| POST | `/api/account/link` | session | Link a handle and PIN. Returns a one-time recovery code |
| POST | `/api/account/recover` | none (rate limited: 5 per 60s per IP and per handle) | Recover with handle + PIN or a recovery code. Rotates the session token |
| POST | `/api/account/delete` | session | Body `confirm: "DELETE"`. Erases the player and their purchase history (chat moderation reports are kept anonymised for safety). `409` while seated |
| POST | `/api/store/checkout` | session | `{ bundleId, requestId }` — deducts virtual Velvet Cash (`N$`) atomically and grants the Collector Pack |

"Session" means the player's token from `lobby_state.sessionToken`. Send it in the `x-session-token` header, or as `sessionToken` in the query string or JSON body.

## Deployment

The server deploys to Render through `render.yaml` (health check `/health`). The web client deploys to Vercel with its root directory set to `apps/web`.

| Variable | Where | Default | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SERVER_URL` | web | `http://localhost:4000` | Public URL of the game server. Also the only extra origin in the CSP `connect-src` (http(s) + ws(s)) |
| `PORT` / `HOST` | server | `4000` / `0.0.0.0` | |
| `CORS_ORIGIN` | server | `http://localhost:3000` | Comma-separated allowed origins, or `*` for any |
| `DATABASE_URL` | server | unset (memory) | PostgreSQL. **Required in production.** |
| `REDIS_URL` | server | unset (memory) | Live wallets, lobbies and seed commitments survive a restart. Run **one** server instance: tables and hands in play live in that process |
| `STRICT_PERSISTENCE` | server | `0` | When `1`, startup fails unless PostgreSQL is reachable |
| `NODE_ENV` | server | | When `production` without durable persistence, the server logs a prominent warning |
| `TRUST_PROXY` | server | `1` in production | Proxy hops trusted for client IPs (rate limits). `0` / `false` = zero hops, even in production; `true` = 1; anything else fails startup |
| `VELVET_NOIR_BOTS` | server | `on` | `off` disables the House Regular NPCs |

#### Collector Packs & Velvet Cash (`N$`)

- Velvet Noir uses zero real money. Players earn virtual **Velvet Cash (`N$`)** from winning hands/rounds, claiming missions, leveling up, and spinning the Daily Lucky Wheel, then spend it in the Cashier to unlock Collector Packs.
- Each unlock is checked, deducted, and recorded in PostgreSQL (`users.cash_balance` + `store_purchases` + ledger) before mirroring bonus Velvet Chips into the hot wallet via an atomic Lua script on Redis (`StateStore.applyWalletOps`). Retries with the same `requestId` are idempotent and never double-charge or double-grant.
