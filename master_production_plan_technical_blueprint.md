# PROJECT VELVET NOIR: Master Production & Studio Engineering Blueprint
### (2.5D Walkable Social Casino RPG — Isometric Floor + First-Person Table Camera)

**Document Version:** 3.0.0-PRODUCTION  
**Visual & Camera Architecture:** 2.5D Hybrid (HD-2D Isometric Casino Floor $\rightarrow$ Seamless Transition to First-Person 2.5D Tactile Table Camera)  
**Lobby Architecture:** Dual-Lobby Ecosystem (Capacity-Capped Public Casino Shards with Sideline Spectating + Host-Pass Private Friends Lobbies)  
**Target Platforms:**  
* **Primary Launch (Phase 1–4):** Windows & macOS Native Desktop (Steam via Tauri v2) + Instant-Play Web Client (WebGL2 / WebGPU) from a single unified codebase  
* **Secondary Expansion (Phase 5):** iOS & Android Native Mobile Wrappers  
**Regulatory Classification:** Closed-Loop Online Social Game & Virtual World RPG (Zero Real-Money Payouts, Zero Cash-Out)  
**Compliance Standard:** India PROGA 2025 & Online Gaming Rules 2026, Steam Publishing Guidelines, Apple App Store Guideline 5.3, Google Play Simulated Gambling Policy  

---

## 1. Executive Vision & Core Game Loop

**Project Velvet Noir** is a stylized 2.5D multiplayer social casino RPG where players customize an avatar, walk around a bustling multi-floor retro-noir casino, socialize via spatial proximity voice/chat, spectate high-stakes public tables from behind velvet ropes, or host private game nights with friends.

When a player walks up to an open chair at a **Teen Patti, Texas Hold'em, Blackjack, or Roulette** table and sits down, the camera executes a smooth $600\text{ ms}$ cinematic transition from the **HD-2D Isometric Casino Floor View** directly into a **First-Person 2.5D Tactile Table Camera**. In this view, players control expressive pixel-art cuffed hands—peeling card corners, tossing clay chips, swirling champagne flutes, flicking dice, and reading opponents across the felt.

### 1.1 The Two-Camera 2.5D Hybrid Architecture
1. **Mode A — HD-2D Isometric Casino Floor (Exploration & Spectating):**
   * Top-down $30^\circ$ isometric projection rendered on a 3D GPU plane using custom normal-mapped pixel/vector sprites, dynamic point lighting, neon floor reflections, and atmospheric volumetric smoke.
   * Players see other avatars walking between tables, standing at the bar, cheering behind the velvet spectator ropes, or riding the glass VIP elevator.
2. **Mode B — First-Person 2.5D Tactile Table Camera (Seated Gameplay):**
   * Triggered automatically when sitting at a table or slot machine.
   * Renders the player's own customizable hands, cuffs, watch, and rings in the foreground ("Monte Carlo '89" high-craft pixel art blended with "Crimson Void" stipple-noir shaders), while seated opponents appear around the table perimeter with live emote animations or optional 16-bit pixelated webcam feeds.

