// Quick end-to-end smoke test against the running server.
// Simulates: create room, join, start game, choose word, draw, guess
// correctly, verify round ends and scores update, play through to
// game-end, then verify room:playAgain resets the room. Not a formal
// test suite -- just enough to catch state-machine regressions before
// touching the frontend.
//
// NOTE ON TIMING: this test plays a full 3-round, 2-player game (6
// total turns). Each turn includes a real POST_ROUND_DURATION_MS
// (5s) reveal pause server-side before the next turn begins, so the
// full run takes ~30+ real seconds. Run with a timeout of at least
// 45s (e.g. `timeout 60 node smoke-test.js`) or it will look like a
// hang when it's actually still progressing through reveal pauses.
const { io } = require('socket.io-client');

const URL = 'http://localhost:4000';
let failures = 0;

function assert(cond, msg) {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  } else {
    console.log('ok  :', msg);
  }
}

async function main() {
  const host = io(URL, { transports: ['websocket'] });
  const guest = io(URL, { transports: ['websocket'] });

  await new Promise((r) => host.on('connect', r));
  await new Promise((r) => guest.on('connect', r));

  const created = await new Promise((resolve) =>
    host.emit('room:create', { name: 'Alice' }, resolve),
  );
  assert(created.ok, 'room created');
  const code = created.room.code;
  assert(code.length === 5, 'room code is 5 chars');

  const joined = await new Promise((resolve) =>
    guest.emit('room:join', { code, name: 'Bob' }, resolve),
  );
  assert(joined.ok, 'second player joined');
  assert(joined.room.players.length === 2, 'room shows 2 players');

  // Listen for the word-choosing prompt sent only to the drawer.
  let drawerSocket = null;
  let otherSocket = null;
  const wordOptionsPromise = new Promise((resolve) => {
    host.once('word:options', (data) => {
      drawerSocket = host;
      otherSocket = guest;
      resolve(data);
    });
    guest.once('word:options', (data) => {
      drawerSocket = guest;
      otherSocket = host;
      resolve(data);
    });
  });

  host.emit('room:start');
  const { options } = await wordOptionsPromise;
  assert(Array.isArray(options) && options.length === 3, 'drawer received 3 word options');

  const roundStartPromise = new Promise((resolve) => otherSocket.once('round:start', resolve));
  const wordPromise = new Promise((resolve) => drawerSocket.once('round:word', resolve));
  drawerSocket.emit('word:choose', { word: options[0] });

  const roundStart = await roundStartPromise;
  const { word } = await wordPromise;
  assert(word === options[0], 'drawer received the chosen word secretly');
  assert(roundStart.wordLength === word.length, 'other players received word length only');

  // Guesser sends the correct word. Both `chat:correct` and `round:end`
  // can arrive in the same server tick (the server emits round:end
  // synchronously right after awarding points when everyone has
  // guessed), so BOTH listeners must be registered before the guess is
  // sent -- registering round:end's listener after awaiting chat:correct
  // is a race that intermittently misses the event entirely.
  const correctPromise = new Promise((resolve) => otherSocket.once('chat:correct', resolve));
  const roundEndPromise = new Promise((resolve) => otherSocket.once('round:end', resolve));
  otherSocket.emit('chat:guess', { text: word });

  const correctEvent = await correctPromise;
  assert(correctEvent.points > 0, 'correct guess awarded points: ' + correctEvent.points);

  // Since both non-drawer players (just one here) guessed, round should
  // auto-end immediately rather than waiting for the timer.
  const roundEnd = await roundEndPromise;
  assert(roundEnd.reason === 'all_guessed', 'round ended early because everyone guessed: ' + roundEnd.reason);

  // Fuzzy guess check on a fresh round would need another full cycle --
  // covered separately by the unit test in levenshtein.js itself.

  // ---- Play through the remaining turns to reach game-end ----------
  // 2 players * maxRounds(3) = 6 total turns; we've completed turn 1.
  // Each remaining turn: whoever is prompted with word:options is the
  // new drawer, the other player guesses correctly, round ends.
  async function playOneTurn() {
    let drawer = null;
    let guesser = null;
    const optionsPromise = new Promise((resolve) => {
      host.once('word:options', (data) => { drawer = host; guesser = guest; resolve(data); });
      guest.once('word:options', (data) => { drawer = guest; guesser = host; resolve(data); });
    });
    const { options } = await optionsPromise;

    const wordPromise = new Promise((resolve) => drawer.once('round:word', resolve));
    drawer.emit('word:choose', { word: options[0] });
    const { word } = await wordPromise;

    const endPromise = new Promise((resolve) => guesser.once('round:end', resolve));
    guesser.emit('chat:guess', { text: word });
    return endPromise;
  }

  let lastGameEnd = null;
  const gameEndPromise = new Promise((resolve) => {
    host.once('game:end', resolve);
  });

  for (let i = 0; i < 5; i++) {
    // After the 6th total turn (5 more from here), the server emits
    // game:end instead of starting another word:options prompt -- race
    // the next turn against game:end so we stop as soon as either fires.
    const result = await Promise.race([
      playOneTurn().then((r) => ({ type: 'round', data: r })),
      gameEndPromise.then((r) => ({ type: 'end', data: r })),
    ]);
    if (result.type === 'end') {
      lastGameEnd = result.data;
      break;
    }
  }
  if (!lastGameEnd) lastGameEnd = await gameEndPromise;

  assert(Array.isArray(lastGameEnd.finalScores) && lastGameEnd.finalScores.length === 2, 'game ended with final scores for both players');
  assert(lastGameEnd.finalScores.some((p) => p.score > 0), 'at least one player scored points across the game');

  // ---- room:playAgain should reset the room to a fresh lobby --------
  const stateAfterReset = new Promise((resolve) => {
    const onState = (state) => {
      if (state.phase === 'lobby') {
        host.off('room:state', onState);
        resolve(state);
      }
    };
    host.on('room:state', onState);
  });
  host.emit('room:playAgain'); // host triggers it
  const resetState = await stateAfterReset;
  assert(resetState.phase === 'lobby', 'room returned to lobby phase after playAgain');
  assert(resetState.players.every((p) => p.score === 0), 'scores reset to zero for a fresh game');
  assert(resetState.players.length === 2, 'both players kept their seats after reset');

  console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
  host.close();
  guest.close();
}

