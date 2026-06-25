import { useEffect, useState, useCallback } from 'react';
import { useSocket } from './hooks/useSocket';
import Home from './components/Home';
import Lobby from './components/Lobby';
import GameScreen from './components/GameScreen';

export default function App() {
  const { socket, status } = useSocket();
  const [room, setRoom] = useState(null);
  const [youAreId, setYouAreId] = useState(null);
  const [settingsBounds, setSettingsBounds] = useState(null);
  const [bootError, setBootError] = useState('');

  const enterRoom = useCallback(({ room: r, youAre, settingsBounds: bounds }) => {
    setRoom(r);
    setYouAreId(youAre);
    if (bounds) setSettingsBounds(bounds);
  }, []);

  useEffect(() => {
    const s = socket.current;
    if (!s) return;
    const onState = (state) => setRoom((prev) => ({ ...prev, ...state }));
    s.on('room:state', onState);
    return () => s.off('room:state', onState);
  }, [socket]);

  useEffect(() => {
    const s = socket.current;
    if (!s) return;
    const onConnectError = () => setBootError('Could not reach the server. Is it running?');
    s.on('connect_error', onConnectError);
    return () => s.off('connect_error', onConnectError);
  }, [socket]);

  if (bootError) {
    return (
      <div className="boot-error">
        <p>{bootError}</p>
        <button className="btn btn--primary" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  if (!room) {
    return <Home socket={socket} status={status} onEnterRoom={enterRoom} />;
  }

  if (room.phase === 'lobby') {
    return <Lobby room={room} youAreId={youAreId} socket={socket} settingsBounds={settingsBounds} />;
  }

  return <GameScreen socket={socket} room={room} youAreId={youAreId} />;
}
