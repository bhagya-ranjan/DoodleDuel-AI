const COLORS = ['#0b0e14', '#ff5c5c', '#ffb84d', '#4ade80', '#5cc8ff', '#7c5cff', '#ff7cc8', '#ffffff'];
const SIZES = [3, 6, 12];

export default function Toolbar({ brushColor, setBrushColor, brushSize, setBrushSize, tool, setTool, onClear }) {
return (
  <div className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 shadow-2xl backdrop-blur-xl">

    <div className="flex items-center gap-6">

      {/* Colors */}

      <div className="flex items-center gap-3">

        {COLORS.map((c) => (

          <button
            key={c}
            onClick={() => {
              setBrushColor(c);
              setTool("pen");
            }}
            style={{
              background: c,
              border: c === "#ffffff"
                ? "1px solid rgb(82 82 91)"
                : "none",
            }}
            className={`h-10 w-10 rounded-full transition-all duration-200 hover:scale-110 ${
              brushColor === c && tool === "pen"
                ? "ring-4 ring-violet-500"
                : ""
            }`}
          />

        ))}

      </div>

      <div className="h-10 w-px bg-zinc-700" />

      {/* Brush Size */}

      <div className="flex items-center gap-3">

        {SIZES.map((s) => (

          <button
            key={s}
            onClick={() => setBrushSize(s)}
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
              brushSize === s
                ? "bg-violet-600"
                : "bg-zinc-800 hover:bg-zinc-700"
            }`}
          >

            <div
              className="rounded-full bg-white"
              style={{
                width: s + 2,
                height: s + 2,
              }}
            />

          </button>

        ))}

      </div>

      <div className="h-10 w-px bg-zinc-700" />

      {/* Eraser */}

      <button
        onClick={() => setTool("eraser")}
        className={`rounded-xl px-5 py-3 font-medium transition ${
          tool === "eraser"
            ? "bg-violet-600"
            : "bg-zinc-800 hover:bg-zinc-700"
        }`}
      >
        🧽 Eraser
      </button>

      {/* Clear */}

      <button
        onClick={onClear}
        className="rounded-xl bg-red-600 px-5 py-3 font-medium transition hover:bg-red-500"
      >
        🗑 Clear
      </button>

    </div>

  </div>
);
}
