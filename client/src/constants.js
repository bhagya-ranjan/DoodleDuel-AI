// WORD_CHOICE_DURATION_MS mirrors the server's fixed word-choosing
// window (server/room.js) -- this one isn't host-configurable, unlike
// round duration and round count, which arrive over the wire as
// room.roundDurationMs / room.maxRounds since the host can change them
// per-room from the lobby.
export const WORD_CHOICE_DURATION_MS = 12 * 1000;

// Fallback avatar emoji choices, shown before the server's authoritative
// list arrives on first connect. Mirrors server/room.js's AVATAR_EMOJIS
// -- kept in sync manually since the server is the source of truth for
// validation regardless of what this list shows.
export const FALLBACK_AVATAR_EMOJIS = [
  '🦊', '🐼', '🐸', '🐙', '🦁', '🐯', '🐨', '🐵',
  '🦄', '🐲', '🦖', '🐳', '🦉', '🐶', '🐱', '🐹',
];