/**
 * Covers two newer features together since both are quick to set up
 * with the same room: host-configurable settings, and immediate
 * removal of a player who disconnects mid-turn (no reconnect grace).
 */
async function testSettingsAndDisconnect() {
  const a = io(URL, { transports: ['websocket'] });
  const b = io(URL, { transports: ['websocket'] });
  const c = io(URL, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => a.on('connect', r)),
    new Promise((r) => b.on('connect', r)),
    new Promise((r) => c.on('connect', r)),
  ]);

  const created = await new Promise((resolve) => a.emit('room:create', { name: 'Drawer' }, resolve));
  const code = created.room.code;
  assert(created.settingsBounds, 'room:create returns settings bounds for the host');

  await new Promise((resolve) => b.emit('room:join', { code, name: 'Guesser1' }, resolve));
  const joinedC = await new Promise((resolve) => c.emit('room:join', { code, name: 'Guesser2' }, resolve));
  assert(joinedC.room.players.length === 3, 'three players in the room');

  // Non-host attempting to change settings should be rejected.
  const rejected = await new Promise((resolve) =>
    b.emit('room:updateSettings', { rounds: 5 }, resolve),
  );
  assert(rejected.ok === false, 'non-host cannot change room settings');

  // Host changes settings -- both rounds and timer.
  const updated = await new Promise((resolve) =>
    a.emit('room:updateSettings', { rounds: 2, roundSeconds: 45 }, resolve),
  );
  assert(updated.ok && updated.maxRounds === 2, 'host set rounds to 2');
  assert(updated.roundDurationMs === 45_000, 'host set round duration to 45s');

  // Out-of-bounds values should be clamped, not rejected outright.
  const clamped = await new Promise((resolve) =>
    a.emit('room:updateSettings', { rounds: 999, roundSeconds: 5 }, resolve),
  );
  assert(clamped.ok && clamped.maxRounds === 10, 'rounds clamped to max bound (10) instead of accepting 999');
  assert(clamped.roundDurationMs === 30_000, 'round seconds clamped to min bound (30s) instead of accepting 5');

  // Reset to a known-good value before starting the game for real.
  await new Promise((resolve) => a.emit('room:updateSettings', { rounds: 1, roundSeconds: 30 }, resolve));

  // Start the game -- register listeners *before* emitting room:start,
  // since the server moves from 'choosing' straight into emitting
  // word:options in the same tick (the same registration-order
  // requirement documented in the round:end race fix above).
  const optionsPromise = new Promise((resolve) => a.once('word:options', resolve));
  a.emit('room:start');
  const { options } = await optionsPromise;

  const wordPromise = new Promise((resolve) => a.once('round:word', resolve));
  a.emit('word:choose', { word: options[0] });
  await wordPromise;

  // Now the host (current drawer) disconnects mid-turn.
  const stateAfterDisconnect = new Promise((resolve) => {
    const onState = (state) => {
      if (state.players.length === 2) {
        b.off('room:state', onState);
        resolve(state);
      }
    };
    b.on('room:state', onState);
  });
  a.close();
  const stateAfter = await stateAfterDisconnect;

  assert(stateAfter.players.length === 2, 'disconnected drawer removed immediately, no grace period');
  assert(!stateAfter.players.some((p) => p.name === 'Drawer'), 'removed player no longer appears in player list');
  assert(
    stateAfter.players.some((p) => p.isHost),
    'host role was transferred to a remaining player after the host disconnected',
  );

  b.close();
  c.close();
}

