const { getRandomWords } = require('./wordlist');

// ---- Tunable game constants -------------------------------------------
const DEFAULT_ROUND_DURATION_MS = 80 * 1000;     // time per turn to draw/guess
const WORD_CHOICE_DURATION_MS = 12 * 1000;       // time given to pick a word
const POST_ROUND_DURATION_MS = 5 * 1000;         // reveal pause between turns
const MAX_PLAYERS = 8;
const MIN_PLAYERS_TO_START = 2;
const POINTS_BASE = 100;
const DRAWER_POINTS_PER_GUESSER = 25;

// Bounds for host-configurable settings, enforced server-side so a
// malicious or buggy client can't set a 0-second round or a 500-round
// game.
const MIN_ROUNDS = 1;
const MAX_ROUNDS = 10;
const MIN_ROUND_SECONDS = 30;
const MAX_ROUND_SECONDS = 180;
const DEFAULT_ROUNDS = 3;
const DEFAULT_ROUND_SECONDS = DEFAULT_ROUND_DURATION_MS / 1000;

// Fixed allowlist of player avatar emojis. The client only ever shows
// these as options, but we still validate server-side rather than trust
// an arbitrary client-submitted string -- a malicious client could send
// any text otherwise, which would render as-is in every other player's
// UI.
const AVATAR_EMOJIS = [
  '🦊', '🐼', '🐸', '🐙', '🦁', '🐯', '🐨', '🐵',
  '🦄', '🐲', '🦖', '🐳', '🦉', '🐶', '🐱', '🐹',
];
const DEFAULT_AVATAR_EMOJI = AVATAR_EMOJIS[0];

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

/**
 * In-memory room registry. Rooms live entirely in process memory --
 * restarting the server clears all games. This is an explicit, documented
 * tradeoff for the MVP (see README for the persistence upgrade path).
 */
class RoomManager {
  constructor() {
    /** @type {Map<string, Room>} */
    this.rooms = new Map();
  }

  createRoom(hostSocketId, hostName, hostEmoji) {
    let code;
    do {
      code = generateRoomCode();
    } while (this.rooms.has(code));

    const room = new Room(code, hostSocketId);
    room.addPlayer(hostSocketId, hostName, true, false, hostEmoji);
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code) {
    return this.rooms.get((code || '').toUpperCase());
  }

  deleteRoom(code) {
    this.rooms.delete(code);
  }

  /**
   * Remove rooms with no human players left (everyone disconnected or
   * left -- an AI-only room is just as abandoned as a fully empty one,
   * since the AI can't start or play a game on its own). `onRemove`, if
   * given, is called with the room's code before deletion so callers can
   * tear down per-room resources that live outside this class (e.g. the
   * AI guess-loop interval, which is tracked in index.js).
   */
  sweepEmptyRooms(onRemove) {
    for (const [code, room] of this.rooms) {
      const hasHuman = room.players.some((p) => !p.isAI);
      if (!hasHuman) {
        onRemove?.(code);
        this.rooms.delete(code);
      }
    }
  }
}

class Room {
  constructor(code, hostSocketId) {
    this.code = code;
    this.hostSocketId = hostSocketId;
    this.players = []; // { id, name, score, connected, isHost }
    this.phase = 'lobby'; // lobby | choosing | drawing | reveal | ended
    this.currentDrawerIndex = -1;
    this.currentWord = null;
    this.wordOptions = [];
    this.roundNumber = 0;
    this.maxRounds = DEFAULT_ROUNDS; // each player draws this many times total, host-configurable in lobby
    this.roundDurationMs = DEFAULT_ROUND_DURATION_MS; // host-configurable in lobby
    this.correctGuessers = new Set(); // socket ids who guessed right this turn
    this.strokes = []; // accumulated strokes this turn, replayed to late joiners
    this.phaseEndsAt = null; // epoch ms, used by client for countdown display
    this.timer = null; // active setTimeout handle for current phase
  }

