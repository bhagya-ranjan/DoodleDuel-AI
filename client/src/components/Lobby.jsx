import { useState } from 'react';
import { Button } from '@/components/ui/button';
import AIToggle from './AIToggle';

const FALLBACK_BOUNDS = { MIN_ROUNDS: 1, MAX_ROUNDS: 10, MIN_ROUND_SECONDS: 30, MAX_ROUND_SECONDS: 180 };

export default function Lobby({ room, youAreId, socket, settingsBounds }) {
  const [copied, setCopied] = useState(false);
  const me = room.players.find((p) => p.id === youAreId);
  const isHost = me?.isHost;
  const canStart = room.players.length >= 2;
  const bounds = settingsBounds || FALLBACK_BOUNDS;
  const aiPlayer = room.players.find((p) => p.isAI);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable -- the code is still visible to copy manually.
    }
  };

  const updateRounds = (delta) => {
    const next = Math.min(bounds.MAX_ROUNDS, Math.max(bounds.MIN_ROUNDS, room.maxRounds + delta));
    if (next === room.maxRounds) return;
    socket.current.emit('room:updateSettings', { rounds: next });
  };

  const updateRoundSeconds = (delta) => {
    const currentSeconds = Math.round(room.roundDurationMs / 1000);
    const next = Math.min(
      bounds.MAX_ROUND_SECONDS,
      Math.max(bounds.MIN_ROUND_SECONDS, currentSeconds + delta),
    );
    if (next === currentSeconds) return;
    socket.current.emit('room:updateSettings', { roundSeconds: next });
  };
return (
  <div className="min-h-screen bg-zinc-950 text-white">
    <div className="mx-auto flex min-h-screen max-w-7xl items-center px-6 py-10">

      <div className="w-full rounded-3xl border border-zinc-800 bg-zinc-900/70 backdrop-blur-xl shadow-2xl overflow-hidden">

        {/* Header */}

        <div className="flex items-center justify-between border-b border-zinc-800 px-8 py-6">

          <div>

            <p className="text-sm uppercase tracking-[0.3em] text-zinc-500">
              Lobby
            </p>

            <h1 className="mt-2 text-4xl font-black">
              DoodleDuel
            </h1>

          </div>

          <button
            onClick={handleCopy}
            className="rounded-2xl border border-zinc-700 bg-zinc-800 px-6 py-4 transition hover:border-violet-500"
          >
            <p className="text-xs uppercase tracking-widest text-zinc-500">
              Room Code
            </p>

            <p className="mt-1 font-mono text-3xl tracking-[0.3em]">
              {room.code}
            </p>

            <p className="mt-2 text-xs text-zinc-500">
              {copied ? "Copied!" : "Click to Copy"}
            </p>

          </button>

        </div>

        {/* Body */}

        <div className="grid gap-8 p-8 lg:grid-cols-[360px_1fr]">

          {/* LEFT */}

          <div className="space-y-6">

            <div className="rounded-2xl border border-zinc-800 bg-zinc-800/40 p-6">

              <h2 className="mb-6 text-xl font-bold">
                Game Settings
              </h2>

              {/* Rounds */}

              <div className="mb-6 flex items-center justify-between">

                <span className="text-zinc-400">
                  Rounds
                </span>

                {isHost ? (
                  <div className="flex items-center gap-3">

                    <button
                      onClick={() => updateRounds(-1)}
                      disabled={room.maxRounds <= bounds.MIN_ROUNDS}
                      className="h-10 w-10 rounded-xl bg-zinc-700 transition hover:bg-violet-600 disabled:opacity-40"
                    >
                      −
                    </button>

                    <span className="w-10 text-center font-bold">
                      {room.maxRounds}
                    </span>

                    <button
                      onClick={() => updateRounds(1)}
                      disabled={room.maxRounds >= bounds.MAX_ROUNDS}
                      className="h-10 w-10 rounded-xl bg-zinc-700 transition hover:bg-violet-600 disabled:opacity-40"
                    >
                      +
                    </button>

                  </div>
                ) : (
                  <span>{room.maxRounds}</span>
                )}

              </div>

              {/* Time */}

              <div className="mb-6 flex items-center justify-between">

                <span className="text-zinc-400">
                  Time
                </span>

                {isHost ? (
                  <div className="flex items-center gap-3">

                    <button
                      onClick={() => updateRoundSeconds(-15)}
                      disabled={room.roundDurationMs / 1000 <= bounds.MIN_ROUND_SECONDS}
                      className="h-10 w-10 rounded-xl bg-zinc-700 transition hover:bg-violet-600 disabled:opacity-40"
                    >
                      −
                    </button>

                    <span className="w-16 text-center font-bold">
                      {Math.round(room.roundDurationMs / 1000)}s
                    </span>

                    <button
                      onClick={() => updateRoundSeconds(15)}
                      disabled={room.roundDurationMs / 1000 >= bounds.MAX_ROUND_SECONDS}
                      className="h-10 w-10 rounded-xl bg-zinc-700 transition hover:bg-violet-600 disabled:opacity-40"
                    >
                      +
                    </button>

                  </div>
                ) : (
                  <span>{Math.round(room.roundDurationMs / 1000)}s</span>
                )}

              </div>

              <div className="flex items-center justify-between">

                <span className="text-zinc-400">
                  AI Player
                </span>

                <AIToggle
                  socket={socket}
                  isHost={isHost}
                  aiActive={!!aiPlayer}
                  compact
                />

              </div>

            </div>

            {isHost ? (

              <Button
                onClick={() => socket.current.emit("room:start")}
                disabled={!canStart}
                className="h-14 w-full rounded-2xl bg-linear-to-r from-violet-600 to-cyan-500 text-base font-semibold"
              >
                {canStart ? "Start Game" : "Need 2 Players"}
              </Button>

            ) : (

              <div className="rounded-2xl border border-zinc-800 bg-zinc-800/40 p-5 text-center text-zinc-400">
                Waiting for host to start...
              </div>

            )}

          </div>

          {/* RIGHT */}

          <div className="rounded-2xl border border-zinc-800 bg-zinc-800/40 p-6">

            <div className="mb-6 flex items-center justify-between">

              <h2 className="text-xl font-bold">
                Players
              </h2>

              <span className="rounded-full bg-violet-600 px-4 py-2 text-sm">
                {room.players.length}/8
              </span>

            </div>

            <div className="space-y-4">

              {room.players.map((p) => (

                <div
                  key={p.id}
                  className="flex items-center rounded-2xl border border-zinc-700 bg-zinc-900 px-5 py-4"
                >

                  <div className="mr-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800 text-2xl">
                    {p.emoji || "🙂"}
                  </div>

                  <div className="flex-1">

                    <p className="font-semibold">
                      {p.name}
                    </p>

                    <div className="mt-1 flex gap-2">

                      {p.isHost && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-1 text-xs text-amber-300">
                          HOST
                        </span>
                      )}

                      {p.isAI && (
                        <span className="rounded-full bg-cyan-500/20 px-2 py-1 text-xs text-cyan-300">
                          AI
                        </span>
                      )}

                    </div>

                  </div>

                </div>

              ))}

              {room.players.length < 8 && (

                <div className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center text-zinc-500">

                  Waiting for players...

                </div>

              )}

            </div>

          </div>

        </div>

      </div>

    </div>

  </div>
);
}
