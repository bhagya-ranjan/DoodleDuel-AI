require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const {
  RoomManager,
  WORD_CHOICE_DURATION_MS,
  POST_ROUND_DURATION_MS,
  MAX_PLAYERS,
  POINTS_BASE,
  DRAWER_POINTS_PER_GUESSER,
  MIN_ROUNDS,
  MAX_ROUNDS,
  MIN_ROUND_SECONDS,
  MAX_ROUND_SECONDS,
  DEFAULT_ROUNDS,
  DEFAULT_ROUND_SECONDS,
  AVATAR_EMOJIS,
  getRandomWords,
} = require('./room');
const { isCloseGuess } = require('./levenshtein');
const aiPlayer = require('./aiPlayer');

const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.get('/health', (_req, res) => res.json({ ok: true }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGIN, methods: ['GET', 'POST'] },
});

const roomManager = new RoomManager();

// Maps a socket id to the room code it currently belongs to, so disconnect
// handlers don't need to scan every room.
const socketRoomCode = new Map();

// Maps room code -> active setInterval handle for that room's AI guess
// loop. Tracked separately from room.timer since the AI loop runs on its
// own cadence, independent of phase-transition timers.
const aiLoops = new Map();

function broadcastState(room) {
  io.to(room.code).emit('room:state', room.toPublicState());
}

function systemMessage(room, text) {
  io.to(room.code).emit('chat:system', { text, ts: Date.now() });
}

// ---------------------------------------------------------------------
// Turn / phase state machine
//
// lobby -> choosing -> drawing -> reveal -> choosing -> ... -> ended
//
// Each phase transition is driven either by a player action (host starts
// game, drawer picks a word) or a server-side timeout. Every transition
// goes through these functions so there is exactly one place that
// schedules the next phase, which avoids the classic bug of two timers
// racing each other after a reconnect.
// ---------------------------------------------------------------------

function startGame(room) {
  room.phase = 'choosing';
  room.roundNumber = 1;
  room.currentDrawerIndex = -1;
  beginChoosingPhase(room);
}

function beginChoosingPhase(room) {
  room.clearTimer();
  const drawer = room.advanceDrawer();
  room.strokes = [];
  room.currentWord = null;
  room.correctGuessers = new Set();

  if (!drawer) {
    endGame(room);
    return;
  }

  room.phase = 'choosing';
  room.wordOptions = getRandomWords(3);
  room.phaseEndsAt = Date.now() + WORD_CHOICE_DURATION_MS;

  io.to(drawer.id).emit('word:options', { options: room.wordOptions });
  systemMessage(room, `${drawer.name} is picking a word...`);
  broadcastState(room);

  // If the drawer doesn't choose in time, auto-pick for them so the game
  // never stalls waiting on one unresponsive client.
  room.timer = setTimeout(() => {
    const fallback = room.wordOptions[0];
    beginDrawingPhase(room, fallback);
  }, WORD_CHOICE_DURATION_MS);
}

function beginDrawingPhase(room, chosenWord) {
  room.clearTimer();
  room.phase = 'drawing';
  room.currentWord = chosenWord;
  room.phaseEndsAt = Date.now() + room.roundDurationMs;

  const drawer = room.currentDrawer;
  io.to(room.code).emit('round:start', {
    drawerId: drawer.id,
    drawerName: drawer.name,
    wordLength: chosenWord.length,
    phaseEndsAt: room.phaseEndsAt,
  });
  // Only the drawer learns the actual word.
  io.to(drawer.id).emit('round:word', { word: chosenWord });
  broadcastState(room);

  room.timer = setTimeout(() => endRound(room, 'time_up'), room.roundDurationMs);

  if (room.findPlayer(aiPlayer.AI_PLAYER_ID)) {
    startAILoop(room);
  }
}

