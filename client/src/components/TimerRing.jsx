import { useEffect, useState, useRef } from 'react';

/**
 * Radial countdown ring. Color shifts violet -> amber -> red as time
 * runs low, shared visually with everyone in the room (not just the
 * drawer) so the urgency is a collective experience, not hidden state.
 */
export default function TimerRing({ endsAt, totalDurationMs, size = 56 }) {
  const [tickingMs, setTickingMs] = useState(null);
  const frameRef = useRef(null);

  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const remaining = Math.max(0, endsAt - Date.now());
      setTickingMs(remaining);
      if (remaining > 0) {
        frameRef.current = requestAnimationFrame(tick);
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [endsAt]);

  // When there's no active deadline, show full duration without ever
  // routing that default through state (avoids an extra render on mount).
  const remainingMs = endsAt ? (tickingMs ?? totalDurationMs) : totalDurationMs;
  const fraction = totalDurationMs > 0 ? remainingMs / totalDurationMs : 0;
  const radius = size / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - fraction);

  let color = 'var(--accent)';
  if (fraction < 0.5) color = 'var(--warn)';
  if (fraction < 0.2) color = 'var(--danger)';

  const seconds = Math.ceil(remainingMs / 1000);

return (
  <div
    className="relative flex items-center justify-center"
    style={{ width: size, height: size }}
  >
    <svg
      width={size}
      height={size}
      className="-rotate-90"
    >
      {/* Background Ring */}

      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#27272a"
        strokeWidth="5"
      />

      {/* Progress Ring */}

      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        style={{
          transition:
            "stroke-dashoffset .15s linear, stroke .3s ease",
        }}
      />
    </svg>

    {/* Center Circle */}

    <div className="absolute flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 shadow-lg">

      <span
        className={`text-sm font-bold transition-colors ${
          fraction > 0.5
            ? "text-violet-400"
            : fraction > 0.2
            ? "text-yellow-400"
            : "text-red-400"
        }`}
      >
        {seconds}
      </span>

    </div>
  </div>
);
}
