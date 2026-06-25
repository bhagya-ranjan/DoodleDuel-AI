# DoodleDuel

Real-time multiplayer drawing & guessing game (Scribble-style). One player
draws a secret word while everyone else races to guess it in chat, with
points awarded based on how fast you guess.

## Stack

- **Server:** Node.js, Express, Socket.IO. All game state lives in memory
  (see "Adding a database" below for the upgrade path).
- **Client:** React + Vite, Tailwind CSS v4 + shadcn/ui components
  (Button, Input, Card, Badge — hand-written in JS rather than installed
  via the shadcn CLI, see "shadcn/ui setup" below for why), plus
  hand-rolled CSS for game-specific UI (canvas, player rail, chat) that
  doesn't fit a generic component. HTML Canvas for drawing, dark theme
  throughout.

## Running locally

Needs two terminals — the server and the client run as separate processes.

```bash
# Terminal 1 — server
cd server
npm install
node index.js
# -> "DoodleDuel server listening on http://localhost:4000"

# Terminal 2 — client
cd client
npm install
npm run dev
# -> Vite prints a local URL, typically http://localhost:5173
```

Open the client URL in two different browser tabs (or one normal + one
incognito window) to play against yourself locally, or share your local
network IP with friends on the same network.

### Environment variables

- `server`: `PORT` (default `4000`), `CLIENT_ORIGIN` (default
  `http://localhost:5173`) — set this to your deployed client URL in
  production so CORS allows it.
- `client`: `VITE_SERVER_URL` (default `http://localhost:4000`) — set this
  to your deployed server URL when building for production.

## shadcn/ui setup

