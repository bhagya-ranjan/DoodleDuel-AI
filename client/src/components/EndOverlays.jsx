import { Button } from "@/components/ui/button";

export function RoundEndOverlay({ word, reason }) {
  const reasonText =
    {
      time_up: "⏰ Time's Up",
      all_guessed: "🎉 Everyone Guessed It",
      drawer_left: "🚪 Drawer Left",
    }[reason] || "Round Over";

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">

      <div className="w-105 rounded-3xl border border-zinc-700 bg-zinc-900 p-8 text-center shadow-2xl">

        <div className="mb-5 text-6xl">
          🎨
        </div>

        <h2 className="text-3xl font-black">
          {reasonText}
        </h2>

        <p className="mt-6 text-zinc-400">
          The correct word was
        </p>

        <div className="mt-5 rounded-2xl bg-linear-to-r from-violet-600 to-cyan-500 py-4 text-3xl font-black">

          {word}

        </div>

      </div>

    </div>
  );
}

export function GameEndScreen({
  finalScores,
  onPlayAgain,
  isHost,
}) {

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-8">

      <div className="w-full max-w-2xl rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">

        <div className="mb-8 text-center">

          <div className="text-7xl">
            🏆
          </div>

          <h1 className="mt-4 text-4xl font-black">
            Game Over
          </h1>

          <p className="mt-2 text-zinc-400">
            Final Leaderboard
          </p>

        </div>

        <div className="space-y-4">

          {finalScores.map((p, i) => (

            <div
              key={p.id}
              className={`flex items-center rounded-2xl border p-4 transition ${
                i === 0
                  ? "border-yellow-500 bg-yellow-500/10"
                  : "border-zinc-700 bg-zinc-800"
              }`}
            >

              <div className="mr-5 flex h-14 w-14 items-center justify-center rounded-xl bg-zinc-900 text-3xl">

                {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}

              </div>

              <div className="mr-4 text-3xl">
                {p.emoji || "🙂"}
              </div>

              <div className="flex-1">

                <p className="text-lg font-bold">
                  {p.name}
                </p>

                <p className="text-sm text-zinc-400">
                  {p.score} points
                </p>

              </div>

            </div>

          ))}

        </div>

        <div className="mt-8">

          {isHost ? (

            <Button
              onClick={onPlayAgain}
              className="h-14 w-full rounded-2xl bg-linear-to-r from-violet-600 to-cyan-500 text-lg font-semibold"
            >
              Return to Lobby
            </Button>

          ) : (

            <div className="rounded-2xl bg-zinc-800 p-4 text-center text-zinc-400">

              Waiting for host...

            </div>

          )}

        </div>

      </div>

    </div>
  );
}