import TimerRing from './TimerRing';
import { cn } from "@/lib/utils";

const AVATAR_TINTS = ['#7c5cff33', '#ffb84d33', '#4ade8033', '#ff5c5c33', '#5cc8ff33', '#ff7cc833'];
function avatarTint(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % AVATAR_TINTS.length;
  return AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
}

export default function PlayerRail({ players, currentDrawerId, correctGuesserIds, youAreId, phase, phaseEndsAt, totalDurationMs }) {

  const ranked = [...players].sort((a, b) => b.score - a.score);

return (
  <div className="flex h-full flex-col gap-4">

    {ranked.map((p, rank) => {
      const isDrawer = p.id === currentDrawerId;
      const guessedCorrectly = correctGuesserIds?.includes(p.id);

      return (

        <div
          key={p.id}
          className={cn(
            "group flex items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition-all duration-200",
            p.id === youAreId && "border-violet-500 shadow-lg shadow-violet-500/20",
            isDrawer && "ring-2 ring-cyan-500/40"
          )}
        >

          {/* Rank */}

          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800 font-bold text-zinc-400">
            #{rank + 1}
          </div>

          {/* Avatar */}

          <div className="relative">

            {isDrawer && phase === "drawing" ? (

              <TimerRing
                endsAt={phaseEndsAt}
                totalDurationMs={totalDurationMs}
                size={56}
              />

            ) : (

              <div
                style={{
                  background: avatarTint(p.id),
                }}
                className="flex h-14 w-14 items-center justify-center rounded-2xl text-3xl"
              >
                {p.emoji || "🙂"}
              </div>

            )}

            {guessedCorrectly && (

              <div className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white">
                ✓
              </div>

            )}

          </div>

          {/* Info */}

          <div className="flex flex-1 flex-col">

            <div className="flex items-center gap-2">

              <span className="font-semibold">
                {p.name}
              </span>

              {p.id === youAreId && (
                <span className="rounded-full bg-violet-500/20 px-2 py-1 text-[10px] font-semibold text-violet-300">
                  YOU
                </span>
              )}

              {isDrawer && (
                <span className="rounded-full bg-cyan-500/20 px-2 py-1 text-[10px] font-semibold text-cyan-300">
                  DRAWING
                </span>
              )}

            </div>

            <span className="mt-1 text-sm text-zinc-400">
              {p.score} points
            </span>

          </div>

          {/* Trophy */}

          {rank === 0 && (
            <div className="text-2xl">
              🏆
            </div>
          )}

        </div>

      );

    })}

  </div>
);
}
