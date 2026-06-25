import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FALLBACK_AVATAR_EMOJIS } from '../constants';

export default function Home({ socket, status, onEnterRoom }) {
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [mode, setMode] = useState('create'); // create | join
  const [emoji, setEmoji] = useState(FALLBACK_AVATAR_EMOJIS[0]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const canSubmit = name.trim().length > 0 && (mode === 'create' || joinCode.trim().length === 5);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit || loading) return;
    setError('');
    setLoading(true);

    const trimmedName = name.trim();

    if (mode === 'create') {
      socket.current.emit('room:create', { name: trimmedName, emoji }, (res) => {
        setLoading(false);
        if (res.ok) {
          onEnterRoom({ room: res.room, youAre: res.youAre, settingsBounds: res.settingsBounds });
        } else {
          setError(res.error || 'Could not create room.');
        }
      });
    } else {
      socket.current.emit(
        'room:join',
        { code: joinCode.trim().toUpperCase(), name: trimmedName, emoji },
        (res) => {
          setLoading(false);
          if (res.ok) {
            onEnterRoom({ room: res.room, youAre: res.youAre });
          } else {
            setError(res.error || 'Could not join room.');
          }
        },
      );
    }
  };

return (
  <div className="min-h-screen overflow-hidden bg-zinc-950 text-white">

    {/* Background Glow */}

    <div className="absolute -left-37.5 -top-37.5 h-100 w-100 rounded-full bg-violet-600/20 blur-[120px]" />
    <div className="absolute -bottom-37.5 -right-37.5 h-100 w-100 rounded-full bg-cyan-500/20 blur-[120px]" />

    <div className="relative mx-auto flex min-h-screen max-w-7xl items-start px-8 py-12">

      {/* LEFT */}

      <section className="sticky top-0 hidden h-screen flex-1 justify-center pr-20 lg:flex lg:flex-col">

        <div className="mb-10 flex h-24 w-24 items-center justify-center rounded-[28px] bg-linear-to-br from-violet-600 to-cyan-500 shadow-[0_0_80px_rgba(124,92,255,.35)]">

          <svg width="54" height="54" viewBox="0 0 28 28" fill="none">
            <path
              d="M4 22 L9 22 L22 9 C23 8 23 6.5 22 5.5 C21 4.5 19.5 4.5 18.5 5.5 L5.5 18.5 Z"
              fill="white"
            />
            <circle
              cx="4.5"
              cy="22"
              r="2.5"
              fill="#FACC15"
            />
          </svg>

        </div>

        <h1 className="text-7xl font-black tracking-tight">
          DoodleDuel
        </h1>

        <p className="mt-10 max-w-xl text-xl leading-9 text-zinc-400">
          Challenge your friends in real-time drawing battles,
          compete with AI players and climb the leaderboard.
        </p>

        <div className="mt-16 space-y-6">

          <div className="flex items-center gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 backdrop-blur">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/20 text-2xl">
              🎨
            </div>

            <div>

              <h3 className="font-semibold">
                Real-Time Drawing
              </h3>

              <p className="text-sm text-zinc-400">
                Smooth multiplayer canvas with instant updates.
              </p>

            </div>

          </div>

          <div className="flex items-center gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 backdrop-blur">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/20 text-2xl">
              🤖
            </div>

            <div>

              <h3 className="font-semibold">
                AI Opponent
              </h3>

              <p className="text-sm text-zinc-400">
                Play against Gemini when nobody joins.
              </p>

            </div>

          </div>

          <div className="flex items-center gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 backdrop-blur">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-2xl">
              ⚡
            </div>

            <div>

              <h3 className="font-semibold">
                Fast Multiplayer
              </h3>

              <p className="text-sm text-zinc-400">
                Socket.IO powered private rooms.
              </p>

            </div>

          </div>

        </div>

      </section>

      {/* RIGHT */}

      <section className="w-full lg:w-120 ">


      <form
        onSubmit={handleSubmit}
        className="flex min-h-190 w-full max-w-xl flex-col rounded-3xl border border-zinc-800 bg-zinc-900/80 p-8 shadow-2xl backdrop-blur-xl"      >
        <div className="flex flex-1 flex-col gap-8">

  {/* Header */}

  <div>

    <h2 className="text-3xl font-bold">
      {mode === "create" ? "Create Room" : "Join Room"}
    </h2>

    <p className="mt-2 text-sm text-zinc-400">
      Start a new drawing battle or join your friends.
    </p>

  </div>

  {/* Toggle */}

  <div className="grid grid-cols-2 rounded-2xl bg-zinc-800 p-1">

    <button
      type="button"
      onClick={() => setMode("create")}
      className={cn(
        "rounded-xl py-3 font-semibold transition-all",
        mode === "create"
          ? "bg-violet-600 text-white shadow-lg"
          : "text-zinc-400 hover:text-white"
      )}
    >
      Create
    </button>

    <button
      type="button"
      onClick={() => setMode("join")}
      className={cn(
        "rounded-xl py-3 font-semibold transition-all",
        mode === "join"
          ? "bg-violet-600 text-white shadow-lg"
          : "text-zinc-400 hover:text-white"
      )}
    >
      Join
    </button>

  </div>

  {/* Name */}

  <div className="space-y-3">

    <label className="text-sm font-medium text-zinc-300 pb-2">
      Nickname
    </label>

    <Input
      value={name}
      onChange={(e) => setName(e.target.value)}
      placeholder="Enter your nickname..."
      maxLength={20}
      autoFocus
      className="h-12 rounded-xl border-zinc-700 bg-zinc-800 text-base"
    />

  </div>

  {/* Avatar */}

  <div className="space-y-3">

    <label className="text-sm font-medium text-zinc-300">
      Choose Avatar
    </label>

    <div className="grid grid-cols-5 gap-3">

      {FALLBACK_AVATAR_EMOJIS.map((e) => (

        <button
          key={e}
          type="button"
          onClick={() => setEmoji(e)}
          className={cn(
            "flex aspect-square items-center justify-center rounded-2xl border text-2xl transition-all duration-200 hover:scale-105",
            emoji === e
              ? "border-violet-500 bg-violet-500/20 shadow-lg shadow-violet-500/20"
              : "border-zinc-700 bg-zinc-800 hover:border-violet-400"
          )}
        >
          {e}
        </button>

      ))}

    </div>

  </div>{mode === "join" && (

  <div className="space-y-3">

    <label className="text-sm font-medium text-zinc-300 pb-2">
      Room Code
    </label>

    <Input
      value={joinCode}
      onChange={(e) =>
        setJoinCode(e.target.value.toUpperCase().slice(0, 5))
      }
      placeholder="ABCDE"
      maxLength={5}
      className="h-12 rounded-xl border-zinc-700 bg-zinc-800 text-center font-mono text-lg tracking-[0.35em]"
    />

  </div>

)}

{error && (

  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
    {error}
  </div>

)}

<Button
  type="submit"
  disabled={!canSubmit || loading}
  className="h-13 w-full rounded-xl bg-linear-to-r from-violet-600 to-cyan-500 text-base font-semibold transition-all duration-300 hover:scale-[1.02] hover:shadow-xl hover:shadow-violet-500/20 active:scale-95"
>

  {loading
    ? "Connecting..."
    : mode === "create"
    ? "Create Room"
    : "Join Room"}

</Button>

<div className="flex items-center justify-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 py-3">

  <div
    className={cn(
      "h-3 w-3 rounded-full",
      status === "online" && "bg-emerald-400 shadow-[0_0_12px_rgb(74_222_128)]",
      status === "connecting" && "bg-yellow-400 animate-pulse",
      status === "offline" && "bg-red-500"
    )}
  />

  <span className="text-sm text-zinc-400">

    {status === "online"
      ? "Connected"
      : status === "connecting"
      ? "Connecting..."
      : "Server Offline"}

  </span>

</div>

</div>

</form>

</section>

</div>

</div>
)
}