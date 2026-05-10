import { useState } from 'react';

/**
 * Lobby screen – user enters their display name and a room ID
 * to either create or join a conference room.
 */
export default function Lobby({ onJoin }) {
  const [displayName, setDisplayName] = useState('');
  const [roomId, setRoomId] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    const name = displayName.trim();
    const room = roomId.trim();
    if (!name || !room) return;
    onJoin(room, name);
  }

  function generateRoomId() {
    const id = Math.random().toString(36).substring(2, 8).toUpperCase();
    setRoomId(id);
  }

  return (
    <div className="lobby">
      <div className="lobby-card">
        <h1 className="lobby-title">Video Conference</h1>
        <p className="lobby-subtitle">
          Create a new room or join an existing one
        </p>

        <form onSubmit={handleSubmit} className="lobby-form">
          <div className="input-group">
            <label htmlFor="displayName">Your Name</label>
            <input
              id="displayName"
              type="text"
              placeholder="Enter your name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={30}
              autoFocus
            />
          </div>

          <div className="input-group">
            <label htmlFor="roomId">Room ID</label>
            <div className="room-id-row">
              <input
                id="roomId"
                type="text"
                placeholder="e.g. ABC123"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                maxLength={20}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={generateRoomId}
                title="Generate random Room ID"
              >
                New
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={!displayName.trim() || !roomId.trim()}
          >
            Join Room
          </button>
        </form>
      </div>
    </div>
  );
}
