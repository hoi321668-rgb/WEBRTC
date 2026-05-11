import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

// Track rooms: roomId -> Set of socket ids
const rooms = new Map();

io.on('connection', (socket) => {
  console.log(`[Connect] ${socket.id}`);

  socket.on('join-room', (roomId) => {
    // Limit room to 2 participants (1v1)
    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    const room = rooms.get(roomId);

    if (room.size >= 2) {
      socket.emit('room-full');
      return;
    }

    room.add(socket.id);
    socket.join(roomId);
    socket.roomId = roomId;

    console.log(`[Join] ${socket.id} -> room "${roomId}" (${room.size}/2)`);

    // Notify others in the room that a new peer joined
    socket.to(roomId).emit('peer-joined', socket.id);
  });

  socket.on('offer', ({ to, offer }) => {
    io.to(to).emit('offer', { from: socket.id, offer });
  });

  socket.on('answer', ({ to, answer }) => {
    io.to(to).emit('answer', { from: socket.id, answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    io.to(to).emit('ice-candidate', { from: socket.id, candidate });
  });

  // ── Shared cleanup: remove socket from its room ──
  function removeFromRoom() {
    const roomId = socket.roomId;
    if (!roomId) return;

    if (rooms.has(roomId)) {
      rooms.get(roomId).delete(socket.id);
      console.log(`[Leave] ${socket.id} left room "${roomId}" (${rooms.get(roomId).size}/2)`);

      // Notify remaining peer(s) that this user left
      socket.to(roomId).emit('peer-left', socket.id);

      // If the room is now empty, delete it to free memory
      if (rooms.get(roomId).size === 0) {
        rooms.delete(roomId);
        console.log(`[Room] Room "${roomId}" deleted (empty)`);
      }
    }

    socket.leave(roomId);
    socket.roomId = null;
  }

  // ── Leave room (user clicked End Call / Leave) ──
  socket.on('leave-room', () => {
    console.log(`[leave-room] ${socket.id}`);
    removeFromRoom();
  });

  // ── Disconnect (browser closed, network lost, etc.) ──
  socket.on('disconnect', () => {
    console.log(`[Disconnect] ${socket.id}`);
    removeFromRoom();
  });
});

const PORT = 3000;
httpServer.listen(PORT, () => {
  console.log(`Signaling server running on http://localhost:${PORT}`);

  const ngrokBin = join(__dirname, 'node_modules', 'ngrok', 'bin',
    process.platform === 'win32' ? 'ngrok.exe' : 'ngrok');

  const ngrokProc = spawn(ngrokBin, [
    'http', '5173',
    '--authtoken', process.env.NGROK_AUTHTOKEN,
    '--log', 'stdout'
  ], { windowsHide: true });

  ngrokProc.stdout.on('data', (data) => {
    const lines = data.toString().split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/url=(https:\/\/[^\s]+)/);
      if (match) {
        console.log(`\n🌐 Ngrok tunnel active: ${match[1]}`);
        console.log(`👉 Share this URL with remote peers\n`);
        break;
      }
    }
  });

  ngrokProc.stderr.on('data', (data) => {
    console.error('Ngrok stderr:', data.toString().trim());
  });

  ngrokProc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`Ngrok process exited with code ${code}`);
    }
  });

  process.on('exit', () => ngrokProc.kill());
  process.on('SIGINT', () => {
    ngrokProc.kill();
    process.exit(0);
  });
});