This project uses [shadcn/ui](https://ui.shadcn.com)'s component patterns
(Button, Input, Card, Badge), but the component source files were
**written by hand** in `client/src/components/ui/`, not installed via
`npx shadcn add`. Worth knowing why, since it's a real and slightly
unusual setup detail:

- shadcn isn't an npm package — running its CLI fetches component
  source code from `ui.shadcn.com` and writes it directly into your
  repo, which you then own and can edit (the whole point of the tool:
  "a registry, not a dependency")
- In a network-restricted environment, that registry domain wasn't
  reachable, so the components here were written manually, following
  the exact same documented source/structure the CLI would have
  produced — same variant patterns (`class-variance-authority`), same
  `cn()` utility, same file layout
- If you have normal network access, `npx shadcn@latest add <component>`
  will work the standard way and can safely add more components
  alongside these (e.g. `dialog`, `select`) without conflicting with
  anything here

**Preserving the existing dark theme during the Tailwind migration:**
the app already had a deliberate dark-theme token system
(`--ink-*`, `--accent`, `--warn`, etc. in `src/index.css`) before
Tailwind was added. Rather than replace those with shadcn's default
palette, `index.css`'s `@theme inline` block **maps** shadcn's expected
variable names (`--background`, `--primary`, `--destructive`, ...) onto
the existing color values — so every shadcn component automatically
picks up this app's actual colors instead of generic shadcn defaults,
and none of the pre-existing component CSS (`main.css`, `game.css`) had
to change to keep working.

## AI player (optional)

The host can add a virtual AI player to the game — toggleable from the
lobby or anytime during an active game. The AI never draws (it has no
way to produce strokes); it only guesses, the same way a human guesser
does, by looking at periodic snapshots of the canvas and submitting a
guess through the exact same scoring path real players use.

### Setup

1. Get a **free** API key from [Google AI Studio](https://aistudio.google.com/apikey)
2. Copy `server/.env.example` to `server/.env`
3. Paste your key into `GEMINI_API_KEY=` in that file
4. Restart the server

**Never commit `server/.env`** — it's already covered by `.gitignore`.
Without a key set, the AI toggle simply fails with a clear error message
("AI player is not configured on this server") — the rest of the game
works completely normally either way.

### How it works

- Every few seconds during the drawing phase, the server asks a
  connected human to capture and send a snapshot of their canvas view
  (`canvas:requestSnapshot` / `canvas:snapshot` in `Canvas.jsx` and
  `index.js`). It prefers any human who isn't the drawer, so the AI
  guesses blind like a real guesser would. **If you're playing solo**
  (just you + the AI), there's no other human to ask, so it falls back
  to asking the drawer (you) — this leaks nothing, since you already
  know the word you're drawing and never see the AI's guess before it's
  submitted.
- That snapshot is sent to Gemini (`gemini-2.5-flash`, vision-capable)
  with a prompt asking for a single-word guess and a confidence score
- If the model's confidence is below a threshold (`MIN_CONFIDENCE` in
  `server/aiPlayer.js`), the AI stays silent rather than guessing
  wildly — same idea as a cautious human not spamming random words
- A confident guess flows through `processGuess()` in `index.js`, the
  exact same function human guesses use, so scoring and win-condition
  logic can never drift between the two paths

### Honest limitations, worth knowing if asked

- **Free tier rate limits exist.** For a casual game with a few players
  this should never be an issue, but it's worth testing once before a
  live demo rather than discovering a rate-limit error mid-presentation.
- **Any API failure is swallowed silently** (`aiPlayer.js`'s
  `guessFromSnapshot` catches everything and returns `null`) — the AI
  just skips that tick rather than crashing the round for human players.
  This is a deliberate fail-safe choice: a flaky AI guess is much less
  costly than a broken game.
- **The AI is excluded from the drawer rotation** (`Room.advanceDrawer`
  explicitly skips `isAI` players) since it has no drawing capability.
  It can also never become host (`Room.removePlayer`'s host-transfer
  logic explicitly skips AI players too) since it has no real
  connection to act on host-only commands.

## How the game works

1. On the home screen, pick a name and an emoji avatar (validated
   server-side against a fixed allowlist — a manipulated client can't
   submit arbitrary text as someone's "avatar").
1. Host creates a room, gets a 5-character code, shares it.
2. 2–8 players join using the code.
3. **Host configures the game in the lobby**: number of rounds (1–10,
   default 3) and seconds per turn (30–180, default 80). These are
   locked once the game starts; values are validated and clamped
   server-side regardless of what the client sends.
4. Host starts the game. Each player takes turns drawing, for as many
   rounds as the host configured.
5. On your turn, you're given 3 word choices and 12 seconds to pick one.
6. Everyone else sees blanks for the word length and has the configured
   time to guess in the chat box. Faster correct guesses earn more
   points (`awardGuessPoints` in `server/index.js`).
7. Guesses don't need to be exact — small typos are forgiven using
   Levenshtein (edit) distance, scaled to word length (see
   `server/levenshtein.js`).
8. **A live leaderboard sidebar** shows every player ranked by score,
   updating in real time as points are awarded — not just at game-end.
9. **Chat works throughout the active game screen** (word-choosing,
   drawing, and the reveal pause between turns) — not only during the
   80-second drawing window. The current drawer can chat too; they just
   can't have their own messages scored as a guess.
10. After all turns are done, final scores are shown. The host can start
    a fresh game with the same group via "Back to lobby."

### Leaving mid-game

If a player's connection drops mid-game, they are **removed from the
room immediately** — there is no reconnect grace period. If they were
the current drawer, the turn skips cleanly to the next player. If they
were the host, host privileges transfer to the next remaining player
automatically. If a disconnect drops the room below 2 players, the game
ends.

This is a deliberate tradeoff: simpler and more predictable than a
grace-period/reconnect flow, at the cost of being unforgiving toward a
brief network blip (a 2-second wifi drop means rejoining as a new
player, with score reset to zero). Worth knowing this tradeoff exists if
asked about it directly.

## Architecture notes worth knowing for an interview

- **Disconnect handling, immediate removal:** players are identified by
  Socket.IO socket id. On disconnect, `Room.removePlayer()` removes them
  from the room outright (see "Leaving mid-game" above for the
  reasoning) — `index.js`'s `disconnect` handler then checks whether the
  removed player was the current drawer (skip to the next turn cleanly,
  rather than waiting out a timer for someone who's gone) or the host
  (transfer host role to the next remaining player).
- **Single source of truth:** the server is authoritative for all game
  state. Every phase transition (word choice → drawing → reveal → next
  turn) flows through one of a small set of functions in `index.js`
  (`beginChoosingPhase`, `beginDrawingPhase`, `endRound`, `endGame`), each
  of which clears any existing timer before scheduling the next one — this
  avoids two timers racing each other after a reconnect or a fast
  "everyone guessed" early-exit.
- **Canvas sync:** stroke coordinates are sent as fractions (0–1) of
  canvas width/height, not raw pixels, so drawing syncs correctly across
  clients with different screen sizes.
- **Known test-timing detail:** `server/smoke-test.js` runs four tests
  in sequence — a full 3-round game played end-to-end (real 5-second
  server-side pauses between turns, `POST_ROUND_DURATION_MS`), a
  settings/disconnect-removal test, an AI player toggle test (which
  skips its in-game checks gracefully if no `GEMINI_API_KEY` is
  configured), and an emoji avatar validation test. Run with `npm test`
  or `node smoke-test.js`; if running manually with a `timeout` wrapper,
  give it at least 60s or it will look like it's hanging when it's
  actually still progressing through reveal pauses.

## Adding a database

Right now all state lives in `RoomManager.rooms` (a plain `Map`) in
`server/room.js` — restarting the server wipes every active game. To add
persistence without restructuring the live game-state machine:

1. **Start small:** persist only final scores. In `endGame()`
   (`server/index.js`), after building `finalScores`, write that array to
   a `games` table/collection instead of (or in addition to) just emitting
   it. This gives you a real "added a database" story with minimal risk,
   since it happens after the game state machine is done with the room.
2. **Next step, if you want it:** persist room metadata (code, player
   list, scores) on every `broadcastState()` call instead of just at
   game-end, so an admin dashboard or "recent games" page could read
   live-ish state. Be deliberate about write frequency here — this fires
   on almost every event, so debounce or batch writes rather than writing
   on every single broadcast.
3. **Don't persist mid-turn transient state** (strokes, current word,
   timers) — that's deliberately ephemeral and fine to lose on restart;
   trying to persist it adds real complexity for no real benefit.

A relational DB (Postgres) fits naturally here: `games`, `players`,
`game_players` (join table with `score`) is a clean, defensible schema if
asked about it.