  /**
   * Applies host-chosen game settings before the game starts. Values are
   * clamped to sane bounds server-side regardless of what the client
   * sends, so a manipulated client can't set degenerate values.
   */
  updateSettings({ rounds, roundSeconds }) {
    if (this.phase !== 'lobby') return false;

    if (rounds !== undefined) {
      const clamped = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, Math.round(Number(rounds))));
      if (Number.isFinite(clamped)) this.maxRounds = clamped;
    }
    if (roundSeconds !== undefined) {
      const clamped = Math.min(
        MAX_ROUND_SECONDS,
        Math.max(MIN_ROUND_SECONDS, Math.round(Number(roundSeconds))),
      );
      if (Number.isFinite(clamped)) this.roundDurationMs = clamped * 1000;
    }
    return true;
  }

  addPlayer(socketId, name, isHost = false, isAI = false, requestedEmoji = null) {
    const player = {
      id: socketId,
      name: name.slice(0, 20),
      score: 0,
      connected: true,
      isHost,
      isAI,
      emoji: isAI ? '🤖' : this._pickEmoji(requestedEmoji),
    };
    this.players.push(player);
    return player;
  }

  /**
   * Validates a client-requested emoji against the fixed allowlist and
   * falls back to an unused one (or the default) if the request is
   * invalid or missing -- never trusts a raw client string directly,
   * since that would let a manipulated client render arbitrary text as
   * another player's "emoji" in everyone else's UI.
   */
  _pickEmoji(requestedEmoji) {
    if (requestedEmoji && AVATAR_EMOJIS.includes(requestedEmoji)) {
      return requestedEmoji;
    }
    const used = new Set(this.players.map((p) => p.emoji));
    const unused = AVATAR_EMOJIS.find((e) => !used.has(e));
    return unused || DEFAULT_AVATAR_EMOJI;
  }

  /**
   * Removes a player from the room entirely (not just marking them
   * disconnected). Returns info the caller needs to react correctly --
   * whether the removed player was mid-turn as the drawer, and who the
   * new host is, if the host left.
   */
  removePlayer(socketId) {
    const index = this.players.findIndex((p) => p.id === socketId);
    if (index === -1) return null;

    const [removed] = this.players.splice(index, 1);
    const wasDrawer = this.phase !== 'lobby' && this.phase !== 'ended' && this.currentDrawer?.id === socketId;

    // Fix up currentDrawerIndex so it still points at the same logical
    // player after the array shrinks (or clears, if no one is left).
    if (this.players.length === 0) {
      this.currentDrawerIndex = -1;
    } else if (index < this.currentDrawerIndex) {
      this.currentDrawerIndex -= 1;
    } else if (index === this.currentDrawerIndex) {
      // The drawer themself was removed -- point at the slot that's now
      // in their old position so advanceDrawer() picks up correctly from
      // here, without double-skipping or going out of bounds.
      this.currentDrawerIndex -= 1;
    }

    this.correctGuessers.delete(socketId);

    // The AI player can never become host -- it has no real connection
    // to act on host-only commands (start game, change settings). Find
    // the first remaining *human* player instead.
    let newHost = null;
    if (removed.isHost && this.players.length > 0) {
      const nextHost = this.players.find((p) => !p.isAI) || null;
      if (nextHost) {
        nextHost.isHost = true;
        this.hostSocketId = nextHost.id;
        newHost = nextHost;
      }
    }

    return { removed, wasDrawer, newHost };
  }

  findPlayer(socketId) {
    return this.players.find((p) => p.id === socketId);
  }

  get connectedPlayers() {
    return this.players.filter((p) => p.connected);
  }

  get currentDrawer() {
    if (this.currentDrawerIndex < 0) return null;
    return this.players[this.currentDrawerIndex] || null;
  }

  canStart() {
    return this.phase === 'lobby' && this.connectedPlayers.length >= MIN_PLAYERS_TO_START;
  }

  /**
   * Returns a finished room to the lobby so the same group can start a
   * fresh game, resetting scores and turn order but keeping every
   * player's seat (so nobody has to re-share the room code).
   */
  resetToLobby() {
    this.clearTimer();
    this.phase = 'lobby';
    this.currentDrawerIndex = -1;
    this.currentWord = null;
    this.wordOptions = [];
    this.roundNumber = 0;
    this.correctGuessers = new Set();
    this.strokes = [];
    this.phaseEndsAt = null;
    for (const p of this.players) p.score = 0;
  }

  /** Picks the next drawer, skipping disconnected and AI players (the AI can guess but never draw). */
  advanceDrawer() {
    const eligibleCount = this.players.filter((p) => !p.isAI).length;
    if (eligibleCount === 0) return null;

    let attempts = 0;
    do {
      this.currentDrawerIndex = (this.currentDrawerIndex + 1) % this.players.length;
      attempts++;
    } while (
      (!this.players[this.currentDrawerIndex].connected || this.players[this.currentDrawerIndex].isAI) &&
      attempts <= this.players.length
    );
    return this.currentDrawer;
  }

  clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  toPublicState() {
    return {
      code: this.code,
      phase: this.phase,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        connected: p.connected,
        isHost: p.isHost,
        isAI: p.isAI,
        emoji: p.emoji,
      })),
      currentDrawerId: this.currentDrawer ? this.currentDrawer.id : null,
      roundNumber: this.roundNumber,
      maxRounds: this.maxRounds,
      roundDurationMs: this.roundDurationMs,
      phaseEndsAt: this.phaseEndsAt,
      wordLength: this.currentWord ? this.currentWord.length : null,
      correctGuesserIds: [...this.correctGuessers],
    };
  }
}

module.exports = {
  RoomManager,
  Room,
  WORD_CHOICE_DURATION_MS,
  POST_ROUND_DURATION_MS,
  MAX_PLAYERS,
  MIN_PLAYERS_TO_START,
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
};
