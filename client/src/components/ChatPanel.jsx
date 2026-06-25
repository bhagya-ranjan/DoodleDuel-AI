import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function ChatPanel({ socket, messages, players, isGuessingContext, disabled, wordLength }) {
  const [text, setText] = useState('');
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    socket.current.emit('chat:guess', { text: trimmed });
    setText('');
  };

return (
  <div className="flex h-full flex-col rounded-2xl border border-zinc-800 bg-zinc-900/70 backdrop-blur-xl">

    {/* Header */}

    <div className="border-b border-zinc-800 px-5 py-4">

      <div className="flex items-center justify-between">

        <h2 className="text-lg font-bold text-white">
          💬 Chat
        </h2>

        {isGuessingContext && wordLength && (
          <span className="rounded-full bg-violet-500/20 px-3 py-1 text-xs font-semibold text-violet-300">
            {wordLength} Letters
          </span>
        )}

      </div>

    </div>

    {/* Messages */}

    <div
      ref={feedRef}
      className="flex-1 space-y-3 overflow-y-auto px-5 py-5"
    >

      {messages.length === 0 && (

        <div className="rounded-xl border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-500">

          {isGuessingContext
            ? "Guess the word!"
            : "No messages yet"}

        </div>

      )}

      {messages.map((m, i) => (
        <ChatLine
          key={i}
          entry={m}
          players={players}
        />
      ))}

    </div>

    {/* Input */}

    <form
      onSubmit={handleSubmit}
      className="border-t border-zinc-800 p-4"
    >

      <div className="flex gap-3">

        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
          maxLength={60}
          placeholder={
            disabled
              ? "Chat disabled..."
              : isGuessingContext && wordLength
              ? `Guess the ${wordLength} letter word...`
              : "Type a message..."
          }
          className="h-12 rounded-xl border-zinc-700 bg-zinc-800"
        />

        <Button
          type="submit"
          disabled={disabled || !text.trim()}
          className="h-12 rounded-xl bg-linear-to-r from-violet-600 to-cyan-500 px-6"
        >
          Send
        </Button>

      </div>

    </form>

  </div>
);
}

function ChatLine({ entry, players }) {

  if (entry.kind === "system") {
    return (
      <div className="text-center text-xs text-zinc-500">
        {entry.text}
      </div>
    );
  }

  const sender = players?.find((p) => p.id === entry.playerId);

  const emoji = sender?.emoji;

  if (entry.kind === "correct") {
    return (
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">

        {emoji} <strong>{entry.name}</strong> guessed correctly!

        <span className="ml-2 font-bold">
          +{entry.points}
        </span>

      </div>
    );
  }

  if (entry.kind === "close") {
    return (
      <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-300">
        "{entry.text}" is close!
      </div>
    );
  }

  return (

    <div className="flex gap-3 rounded-xl bg-zinc-800/60 p-3">

      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-700 text-lg">
        {emoji || "🙂"}
      </div>

      <div>

        <p className="font-semibold text-white">
          {entry.name}
        </p>

        <p className="mt-1 text-sm text-zinc-300">
          {entry.text}
        </p>

      </div>

    </div>

  );

}