function endRound(room, reason) {
  room.clearTimer();
  stopAILoop(room.code);
  room.phase = 'reveal';
  room.phaseEndsAt = Date.now() + POST_ROUND_DURATION_MS;

  io.to(room.code).emit('round:end', {
    reason,
    word: room.currentWord,
    scores: room.players.map((p) => ({ id: p.id, score: p.score })),
  });
  broadcastState(room);

  room.timer = setTimeout(() => {
    // Determine if the player who just drew was the last *eligible*
    // drawer this round -- AI players are excluded from the drawing
    // rotation (see Room.advanceDrawer), so "last index in the array"
    // isn't the right check once an AI player is present; it has to be
    // the last index among players who can actually draw.
    const eligibleIndices = room.players
      .map((p, i) => (p.isAI ? -1 : i))
      .filter((i) => i !== -1);
    const lastEligibleIndex = eligibleIndices[eligibleIndices.length - 1];
    const isLastPlayerThisRound = room.currentDrawerIndex === lastEligibleIndex;

    if (isLastPlayerThisRound) {
      if (room.roundNumber >= room.maxRounds) {
        endGame(room);
        return;
      }
      room.roundNumber += 1;
    }
    beginChoosingPhase(room);
  }, POST_ROUND_DURATION_MS);
}

function endGame(room) {
  room.clearTimer();
  stopAILoop(room.code);
  room.phase = 'ended';
  room.phaseEndsAt = null;
  io.to(room.code).emit('game:end', {
    finalScores: [...room.players]
      .sort((a, b) => b.score - a.score)
      .map((p) => ({ id: p.id, name: p.name, score: p.score, emoji: p.emoji })),
  });
  broadcastState(room);
}

function awardGuessPoints(room, guesserSocketId) {
  const guesser = room.findPlayer(guesserSocketId);
  const drawer = room.currentDrawer;
  if (!guesser || !drawer) return;

  // Earlier correct guesses are worth more: a simple, explainable
  // time-decay formula rather than a flat point value.
  const elapsed = Date.now() - (room.phaseEndsAt - room.roundDurationMs);
  const fractionRemaining = Math.max(0, 1 - elapsed / room.roundDurationMs);
  const points = Math.round(POINTS_BASE * (0.4 + 0.6 * fractionRemaining));

  guesser.score += points;
  drawer.score += DRAWER_POINTS_PER_GUESSER;
  room.correctGuessers.add(guesserSocketId);

  return points;
}

/**
 * Shared guess-scoring path used by both human chat:guess and the AI
 * player's periodic snapshot guesses, so the two can never drift out of
 * sync on scoring or win-condition logic. Returns 'correct', 'close', or
 * 'skip' (drawer guessing, already correct, no word in play, etc). Emits
 * its own events as a side effect -- callers branch on the return value
 * only to decide whether to fall through to plain chat.
 */
function processGuess(room, playerId, text) {
  const player = room.findPlayer(playerId);
  if (!player) return 'skip';

  const isDrawer = room.currentDrawer && room.currentDrawer.id === playerId;
  const alreadyCorrect = room.correctGuessers.has(playerId);
  if (isDrawer || alreadyCorrect || !room.currentWord) return 'skip';

  const { correct, distance } = isCloseGuess(text, room.currentWord);
  if (!correct) return 'skip';

  if (distance === 0) {
    const points = awardGuessPoints(room, playerId);
    io.to(room.code).emit('chat:correct', { playerId, name: player.name, points });
    broadcastState(room);

    const allGuessed = room.connectedPlayers
      .filter((p) => p.id !== room.currentDrawer.id)
      .every((p) => room.correctGuessers.has(p.id));
    if (allGuessed) endRound(room, 'all_guessed');
    return 'correct';
  }

  // Close but not exact -- nudge only the guesser (skip for the AI,
  // which has no socket to nudge and shouldn't see this as a hint
  // anyway -- it just tries again on its own next tick).
  if (!player.isAI) {
    io.to(playerId).emit('chat:close', { text });
  }
  return 'close';
}

// ---------------------------------------------------------------------
// AI player guess loop
// ---------------------------------------------------------------------

