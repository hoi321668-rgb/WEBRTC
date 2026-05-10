import { useState } from 'react';
import Lobby from './components/Lobby';
import Room from './components/Room';

export default function App() {
  const [roomState, setRoomState] = useState(null); // { roomId, displayName }

  function handleJoin(roomId, displayName) {
    setRoomState({ roomId, displayName });
  }

  function handleLeave() {
    setRoomState(null);
  }

  return (
    <div className="app">
      {!roomState ? (
        <Lobby onJoin={handleJoin} />
      ) : (
        <Room
          roomId={roomState.roomId}
          displayName={roomState.displayName}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
