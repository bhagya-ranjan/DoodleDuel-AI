import TimerRing from './TimerRing';

export default function WordChoiceOverlay({ options, onChoose, phaseEndsAt, totalDurationMs }) {
return (
  <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">

    <div className="w-full max-w-xl rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">

      <div className="mb-8 flex items-center justify-between">

        <div>

          <h2 className="text-3xl font-black">
            Choose a Word
          </h2>

          <p className="mt-2 text-zinc-400">
            Pick one to start drawing
          </p>

        </div>

        <TimerRing
          endsAt={phaseEndsAt}
          totalDurationMs={totalDurationMs}
          size={58}
        />

      </div>

      <div className="grid gap-4">

        {options.map((word) => (

          <button
            key={word}
            onClick={() => onChoose(word)}
            className="group rounded-2xl border border-zinc-700 bg-zinc-800 px-6 py-5 text-left text-xl font-semibold transition-all duration-200 hover:-translate-y-1 hover:border-violet-500 hover:bg-gradient-to-r hover:from-violet-600 hover:to-cyan-500"
          >

            <div className="flex items-center justify-between">

              <span className="capitalize">
                {word}
              </span>

              <span className="text-zinc-400 transition group-hover:text-white">
                →
              </span>

            </div>

          </button>

        ))}

      </div>

    </div>

  </div>
);
}