function startAILoop(room) {
  stopAILoop(room.code); // never let two loops run for the same room

  const handle = setInterval(async () => {
    console.log("[AI] Loop tick");
    // Re-fetch the room each tick rather than closing over the
    // original reference -- by the time this fires, the room could
    // have moved on (reset, ended, players changed).
    const current = roomManager.getRoom(room.code);
    if (!current || current.phase !== 'drawing' || !current.currentWord) return;

    const ai = current.findPlayer(aiPlayer.AI_PLAYER_ID);
    if (!ai) {
      stopAILoop(room.code); // AI was removed since this loop started
      return;
    }
    if (current.correctGuessers.has(aiPlayer.AI_PLAYER_ID)) return; // already guessed this turn

    // Prefer asking a human who isn't the drawer, so the AI guesses
    // blind like a real guesser would. But if no other human is in the
    // room (e.g. solo play: one human + the AI), fall back to asking
    // the drawer themselves -- this leaks nothing, since the drawer
    // already knows the word and never sees what the AI guesses before
    // it's submitted.
    const otherGuessers = current.players.filter(
      (p) => !p.isAI && p.id !== current.currentDrawer?.id,
    );
    const candidates = otherGuessers.length > 0
      ? otherGuessers
      : current.players.filter((p) => !p.isAI);
    if (candidates.length === 0) return;
    const responder = candidates[Math.floor(Math.random() * candidates.length)];
    console.log("[AI] Asking", responder.name, "for a snapshot");

    let snapshot;
    try {
      snapshot = await requestSnapshotFrom(responder.id);
    } catch {
      return; // client didn't respond in time, or disconnected mid-request -- just skip this tick
    }
    if (!snapshot) return;
    console.log("[AI] Snapshot received:", !!snapshot);

    // Re-check room/phase again -- the snapshot round trip takes real
    // time, during which the round could have already ended.
    const stillValid = roomManager.getRoom(room.code);
    if (!stillValid || stillValid.phase !== 'drawing' || !stillValid.currentWord) return;

    const result = await aiPlayer.guessFromSnapshot(snapshot);
    console.log("[AI] Result:", result);
    if (!result || result.confidence < aiPlayer.MIN_CONFIDENCE) return;

    processGuess(stillValid, aiPlayer.AI_PLAYER_ID, result.guess);
  }, aiPlayer.GUESS_INTERVAL_MS);
  

  aiLoops.set(room.code, handle);
}

function stopAILoop(code) {
  const handle = aiLoops.get(code);
  if (handle) {
    clearInterval(handle);
    aiLoops.delete(code);
  }
}

// Tracks in-flight snapshot requests by request id so the response
// handler knows which Promise to resolve.
const pendingSnapshotRequests = new Map();
let snapshotRequestCounter = 0;

/** Asks a specific connected client for a canvas snapshot, with a timeout. */
function requestSnapshotFrom(socketId) {
  return new Promise((resolve, reject) => {
    const requestId = `snap_${++snapshotRequestCounter}`;
    const timeoutHandle = setTimeout(() => {
      pendingSnapshotRequests.delete(requestId);
      reject(new Error('snapshot request timed out'));
    }, 2500);

    pendingSnapshotRequests.set(requestId, { resolve, timeoutHandle });
    io.to(socketId).emit('canvas:requestSnapshot', { requestId });
  });
}

// ---------------------------------------------------------------------
// Socket event handlers
// ---------------------------------------------------------------------

