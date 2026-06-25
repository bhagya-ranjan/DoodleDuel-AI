import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Host-only control to add/remove the AI player. Used in both the lobby
 * and during active gameplay -- the AI can be toggled at any time, not
 * just before the game starts. `compact` shortens the label for tight
 * layouts (the lobby settings row, which has limited horizontal space
 * at narrow viewport widths).
 */
export default function AIToggle({ socket, isHost, aiActive, compact = false }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  if (!isHost) return null;

  const handleToggle = () => {
    setError('');
    setPending(true);
    socket.current.emit('room:toggleAI', {}, (res) => {
      setPending(false);
      if (!res?.ok) setError(res?.error || 'Could not toggle AI player.');
    });
  };

  const label = pending
    ? '…'
    : aiActive
      ? compact
        ? '✕ Remove'
        : '✕ AI playing'
      : compact
        ? '+ Add'
        : '+ Add AI player';

return (
  <div className="space-y-2">

    <Button
      type="button"
      onClick={handleToggle}
      disabled={pending}
      className={cn(
        "h-11 rounded-xl px-5 font-semibold transition-all duration-200",
        aiActive
          ? "bg-gradient-to-r from-cyan-500 to-violet-600 hover:scale-105"
          : "border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 hover:scale-105"
      )}
      title={
        aiActive
          ? "Remove AI Player"
          : "Add AI Player"
      }
    >

      {pending ? (
        "..."
      ) : aiActive ? (
        <>
          🤖 {compact ? "Remove" : "AI Enabled"}
        </>
      ) : (
        <>
          ➕ {compact ? "Add AI" : "Enable AI"}
        </>
      )}

    </Button>

    {error && (

      <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">

        {error}

      </div>

    )}

  </div>
);
}