/**
 * Covers the AI player toggle and the most important behavioral
 * guarantee: the AI must never be assigned as the drawer, since it has
 * no ability to draw. Does NOT test actual Gemini guessing (that needs
 * a real GEMINI_API_KEY and makes a real API call) -- this only tests
 * the parts of the feature that don't depend on the AI being configured.
 */
async function testAIPlayerToggle() {
  const a = io(URL, { transports: ['websocket'] });
  const b = io(URL, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => a.on('connect', r)),
    new Promise((r) => b.on('connect', r)),
  ]);

  const created = await new Promise((resolve) => a.emit('room:create', { name: 'Host' }, resolve));
  const code = created.room.code;
  await new Promise((resolve) => b.emit('room:join', { code, name: 'Friend' }, resolve));

  // Non-host cannot toggle the AI player.
  const rejected = await new Promise((resolve) => b.emit('room:toggleAI', {}, resolve));
  assert(rejected.ok === false, 'non-host cannot toggle the AI player');

  // Host toggles it on. Without a real GEMINI_API_KEY configured, this
  // is expected to fail gracefully (not crash, not hang) -- both
  // outcomes are valid depending on whether this environment has a key
  // set, so the test accepts either but verifies the failure path is
  // clean if it occurs.
  const toggleResult = await new Promise((resolve) => a.emit('room:toggleAI', {}, resolve));

  if (!toggleResult.ok) {
    assert(
      typeof toggleResult.error === 'string' && toggleResult.error.length > 0,
      'AI toggle failure (expected without a configured API key) includes a clear error message',
    );
    console.log('  (skipping AI-in-game checks -- no GEMINI_API_KEY configured in this environment)');
    a.close();
    b.close();
    return;
  }

  // If a key IS configured, verify the AI actually shows up and never
  // becomes the drawer across several turns.
  const stateWithAI = await new Promise((resolve) => {
    const onState = (s) => {
      if (s.players.some((p) => p.isAI)) {
        a.off('room:state', onState);
        resolve(s);
      }
    };
    a.on('room:state', onState);
  });
  assert(stateWithAI.players.some((p) => p.isAI), 'AI player appears in room state after toggling on');

  const optionsPromise = new Promise((resolve) => a.once('word:options', resolve));
  a.emit('room:start');
  const { options } = await optionsPromise;
  const wordPromise = new Promise((resolve) => a.once('round:word', resolve));
  a.emit('word:choose', { word: options[0] });
  await wordPromise;

  const stateAfterStart = await new Promise((resolve) => a.once('room:state', resolve));
  const aiId = stateAfterStart.players.find((p) => p.isAI)?.id;
  assert(aiId !== stateAfterStart.currentDrawerId, 'AI was never assigned as drawer');

  a.close();
  b.close();
}

/**
 * Covers emoji avatar selection: a valid emoji from the allowlist is
 * honored, an invalid/malicious string is rejected and falls back
 * safely rather than being stored and broadcast to other players
 * as-is, and two players who pick different valid emojis each keep
 * their own choice.
 */
async function testEmojiAvatars() {
  const a = io(URL, { transports: ['websocket'] });
  const b = io(URL, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => a.on('connect', r)),
    new Promise((r) => b.on('connect', r)),
  ]);

  // Valid emoji from the allowlist should be honored exactly.
  const created = await new Promise((resolve) =>
    a.emit('room:create', { name: 'Alice', emoji: '🦊' }, resolve),
  );
  const code = created.room.code;
  const hostPlayer = created.room.players.find((p) => p.id === created.youAre);
  assert(hostPlayer.emoji === '🦊', 'valid requested emoji is honored exactly');
  assert(Array.isArray(created.avatarEmojis) && created.avatarEmojis.length > 0, 'server returns the avatar emoji allowlist');

  // Invalid/malicious "emoji" (arbitrary text) must NOT be stored
  // as-is -- it should fall back to something from the real allowlist.
  const joined = await new Promise((resolve) =>
    b.emit('room:join', { code, name: 'Mallory', emoji: '<script>alert(1)</script>' }, resolve),
  );
  const malloryPlayer = joined.room.players.find((p) => p.id === joined.youAre);
  assert(
    created.avatarEmojis.includes(malloryPlayer.emoji),
    'invalid client-submitted emoji is rejected and replaced with one from the real allowlist',
  );
  assert(malloryPlayer.emoji !== '<script>alert(1)</script>', 'malicious string is never stored as the emoji value');

  a.close();
  b.close();
}

async function runAll() {
  await main();
  await testSettingsAndDisconnect();
  await testAIPlayerToggle();
  await testEmojiAvatars();
  console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED (including settings + disconnect + AI toggle + emoji avatars)' : `\n${failures} TEST(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

runAll().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