### 1.2 The Dual-Lobby Ecosystem
* **1. Public Casino Lobby (Social Shards with Table Caps & Sideline Spectating):**
  * Each public casino floor shard holds up to $25\text{--}30$ players and features a fixed number of physical tables (e.g., $5$ Teen Patti tables, $3$ Texas Hold'em tables, $2$ Blackjack tables, $1$ Roulette wheel, and $6$ Vintage Slot machines).
  * If all $5$ Teen Patti tables are full ($25/25$ seats occupied), incoming players have three seamless choices:
    1. **Sideline Spectating ("Railbirding"):** Walk up to the velvet rope around any active table to watch the live pot, see public board cards, hear table banter, and trigger crowd reactions.
    2. **Reserve Next Seat Queue:** Click **"Queue for Table"** to claim a virtual pager; the player can roam the bar or spin slots and is automatically called when a seat opens.
    3. **Instant Shard Hop:** Click **"Find Open Seat Now"** to take the elevator to a parallel public lobby shard that currently has an open Teen Patti chair.
* **2. Private Friends Lobby (Freemium Trial + Paid VIP Host Pass):**
  * A dedicated, password/invite-link private casino lounge exclusively for a player and their invited friends.
  * **Freemium Hook:** Every player receives **$2$ Free Private Lobby Passes per week** ($60\text{ minutes}$ per session) so friend groups can immediately test and play together for free on Day 1.
  * **Paid Monetization ("VIP Club Host Pass"):** Only **one friend** in the group (the Host) needs an active **VIP Host Pass** (monthly subscription or one-time pack) to unlock **unlimited private lobby duration**, custom game rules (*Muflis*, *AK47*, *999*, custom blind timers, infinite free chip resets), and custom lounge music/themes for their entire friend group.

### 1.3 Regulatory Firewall (100% Legal Closed-Loop Architecture)
To ensure complete legality in India (under *The Promotion and Regulation of Online Gaming Act, 2025*) and avoid gambling license requirements in the US, UK, Canada, and Steam:
* **Zero Real-Money Value:** In-game chips ("Velvet Chips") are strictly closed-loop progression points. They can never be withdrawn, redeemed for cash/vouchers, or transferred peer-to-peer.
* **No Chip-Selling Required in Private Rooms:** In Private Friends Lobbies, the Host can configure starting chip stacks freely at zero cost.
* **100% Cosmetic & SaaS Revenue:** All monetization derives from **Private Lobby Host Passes**, **Avatar Wardrobe & First-Person Hand Cosmetics** (watches, rings, sleeves, custom card decks), and **Seasonal Prestige Battle Passes**.

---

## 2. Art Direction, Camera Pipeline & Audio Engineering

### 2.1 Visual Pillars (Based on Reference Aesthetics)
1. **Pillar 1 — "Monte Carlo '89" High-Craft Pixel Art:**
   * Rich emerald green (`#0A4D3C`) and deep burgundy (`#5E121D`) wool felt textures with gold-leaf table lettering.
   * Expressive first-person hand rigs (`640x360` base virtual canvas upscaled cleanly with nearest-neighbor pixel shaders) featuring crisp white shirt cuffs, dark tailored suit sleeves, gold cufflinks, animated champagne flutes with rising bubble particles, tumbling ivory dice, and curling translucent smoke trails.
2. **Pillar 2 — "Crimson Void" Editorial Stipple Noir:**
   * Pitch-black obsidian backgrounds (`#070709`), high-contrast vermilion red (`#E62E25`) and bone-white (`#F4F0EA`) highlights, and procedural GLSL stipple-noise dithering shaders applied during high-tension moments (All-In showdowns, Teen Patti Blind streaks, and VIP Penthouse transitions).

### 2.2 The 2.5D Hybrid Rendering Pipeline
Built using **PixiJS v8 (WebGL2/WebGPU)** with custom GLSL fragment shaders (or **Three.js Orthographic/Perspective hybrid planes**) wrapped inside a React + TypeScript UI shell:
* **Isometric World Layer:**
  * Tile size: $64 \times 32\text{ px}$ isometric diamond grid with $Y$-axis depth sorting ($z = y_{\text{foot}} + x_{\text{offset}} \times 10^{-4}$).
  * Normal-map sprite sheets allow real-time 2D point lights (chandeliers, neon signs, green banker lamps over card tables) to cast realistic directional highlights on walking characters and furniture.
* **Camera Transition State Machine (`FLOOR_ISO` $\leftrightarrow$ `TABLE_FP`):**
  * When a player clicks an open chair and reaches its interaction coordinate:
    1. Avatar plays a $300\text{ ms}$ `Sit_Down` sprite animation.
    2. Isometric camera executes a cubic-bezier zoom toward the table center ($t = 500\text{ ms}$) while a vignette iris shader cross-fades into the **First-Person Table Stage**.
    3. The First-Person HUD slides up from the bottom edge, initializing the player's cuffed left and right hands over the felt.

### 2.3 Modular "Paper-Doll" Avatar & First-Person Hand Pipeline
Every cosmetic item exists in two synchronized sprite layers so customization shines both while walking and while playing cards:

| Cosmetic Slot | Isometric Casino Floor View (`64x96 px` 8-Dir Rig) | First-Person Table View (`320x240 px` Hand Rig) |
| :--- | :--- | :--- |
| **Suit / Jacket** | Full torso jacket, lapels, and walking/sitting animations | Tailored sleeve fabric, pinstripe texture, and French cuff style |
| **Wristwear** | Subtle gold/silver pixel glint on wrist during idle emotes | High-detail vintage chronograph, gold dress watch, or bracelet on left wrist |
| **Jewelry / Rings** | Visible on character profile inspect card | Signet ring, ruby pinky ring, or metallic cufflinks rendered on fingers/cuffs |
| **Table Prop** | Held in hand while walking/standing at the bar | Interactive table prop next to chip stack (champagne flute, espresso cup, vintage lighter, lucky coin) |

### 2.4 Spatial Audio & Proximity Voice Architecture
* **Dynamic Acoustic Zones (LiveKit WebRTC SFU):**
  * **Floor Roaming Mode:** Distance-based stereo panning and volume attenuation using an inverse-square falloff curve:
    $$G(d) = \text{clamp}\left(1 - \left(\frac{d - d_{\text{min}}}{d_{\text{max}} - d_{\text{min}}}\right)^2, 0, 1\right)$$
    where $d_{\text{min}} = 1.5\text{ tiles}$ and $d_{\text{max}} = 8.0\text{ tiles}$.
  * **Seated Table Audio Bubble:** Sitting at a table places the player into an isolated acoustic mixer channel: fellow seated players are heard at $100\%$ clarity (stereo-panned by seat position), sideline spectators behind the velvet rope are attenuated to $30\%$ volume (with a toggle to mute spectators completely), and background casino floor chatter ducks to $15\%$.
* **Tactile Foley Sound Engine (Howler.js / WebAudio API):**
  * Pitch-randomized ($\pm 4\%$) layered foley samples for clay chip clatter, crisp linen card snaps, velvet card slides, ice clinking in glasses, and retro mechanical slot reels.

---

## 3. Dual-Lobby Mechanics, Spectating & AI Seat-Warmers

### 3.1 Public Lobby Sharding & Table Capacity Rules
Each Public Casino Floor instance ("Shard") is designed to feel cozy and lively rather than empty or overcrowded:
* **Shard Soft Cap:** $25$ concurrent human players (Hard Cap: $30$ to allow friends to join via party invite).
* **Floor 1 Table Layout (The Velvet Parlor):**
  * **Teen Patti Pit:** $5\text{ tables} \times 5\text{ seats} = 25\text{ total seats}$
  * **Texas Hold'em Pit:** $3\text{ tables} \times 6\text{ seats} = 18\text{ total seats}$
  * **Blackjack Pit:** $2\text{ tables} \times 5\text{ seats} = 10\text{ total seats}$
  * **Roulette Lounge:** $1\text{ table} \times 8\text{ active bettors}$
  * **Arcade Wall:** $6\text{ Vintage Slot Machines}$

### 3.2 Sideline Spectating ("Railbirding") & Anti-Ghosting Security
When all seats at a table are occupied, players can walk up to the **Velvet Spectator Rope** surrounding the table:
* **Visual Experience:** Up to $8$ spectators snap into designated standing nodes around the rope. Clicking **"Watch Table"** switches the spectator into a **Spectator Table Camera** showing the felt, pot size, community cards, and player avatars/reactions.
* **Strict Anti-Cheat "Fog of War" (Zero Ghosting):**
  * Even if a spectator is on a third-party Discord call with a seated friend, **the server never transmits unrevealed hole cards to spectator sockets**.
  * Spectators only see `CARD_BACK` states during live betting and only see face-up cards if a hand legally reaches a public Showdown.
  * In Teen Patti **Sideshow** (private two-player card comparison), spectators only see the animation of the two players comparing cards and who folded—never the actual card ranks.
* **Spectator Interactions:** Spectators can toss non-disruptive reactions (applause, gasps, clinking glasses) that appear around the outer rim of the table without blocking the active players' cards or buttons.

### 3.3 Smart Queueing & Shard Hopping
To ensure no player ever rage-quits when all $5$ Teen Patti tables are full:
1. **Reserve Next Seat (Virtual Pager):** Clicking a full table lets the player join that table's FIFO waitlist. A persistent mini-banner stays at the top of their screen while they explore the casino or play slots. When a seat opens, they get a $20\text{ second}$ prompt: *"Seat 3 is open at Table #2 — Teleport & Sit?"*
2. **Instant Open-Seat Matchmaker:** Clicking **"Quick Seat: Teen Patti"** at the casino reception desk queries the **Lobby Directory Service** and seamlessly transfers the player via the casino elevator to a public shard that has an open chair right now.

### 3.4 "Never-Dead Lobby" AI Seat-Warmer Bots ("House Regulars")
To solve the cold-start multiplayer problem at 3:00 AM or during initial launch:
* **Named Casino Regulars:** Each public shard features $6\text{--}8$ stylized NPC characters (e.g., *Vikram the Jeweler*, *Madame Clara*, *Slick Danny*) with distinct outfits and play personalities (Tight-Aggressive, Loose-Bluffer, Cautious).
* **Dynamic Seat-Warming Behavior:**
  * When idle, House Regulars lounge at the bar, sip drinks, or stroll between pits so the floor looks alive.
  * If a human player sits at an empty table and no other human joins within $6\text{ seconds}$, $2$ House Regulars walk over from the bar, sit down, and deal in immediately.
* **Graceful Human Handoff:** The moment a real human player walks up and clicks **"Join Table"** (or queues for a seat), a House Regular finishes the current hand, plays a polite tip-of-the-hat emote (*"Time to refresh my drink, good luck!"*), stands up, and walks back to the bar to yield the seat to the human player.
* **Clear Bot Labeling:** House Regulars carry a subtle brass `[HOUSE REGULAR]` lapel badge so players always know whether they are outplaying an AI regular or a human opponent.

### 3.5 Private Friends Lobby Architecture
* **Creation Flow:** From the Main Menu or Reception Desk, a player clicks **"Open Private Club Lounge"**, chooses a game preset or full floor access, and gets a 6-character Room Code + instant shareable URL (`velvetnoir.gg/club/VN-8492`).
* **Host Controls:**
  * Customize game variant per table (Classic Teen Patti, *Muflis*, *AK47*, *999*, *Hukam*, No-Limit Hold'em, Pot-Limit Omaha, Blackjack).
  * Set custom starting point stacks, blind levels, turn clock ($15\text{s} / 30\text{s} / 60\text{s}$), and toggle AI Seat-Warmers on or off.
  * Export a clean **Session Scoreboard Card** (showing net points won/lost, MVP awards, and biggest bluffs) at the end of the night.

---

## 4. System Architecture, Tech Stack & Scalable Backend

### 4.1 Unified Cross-Platform Stack

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   UNIFIED CLIENT (Web + Steam PC + Mobile)                 │
│  • Rendering: PixiJS v8 (WebGL2/WebGPU) + Custom GLSL Noir/Pixel Shaders   │
│  • UI & State: React 19 + TypeScript + Zustand (60–120 FPS Zero-GC Loop)   │
│  • Desktop Packaging: Tauri v2 (Rust Native Shell + Steamworks SDK)        │
│  • Mobile Packaging (Phase 5): Capacitor / React Native WebGL Bridge       │
└───────────────────┬────────────────────────────────────────┬───────────────┘
                    │ Binary Protobuf over WSS               │ WebRTC (DTLS/SRTP)
                    ▼                                        ▼
┌───────────────────────────────────────────┐  ┌─────────────────────────────┐
│     EDGE GATEWAY & MATCHMAKER (Envoy)     │  │  LIVEKIT SFU MEDIA CLUSTER  │
│  • Consistent Hashing by `shard_id`       │  │  • Spatial Proximity Audio  │
│  • DDoS Protection & JWT Validation       │  │  • 16-Bit Pixel Webcam Pipe │
└───────────────────┬───────────────────────┘  └─────────────────────────────┘
                    │
                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│            AUTHORITATIVE GAME SERVER CLUSTER (Go / Node.js Actors)         │
│  • Shard Actor: Isometric 20Hz Position Sync, AOI Filtering, Bot AI Director│
│  • Table Actor: Isolated FSM per Table (Teen Patti, Hold'em, Blackjack)    │
│  • Cryptographic Dealer: CSPRNG + HMAC-SHA512 Commit-Reveal Shuffle Engine │
└───────────────────┬────────────────────────────────────────┬───────────────┘
                    │ Sub-ms State Snapshots                 │ Async Event Bus
                    ▼                                        ▼
┌───────────────────────────────────────────┐  ┌─────────────────────────────┐
│       REDIS 7 CLUSTER (In-Memory AOF)     │  │   POSTGRESQL 16 + PRISMA    │
│  • Active Table FSM State & Turn Timers   │  │  • User Profiles & Wardrobe │
│  • Shard Occupancy & Seat Queue Locks     │  │  • Hand History & Missions  │
└───────────────────────────────────────────┘  └─────────────────────────────┘
```

### 4.2 Authoritative Server Actor Design
* **Zero Client Trust:** The client never computes card deals, chip totals, or movement validity. It only sends intent packets (`REQ_MOVE_TO`, `REQ_SIT_AT_SEAT`, `REQ_TABLE_ACTION`) and renders server snapshots.
* **Dual Tick-Rate Optimization:**
  1. **Isometric Floor Movement Tick ($20\text{ Hz}$ / every $50\text{ ms}$):** Broadcasts compact $12\text{-byte}$ delta position updates (`player_id`, `x`, `y`, `dir`, `anim_state`) filtered by Area of Interest (AOI) within the current shard.
  2. **Table Action Event Loop (Event-Driven, $<15\text{ ms}$ latency):** Card deals, bets, folds, and showdowns bypass the movement tick and execute immediately as atomic state transitions locked in Redis.

### 4.3 Provably Fair Cryptographic RNG ($\text{HMAC-SHA512}$)
To guarantee that every shuffle, dice roll, and roulette spin is mathematically verifiable and impossible to manipulate:
1. Before each hand, the server generates a $256\text{-bit}$ secret `server_seed` via OS hardware entropy (`/dev/urandom`) and broadcasts its commitment hash to the table:
   $$C = \text{SHA256}(\text{server\_seed})$$
2. Each seated client contributes a `client_seed` string, concatenated in seat order:
   $$S_{\text{clients}} = s_1 \parallel s_2 \parallel \dots \parallel s_n$$
3. For a $52\text{-card}$ deck and hand number `nonce`, the server computes a deterministic digest stream:
   $$D_i = \text{HMAC-SHA512}(\text{server\_seed}, S_{\text{clients}} \parallel \text{nonce} \parallel i)$$
4. Bytes from $D_i$ drive an unbiased **Fisher-Yates permutation** (using rejection sampling on values $\ge 256 - (256 \bmod k)$ to eliminate modulo bias).
5. Once the hand concludes, the unhashed `server_seed` is revealed in the hand log so any player can click **"Verify Fairness"** to confirm the deck order was locked before the first card was dealt.

---

## 5. Game Engines, Rules & Mathematical Specifications

### 5.1 Teen Patti Engine (Classic + Regional Variations)
* **5-Seat Authoritative State Machine:** `IDLE` $\rightarrow$ `BOOT_COLLECTION` $\rightarrow$ `DEAL_3_CARDS` $\rightarrow$ `BETTING_LOOP` $\rightarrow$ `SIDESHOW_PENDING` $\rightarrow$ `SHOWDOWN` $\rightarrow$ `POT_SETTLEMENT`.
* **Dynamic Blind vs. Seen Pot Math:**
  * Let the current stake unit be $B_t$.
  * A **Blind** player (whose cards have never been transmitted to their client socket) bets $B_t$ (Call) or $2 B_t$ (Raise).
  * A **Seen** player (who triggered the interactive corner-peel mechanic, causing the server to mark `is_seen = true` and transmit their 3 hole cards) must bet $2 B_t$ (Chaal) or $4 B_t$ (Raise) when acting after a Blind player, or $B_t$ (Chaal) / $2 B_t$ (Raise) if the preceding player was also Seen.
* **Hand Ranking Evaluation ($O(1)$ Lookup Table):**
  1. **Trail / Trio** (Three of a Kind, $\text{A-A-A}$ highest)
  2. **Pure Sequence** (Straight Flush, $\text{A-K-Q}$ highest, $\text{A-2-3}$ second highest)
  3. **Sequence** (Straight)
  4. **Color** (Flush)
  5. **Pair** (Two of a Kind)
  6. **High Card**
* **Built-In Variation Modes (For VIP Floors & Private Lobbies):**
  * **Muflis (Lowball):** Hand rankings are inverted; lowest high-card hand wins.
  * **AK47:** All $\text{A}, \text{K}, 4, 7$ cards of every suit act as wild jokers.
  * **999:** Players aim to form a 3-card hand closest in numerical value to $999$ ($\text{A}=1$, $\text{Face}=0$, $9\text{-}9\text{-}9$ is unbeatable).

### 5.2 Texas Hold'em & Pot-Limit Omaha Engine
* **Bitboard 7-Card Hand Evaluator:** Evaluates any 7-card Hold'em hand in $<50\text{ nanoseconds}$ using a precomputed $7462$-equivalence-class lookup table.
* **Multi-Way Side-Pot Splitting Algorithm:**
  * For $N$ all-in and active contributors with sorted total investments $I_1 \le I_2 \le \dots \le I_k$, the server constructs $k$ discrete sub-pots:
    $$P_m = (I_m - I_{m-1}) \times |\{p : \text{investment}(p) \ge I_m\}|$$
  * Each sub-pot $P_m$ is evaluated independently among eligible non-folded contributors, with odd chips awarded in clockwise order starting left of the Dealer button.

### 5.3 Blackjack, Roulette & Vintage Pixel Slots (Phase 3 Expansion)
* **5-Seat Blackjack Pit:** 6-deck shoe, dealer stands on soft $17$, $3:2$ Blackjack payout, Split (up to 3 hands), Double Down, and optional Insurance.
* **European Single-Zero Roulette:** Interactive felt grid where up to $8$ players place color-coded chip stacks simultaneously during a $20\text{ second}$ betting window before the pixel-art wheel and ivory ball animation resolves.
* **Vintage 3-Reel Noir Slots:** Solo mini-game machines lining the casino walls with daily free-spin tokens and cosmetic jackpot tickets.

### 5.4 Closed-Loop Economy & Anti-Inflation Sinks
To prevent play-chip hyperinflation and keep every pot meaningful:
1. **Tiered Floor Buy-In Gates:**
   * **Floor 1 (The Velvet Parlor):** Boots/Blinds $10\text{--}100$ chips (Max table buy-in: $5,000$).
   * **Floor 2 (The Neon Pit):** Boots/Blinds $500\text{--}2,500$ chips (Requires $50,000$ bankroll + Level 10 Reputation Keycard).
   * **Floor 3 (The Crimson Penthouse):** Boots/Blinds $10,000\text{--}100,000$ chips (Requires $1,000,000$ bankroll + High-Roller Keycard).
2. **High-Prestige Chip Sinks:**
   * **Table Service & Social Flexing:** Buying a round of vintage champagne, espresso, or cigars for everyone at the table burns chips in exchange for permanent **Prestige XP** and temporary table-wide XP buffs.
   * **The Velvet Auction House:** Limited-run cosmetic watches, card backs, and cufflinks auctioned for in-game Velvet Chips every weekend—draining billions of excess chips from top players' bankrolls.

---

## 6. Complete Phase-Wise Production Roadmap (Start to End)

This roadmap breaks the entire studio production down into actionable phases—clearly defining **Phase 1 as your Minimum Playable & Testable Game (Vertical Slice)** before scaling into full features, polish, and multi-platform release.

---

### PHASE 0: Pre-Production, Architecture Lock & Art Bible (Weeks 1–3)
**Objective:** Lock the monorepo, networking contracts, visual shaders, and asset specifications before writing gameplay code.

* **Engineering Deliverables:**
  * Initialize Turborepo / pnpm monorepo (`apps/client`, `apps/game-server`, `packages/shared-protocol`, `packages/game-engines`).
  * Define binary **Protocol Buffer (`protobuf`)** schemas for shard movement, table state transitions, and Fog-of-War masked card payloads.
  * Set up local Docker Compose stack (`PostgreSQL 16`, `Redis 7`, `LiveKit Server`).
* **Art & Design Deliverables:**
  * Create the **Shader Sandbox**: Build the GLSL Stipple-Noir dither shader, CRT/pixel upscale filter, and dynamic 2D normal-map lighting test scene.
  * Finalize dimensions for the Isometric Floor Tile Atlas ($64 \times 32\text{ px}$), 8-Directional Avatar Base Sheet ($64 \times 96\text{ px}$), and First-Person Hand Rig ($320 \times 240\text{ px}$).

---

### PHASE 1: The Minimum Playable Game — Vertical Slice MVP (Weeks 4–10)
**Objective:** Build the smallest complete, end-to-end **playable and testable game** that proves the core magic: walking around the casino in 2.5D isometric view, sitting at a table, transitioning into the first-person pixel hand view, and playing real hands of **Teen Patti** and **Texas Hold'em** against friends or AI Seat-Warmer Bots.

#### What Is Required in Phase 1 (Minimum Testable Game Checklist):
1. **1 Compact Isometric Room (*Floor 1: The Velvet Parlor*):**
   * Walkable isometric floor with collision boundaries, a reception desk, a lounge bar, **2 Teen Patti tables (5 seats each)**, and **2 Texas Hold'em tables (6 seats each)**.
2. **Basic Avatar Movement & 4 Starter Presets:**
   * Click-to-move and `WASD` movement synced at $20\text{ Hz}$ across connected players.
   * 4 selectable starter characters with `Idle`, `Walk`, and `Sit_At_Table` animations.
3. **The Seamless 2.5D Camera Transition:**
   * Clicking an open chair walks the avatar to the seat and smoothly transitions from the Isometric Floor Camera into the **First-Person 2.5D Table Camera**.
4. **First-Person Tactile Table View (Core Rig):**
   * Player's cuffed hands rendered over emerald/burgundy felt.
   * Interactive **"Card Squeeze" (Corner Peel)** mechanic (Crucial for switching from *Blind* to *Seen* in Teen Patti).
   * Chip toss animation when betting/calling and card slide animation when folding.
5. **Authoritative Teen Patti + Texas Hold'em Engines:**
   * Full server-side state machines for Classic Teen Patti (Boot, Blind, Seen, Chaal, Sideshow, Showdown) and No-Limit Texas Hold'em (Pre-flop, Flop, Turn, River, Side Pots).
   * Provably Fair $\text{HMAC-SHA512}$ shuffle integrated from Day 1.
6. **AI "House Regular" Seat-Warmer Bots (v1):**
   * 3 AI bots that automatically sit down when a human sits at an empty table so you can test and play solo at any moment, and stand up when a real friend joins.
7. **Quick Private Room Link:**
   * Ability to generate a URL/Room Code so 2–5 friends can join the exact same parlor instance in a web browser or Windows desktop build to playtest together.

* **Phase 1 Exit Gate (Definition of Done):** Five testers can open a link or Windows `.exe`, walk around the Velvet Parlor together, sit at a table, switch into first-person view, peel cards, and play 50 consecutive hands of Teen Patti and Poker with zero desyncs or crashes.

---

### PHASE 2: The Dual-Lobby Alpha — Spectating, Private Pass, Voice & Wardrobe (Weeks 11–16)
**Objective:** Transform the playable prototype into a true social multiplayer platform by adding the Public/Private Dual-Lobby split, Sideline Spectating, Spatial Voice, and Character Customization.

* **Dual-Lobby & Matchmaking Deliverables:**
  * Implement **Public Casino Shards** (25-player soft cap, 5 Teen Patti tables, 3 Hold'em tables).
  * Build the **Velvet Spectator Rope** around each table: players can stand on the sidelines, enter the Spectator Camera (with strict server-side Fog-of-War card masking), and trigger crowd emotes.
  * Build the **"Reserve Next Seat" Pager Queue** and **"Instant Shard Hop"** elevator matchmaker.
  * Build the **Private Friends Lobby System** with custom Host Controls (starting stacks, turn timers, variant selection) and the **2 Free Weekly Trial Tokens** logic.
* **Social & Audio Deliverables:**
  * Integrate **LiveKit Spatial Proximity Voice** on the casino floor and isolated **Table Audio Bubbles** when seated.
  * Add the real-time **16-Bit Pixel/Noir Webcam Shader** so players can optionally display their stylized live camera feed inside their table seat frame.
* **Character Customization & Wardrobe v1:**
  * Build the **Modular Paper-Doll Renderer** supporting interchangeable Suits, Hairstyles, Wristwatches, Rings, and Table Props across both Isometric and First-Person views.
  * Build the **Tailor & Vault Shop UI** inside the casino floor.

---

### PHASE 3: Multi-Game Casino Expansion, VIP Floors & Economy Polish (Weeks 17–22)
**Objective:** Expand the casino with additional games, multi-story progression, Teen Patti variations, and the closed-loop mission economy.

* **New Casino Games & Variants:**
  * **Teen Patti Rule Variants:** Add *Muflis (Lowball)*, *AK47*, *999*, and *Hukam (Wild Card)* modes for Private Lobbies and VIP tables.
  * **Blackjack Pit (5-Seat Multiplayer):** Full dealer shoe state machine with Split, Double Down, and Insurance, plus first-person hand tap ("Hit") and wave ("Stand") animations.
  * **European Roulette Table (8-Player Simultaneous Betting):** Interactive felt betting grid + animated pixel-art spinning wheel and ball physics.
  * **Vintage Pixel Slot Machines:** Interactive wall machines for solo downtime while waiting in a table seat queue.
* **Multi-Floor Progression & Missions:**
  * Build **Floor 2 (The Neon Pit)** and **Floor 3 (The Crimson Penthouse)** accessible via the glass **VIP Elevator** once players earn the required Bankroll + Reputation Keycard.
  * Build the **Daily/Weekly "Hustle Missions" Engine** (e.g., *Win a pot on a 3-round Blind streak*, *Win a Sideshow*, *Play 10 hands with friends*).
  * Add first-person table props & chip sinks (ordering a round of virtual champagne, espresso, or cigars for the table).
* **Monetization Integration:**
  * Integrate **Stripe + Razorpay** (for Web/Direct) and **Steamworks Microtransactions API** (for Steam PC) to sell the **VIP Club Host Pass**, **Season Battle Pass**, and **Cosmetic Wardrobe Bundles**.

---

### PHASE 4: Production Hardening, Polish, QA & Steam/Web Launch (Weeks 23–26)
**Objective:** Polish every visual transition, pass automated stress/security audits, and ship v1.0 on Steam (Windows/macOS) and Web.

* **Polish & "Juice" Pass:**
  * Add screen-shake micro-impacts on All-In shoves, gold foil shimmer shaders on high-tier cards, dynamic spotlight dimming during head-to-head showdowns, and shareable **Post-Session Summary Cards**.
  * Complete sound mixing, background noir jazz/synthwave stems, and localization hooks.
* **Security, Load Testing & Launch Readiness:**
  * Execute $10,000$-concurrent-user load tests, network chaos drills, and regulatory compliance audits (detailed in Section 7).
  * Package signed **Tauri v2 Windows (`.msi`/`.exe`) and macOS (`.dmg`)** builds with Steam Overlay, Friends Invite, and Achievements integration.
  * Configure global Cloudflare CDN + multi-region Kubernetes clusters (`ap-south-1` Mumbai, `eu-west-2` London, `us-east-1` Virginia).

---

### PHASE 5: Post-Launch LiveOps, Tournaments & Mobile Port (Months 7–12+)
**Objective:** Scale player retention with scheduled events, customizable player penthouses, and native iOS/Android mobile apps.

* **Scheduled Casino Nights & Sit-and-Go Leagues:**
  * Automated hourly and weekend **Closed-Loop Championship Tournaments** where winners earn exclusive animated watches, titles, and Penthouse trophies.
* **Customizable Private Penthouse Suites:**
  * Allow VIP Host Pass holders to decorate their own private 3rd-floor penthouse layout (choosing carpet colors, neon signs, bar styles, and table layouts for their friend group).
* **iOS & Android Mobile Release:**
  * Adapt the HUD for thumb ergonomics (one-handed portrait/landscape toggle during seated table view), wrap the WebGL2 engine via Capacitor/Native shell, and publish under compliant 18+ Simulated Social Gaming store categories.

---

## 7. Comprehensive Testing, QA & Verification Matrix

To operate at studio quality with zero game-breaking bugs or exploits, every build must pass four automated testing gates before deployment:

### 7.1 Combinatorial Game Math & RNG Verification
* **$10^7$-Hand Monte Carlo Simulator:** Automated test runner executes $10,000,000$ simulated hands of Teen Patti, Texas Hold'em, and Blackjack per commit to verify:
  * Conservation of chips: $\sum \text{Stacks}_{\text{before}} = \sum \text{Stacks}_{\text{after}}$ across every multi-way side pot and odd-chip split.
  * Empirical hand-frequency distribution matches theoretical combinatorics within $\pm 0.02\%$ (e.g., Teen Patti Trail probability $= \frac{52}{22100} \approx 0.2353\%$).
* **Edge-Case Unit Suite ($100\%$ Branch Coverage Required):**
  * 5-way tied Hold'em board split with 3 different all-in stack depths.
  * Teen Patti automatic *Chaals* when a player runs out of chips mid-hand (All-In protection pot creation).
  * Simultaneous disconnect of the active bettor and the next player in turn order.

### 7.2 Security & Anti-Cheat Penetration Tests
* **Wireshark / WebSocket Packet Inspection Audit:** Automated test connects two clients (one seated player, one sideline spectator) and asserts that **zero bytes** of opponent or seated player hole-card data ever appear in the spectator's or opponent's network stream prior to showdown.
* **Fuzzing & Invalid State Injection:** Automated bot floods the game server with out-of-turn bets, negative chip values (`bet: -5000`), rapid sit/stand spam, and malformed Protobuf frames to verify rate-limiting and zero server panics.

### 7.3 Network Chaos & Reconnection Resilience
* **Mid-Hand Refresh / Wi-Fi Drop Test:** Using `toxiproxy`, simulate $300\text{ ms}$ jitter, $15\%$ packet loss, and a $10\text{ second}$ complete connection drop while a player is mid-turn. Upon reconnection, the client must restore the exact First-Person Table state, remaining turn clock, and hole cards within $<200\text{ ms}$ from the Redis snapshot.

### 7.4 Load & Scalability Benchmarks
* **Target SLA:**
  * Table Action Round-Trip Latency: $p_{50} < 25\text{ ms}$, $p_{99} < 80\text{ ms}$.
  * Isometric Shard Broadcast Jitter: $< 15\text{ ms}$ at $20\text{ Hz}$.
  * Cluster Capacity: $10,000$ concurrent connected players ($400$ active casino shards + $1,500$ concurrent active card tables) running across $8$ Kubernetes `c7g.xlarge` nodes at $<60\%$ CPU utilization.

### 7.5 Automated Regulatory Compliance Linter (CI/CD Gate)
* Every pull request runs a static scanner across all UI strings, API endpoints, and database schemas to block any banned real-money gambling terms (`withdraw_cash`, `bank_payout`, `upi_transfer`, `real_money_balance`) from ever entering the repository.

---

## 8. Production Monorepo Structure (Ready to Initialize)

```text
velvet-noir/
├── apps/
│   ├── client/                        # React 19 + PixiJS v8 (2.5D Iso + First-Person Table)
│   │   ├── src/
│   │   │   ├── engine-iso/            # HD-2D Isometric Floor, Pathfinding, Rope Nodes, Lighting
│   │   │   ├── engine-table-fp/       # First-Person 2.5D Hand Rig, Card Peel, Chip Physics
│   │   │   ├── shaders/               # GLSL Stipple Noir, 16-Bit Pixel Webcam, CRT/Bloom
│   │   │   ├── network/               # Protobuf WebSocket Client & LiveKit Spatial Audio
│   │   │   ├── ui/                    # Lobby HUD, Wardrobe Shop, Seat Queue Pager, Host Controls
│   │   │   └── state/                 # Zustand Stores (ShardState, TableState, ProfileState)
│   │   └── src-tauri/                 # Tauri v2 Rust Wrapper for Windows/macOS Steam Builds
│   │
│   ├── game-server/                   # Authoritative Stateful Shard & Table Cluster (Node/Go)
│   │   ├── src/
│   │   │   ├── actors/
│   │   │   │   ├── ShardActor.ts      # 20Hz Iso Movement, Seat Queue, Spectator Rope Manager
│   │   │   │   ├── TableActor.ts      # Isolated Table FSM, Turn Timers, Fog-of-War Filter
│   │   │   │   └── BotDirector.ts     # AI "House Regular" Seat-Warmer Behavior Tree
│   │   │   ├── crypto/                # CSPRNG + HMAC-SHA512 Provably Fair Shuffle Engine
│   │   │   └── persistence/           # Redis AOF Snapshot Manager & Postgres Async Writer
│   │
│   └── api-gateway/                   # Auth, Matchmaking Directory, Wardrobe Shop, Stripe/Steam IAP
│
├── packages/
│   ├── game-engines/                  # Pure Deterministic Rules & Math (100% Unit Tested)
│   │   ├── teen-patti/                # Classic, Muflis, AK47, 999, Blind/Seen & Sideshow Math
│   │   ├── holdem-omaha/              # 7-Card Bitboard Evaluator & Multi-Way Side-Pot Splitter
│   │   ├── blackjack/                 # 6-Deck Shoe, Split/Double/Insurance FSM
│   │   └── roulette-slots/            # European Wheel & 3-Reel Slot Math
│   ├── shared-protocol/               # Compiled Binary Protobuf Schemas (.proto -> TS/Go)
│   └── database-schema/               # Prisma PostgreSQL Schema & Migrations
│
├── infrastructure/
│   ├── docker/                        # Local Dev Compose (Postgres, Redis, LiveKit)
│   ├── k8s/                           # Production Helm Charts & Agones/StatefulSet Configs
│   └── load-tests/                    # k6 / Artillery 10k Concurrent Bot Swarm Scripts
└── PROJECT_MASTER_PLAN.md             # This Master Blueprint
```