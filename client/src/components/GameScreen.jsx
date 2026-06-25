import { useEffect, useState } from 'react';
import Canvas from './Canvas';
import Toolbar from './Toolbar';
import PlayerRail from './PlayerRail';
import ChatPanel from './ChatPanel';
import WordChoiceOverlay from './WordChoiceOverlay';
import AIToggle from './AIToggle';
import { RoundEndOverlay, GameEndScreen } from './EndOverlays';
import { WORD_CHOICE_DURATION_MS } from '../constants';

export default function GameScreen({ socket, room, youAreId }) {
  const [wordOptions, setWordOptions] = useState(null);
  const [myWord, setMyWord] = useState(null); // the secret word, known only if I'm drawing
  const [wordLengthHint, setWordLengthHint] = useState(null);
  const [messages, setMessages] = useState([]);
  const [revealInfo, setRevealInfo] = useState(null);
  const [finalScores, setFinalScores] = useState(null);
  const [clearTick, setClearTick] = useState(0);

  const [brushColor, setBrushColor] = useState('#0b0e14');
  const [brushSize, setBrushSize] = useState(6);
  const [tool, setTool] = useState('pen');

  const isDrawer = room.currentDrawerId === youAreId;
  const me = room.players.find((p) => p.id === youAreId);

  useEffect(() => {
    const s = socket.current;
    if (!s) return;

    const onWordOptions = ({ options }) => {
      setRevealInfo(null);
      setWordOptions(options);
      setMyWord(null);
    };
    const onRoundStart = ({ wordLength }) => {
      setWordOptions(null);
      setWordLengthHint(wordLength);
      setRevealInfo(null);
      setClearTick((t) => t + 1);
      setMessages([]);
    };
    const onRoundWord = ({ word }) => setMyWord(word);
    const onRoundEnd = ({ word, reason }) => {
      setRevealInfo({ word, reason });
      setMyWord(null);
      setWordLengthHint(null);
    };
    const onGameEnd = ({ finalScores }) => setFinalScores(finalScores);
    const onChatMessage = (m) => setMessages((prev) => [...prev, { kind: 'message', ...m }]);
    const onChatCorrect = (m) => setMessages((prev) => [...prev, { kind: 'correct', ...m }]);
    const onChatClose = (m) => setMessages((prev) => [...prev, { kind: 'close', ...m }]);
    const onChatSystem = (m) => setMessages((prev) => [...prev, { kind: 'system', ...m }]);
    const onCanvasClear = () => setClearTick((t) => t + 1);

    s.on('word:options', onWordOptions);
    s.on('round:start', onRoundStart);
    s.on('round:word', onRoundWord);
    s.on('round:end', onRoundEnd);
    s.on('game:end', onGameEnd);
    s.on('chat:message', onChatMessage);
    s.on('chat:correct', onChatCorrect);
    s.on('chat:close', onChatClose);
    s.on('chat:system', onChatSystem);
    s.on('canvas:clear', onCanvasClear);

    return () => {
      s.off('word:options', onWordOptions);
      s.off('round:start', onRoundStart);
      s.off('round:word', onRoundWord);
      s.off('round:end', onRoundEnd);
      s.off('game:end', onGameEnd);
      s.off('chat:message', onChatMessage);
      s.off('chat:correct', onChatCorrect);
      s.off('chat:close', onChatClose);
      s.off('chat:system', onChatSystem);
      s.off('canvas:clear', onCanvasClear);
    };
  }, [socket]);

  const handleChooseWord = (word) => {
    socket.current.emit('word:choose', { word });
  };

  const handleClear = () => {
    setClearTick((t) => t + 1);
    socket.current.emit('canvas:clear');
  };

  const handlePlayAgain = () => {
    socket.current.emit('room:playAgain');
    setFinalScores(null);
    // Once the server broadcasts the reset room:state (phase: 'lobby'),
    // App.jsx will render <Lobby> for every player in the room -- no
    // other local cleanup is needed here.
  };

  if (finalScores) {
    return <GameEndScreen finalScores={finalScores} onPlayAgain={handlePlayAgain} isHost={me?.isHost} />;
  }

  const chatPhaseActive = room.phase === 'choosing' || room.phase === 'drawing' || room.phase === 'reveal';
  const chatDisabled = !chatPhaseActive;
  // Only show "guess the word" framing to non-drawers during an active
  // drawing phase -- otherwise it's just open chat (taunts, lobby banter
  // carried over, reactions during reveal).
  const isGuessingContext = isDrawer === false && room.phase === 'drawing';

return (
  <div className="min-h-screen bg-zinc-950 p-5 text-white">

    <div className="mx-auto flex h-[calc(100vh-40px)] max-w-[1800px] gap-5">

      {/* LEFT SIDEBAR */}

      <aside className="w-[320px] rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 backdrop-blur-xl">

        <div className="mb-6 flex items-center justify-between">

          <h2 className="text-2xl font-bold">
            Players
          </h2>

          <AIToggle
            socket={socket}
            isHost={me?.isHost}
            aiActive={room.players.some((p) => p.isAI)}
          />

        </div>

        <PlayerRail
          players={room.players}
          currentDrawerId={room.currentDrawerId}
          correctGuesserIds={room.correctGuesserIds}
          youAreId={youAreId}
          phase={room.phase}
          phaseEndsAt={room.phaseEndsAt}
          totalDurationMs={room.roundDurationMs}
        />

      </aside>

      {/* CENTER */}

      <main className="flex flex-1 flex-col gap-5">

        {/* Canvas */}

        <div className="relative flex-1 rounded-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl">

          <Canvas
            isDrawer={isDrawer && room.phase === "drawing"}
            socket={socket}
            clearSignal={clearTick}
            brushColor={brushColor}
            brushSize={brushSize}
            tool={tool}
          />

          {isDrawer &&
            myWord &&
            room.phase === "drawing" && (

              <div className="absolute left-1/2 top-5 -translate-x-1/2 rounded-full bg-violet-600 px-6 py-3 text-lg font-semibold shadow-xl">

                Draw: {myWord}

              </div>

            )}

          {!isDrawer &&
            wordLengthHint &&
            room.phase === "drawing" && (

              <div className="absolute left-1/2 top-5 flex -translate-x-1/2 gap-2 rounded-full bg-zinc-900/80 px-6 py-3">

                {Array.from({
                  length: wordLengthHint,
                }).map((_, i) => (

                  <div
                    key={i}
                    className="h-1 w-6 rounded-full bg-white"
                  />

                ))}

              </div>

            )}

          {isDrawer &&
            room.phase === "drawing" && (

              <Toolbar
                brushColor={brushColor}
                setBrushColor={setBrushColor}
                brushSize={brushSize}
                setBrushSize={setBrushSize}
                tool={tool}
                setTool={setTool}
                onClear={handleClear}
              />

            )}

          {isDrawer &&
            wordOptions && (

              <WordChoiceOverlay
                options={wordOptions}
                onChoose={handleChooseWord}
                phaseEndsAt={room.phaseEndsAt}
                totalDurationMs={WORD_CHOICE_DURATION_MS}
              />

            )}

          {!isDrawer &&
            wordOptions && (

              <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur">

                <div className="rounded-2xl bg-zinc-900 px-8 py-5 text-lg">

                  Waiting for drawer...

                </div>

              </div>

            )}

          {revealInfo && (
            <RoundEndOverlay
              word={revealInfo.word}
              reason={revealInfo.reason}
            />
          )}

        </div>

      </main>

      {/* CHAT */}

      <aside className="w-90">

        <ChatPanel
          socket={socket}
          messages={messages}
          players={room.players}
          isGuessingContext={isGuessingContext}
          disabled={chatDisabled}
          wordLength={
            isGuessingContext
              ? wordLengthHint
              : null
          }
        />

      </aside>

    </div>

  </div>
);
}