io.on('connection', (socket) => {
  socket.on('room:create', ({ name, emoji }, callback) => {
    const room = roomManager.createRoom(socket.id, name || 'Player', emoji);
    socketRoomCode.set(socket.id, room.code);
    socket.join(room.code);
    callback({
      ok: true,
      room: room.toPublicState(),
      youAre: socket.id,
      settingsBounds: { MIN_ROUNDS, MAX_ROUNDS, MIN_ROUND_SECONDS, MAX_ROUND_SECONDS },
      avatarEmojis: AVATAR_EMOJIS,
    });
    broadcastState(room);
  });

  socket.on('room:join', ({ code, name, emoji }, callback) => {
    const room = roomManager.getRoom(code);
    if (!room) {
      callback({ ok: false, error: 'Room not found. Check the code and try again.' });
      return;
    }
    if (room.connectedPlayers.length >= MAX_PLAYERS) {
      callback({ ok: false, error: 'This room is full.' });
      return;
    }
    if (room.phase === 'ended') {
      callback({ ok: false, error: 'This game has already ended.' });
      return;
    }

    room.addPlayer(socket.id, name || 'Player', false, false, emoji);
    socketRoomCode.set(socket.id, room.code);
    socket.join(room.code);

    callback({ ok: true, room: room.toPublicState(), youAre: socket.id, avatarEmojis: AVATAR_EMOJIS });
    systemMessage(room, `${name || 'Player'} joined.`);
    broadcastState(room);
  });

  socket.on('room:updateSettings', ({ rounds, roundSeconds }, callback) => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room) return callback?.({ ok: false, error: 'Not in a room.' });
    if (!room.findPlayer(socket.id)?.isHost) {
      return callback?.({ ok: false, error: 'Only the host can change settings.' });
    }
    const applied = room.updateSettings({ rounds, roundSeconds });
    if (!applied) {
      return callback?.({ ok: false, error: 'Settings can only be changed before the game starts.' });
    }
    broadcastState(room);
    callback?.({ ok: true, maxRounds: room.maxRounds, roundDurationMs: room.roundDurationMs });
  });

  socket.on('room:toggleAI', (_payload, callback) => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room) return callback?.({ ok: false, error: 'Not in a room.' });
    if (!room.findPlayer(socket.id)?.isHost) {
      return callback?.({ ok: false, error: 'Only the host can toggle the AI player.' });
    }

    const existing = room.findPlayer(aiPlayer.AI_PLAYER_ID);
    if (existing) {
      const wasDrawer = room.currentDrawer?.id === aiPlayer.AI_PLAYER_ID; // should never happen, but guard anyway
      room.removePlayer(aiPlayer.AI_PLAYER_ID);
      stopAILoop(room.code);
      systemMessage(room, `${aiPlayer.AI_PLAYER_NAME} left the game.`);
      broadcastState(room);
      if (wasDrawer) beginChoosingPhase(room); // defensive -- see advanceDrawer's AI-skip guard
      return callback?.({ ok: true, active: false });
    }

    if (!aiPlayer.isConfigured()) {
      return callback?.({
        ok: false,
        error: 'AI player is not configured on this server (missing GEMINI_API_KEY).',
      });
    }
    if (room.connectedPlayers.length >= MAX_PLAYERS) {
      return callback?.({ ok: false, error: 'Room is full.' });
    }

    room.addPlayer(aiPlayer.AI_PLAYER_ID, aiPlayer.AI_PLAYER_NAME, false, true);
    systemMessage(room, `${aiPlayer.AI_PLAYER_NAME} joined the game.`);
    broadcastState(room);
    if (room.phase === 'drawing') startAILoop(room);
    return callback?.({ ok: true, active: true });
  });

  socket.on('room:start', () => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room) return;
    if (room.hostSocketId !== socket.id && !room.findPlayer(socket.id)?.isHost) return;
    if (!room.canStart()) return;
    startGame(room);
  });

  socket.on('room:playAgain', () => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room) return;
    if (!room.findPlayer(socket.id)?.isHost) return;
    if (room.phase !== 'ended') return;

    stopAILoop(room.code);
    room.resetToLobby();
    systemMessage(room, 'Back to the lobby — ready for another round.');
    broadcastState(room);
  });

  socket.on('word:choose', ({ word }) => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room || room.phase !== 'choosing') return;
    if (!room.currentDrawer || room.currentDrawer.id !== socket.id) return;
    if (!room.wordOptions.includes(word)) return;
    beginDrawingPhase(room, word);
  });

  socket.on('stroke:draw', (stroke) => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room || room.phase !== 'drawing') return;
    if (!room.currentDrawer || room.currentDrawer.id !== socket.id) return;
    room.strokes.push(stroke);
    socket.to(room.code).emit('stroke:draw', stroke);
  });

  socket.on('canvas:clear', () => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room || room.phase !== 'drawing') return;
    if (!room.currentDrawer || room.currentDrawer.id !== socket.id) return;
    room.strokes = [];
    socket.to(room.code).emit('canvas:clear');
  });

  // Response to a server-initiated canvas:requestSnapshot -- used only
  // by the AI player feature. dataUrl may be null if the client failed
  // to capture (e.g. canvas not mounted), which the loop just skips.
  socket.on('canvas:snapshot', ({ requestId, dataUrl }) => {
    const pending = pendingSnapshotRequests.get(requestId);
    if (!pending) return; // already timed out, or not a request we're tracking
    clearTimeout(pending.timeoutHandle);
    pendingSnapshotRequests.delete(requestId);
    pending.resolve(dataUrl || null);
  });

  socket.on('chat:guess', ({ text }) => {
    const room = roomManager.getRoom(socketRoomCode.get(socket.id));
    if (!room) return;
    // Chat works throughout the active game screen (choosing, drawing,
    // reveal) -- only guess-scoring logic is restricted to the drawing
    // phase with a word in play.
    if (room.phase !== 'choosing' && room.phase !== 'drawing' && room.phase !== 'reveal') return;
    const player = room.findPlayer(socket.id);
    if (!player) return;
    const trimmed = (text || '').trim();
    if (!trimmed) return;

    if (room.phase === 'drawing') {
      const result = processGuess(room, socket.id, trimmed);
      if (result === 'correct' || result === 'close') return; // already emitted inside processGuess
    }

    io.to(room.code).emit('chat:message', { playerId: socket.id, name: player.name, text: trimmed });
  });

  socket.on('disconnect', () => {
    const code = socketRoomCode.get(socket.id);
    socketRoomCode.delete(socket.id);
    if (!code) return;
    const room = roomManager.getRoom(code);
    if (!room) return;

    const player = room.findPlayer(socket.id);
    if (!player) return;

    const { wasDrawer, newHost } = room.removePlayer(socket.id);
    systemMessage(room, `${player.name} left.`);
    if (newHost) systemMessage(room, `${newHost.name} is now the host.`);

    // Mid-game and too few players remain to continue -- end the game
    // cleanly rather than leaving a single player stuck waiting forever.
    if (room.phase !== 'lobby' && room.phase !== 'ended' && room.connectedPlayers.length < 2) {
      systemMessage(room, 'Not enough players left to continue.');
      endGame(room);
      roomManager.sweepEmptyRooms(stopAILoop);
      return;
    }

    if (wasDrawer && (room.phase === 'choosing' || room.phase === 'drawing')) {
      // No one left to draw this turn -- move straight to the next
      // drawer rather than waiting out a timer for a player who's gone.
      room.clearTimer();
      stopAILoop(room.code);
      systemMessage(room, `${player.name} was drawing -- moving to the next turn.`);
      beginChoosingPhase(room);
      roomManager.sweepEmptyRooms(stopAILoop);
      return;
    }

    broadcastState(room);

    // If a guesser left mid-round, the "did everyone guess" denominator
    // just shrank -- re-check in case their leaving means the remaining
    // players have now all guessed correctly.
    if (room.phase === 'drawing' && room.currentWord) {
      const allGuessed = room.connectedPlayers
        .filter((p) => p.id !== room.currentDrawer?.id)
        .every((p) => room.correctGuessers.has(p.id));
      if (allGuessed && room.connectedPlayers.length > 1) {
        endRound(room, 'all_guessed');
      }
    }

    roomManager.sweepEmptyRooms(stopAILoop);
  });
});

server.listen(PORT, () => {
  console.log(`DoodleDuel server listening on http://localhost:${PORT}`);
});
