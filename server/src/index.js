/**
 * Main Server Entry Point
 *
 * Sets up:
 *  1. Express HTTP server (serves built React client in production)
 *  2. Socket.IO signaling for WebRTC negotiation
 *  3. mediasoup SFU workers & routers
 *  4. ngrok tunnel for public access
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const mediasoup = require('mediasoup');
const config = require('./config');
const Room = require('./Room');

// ────────────────────────────────────────────────────────
// Global state
// ────────────────────────────────────────────────────────

/** @type {import('mediasoup').types.Worker[]} */
const workers = [];
let nextWorkerIdx = 0;

/** @type {Map<string, Room>} roomId -> Room */
const rooms = new Map();

// ────────────────────────────────────────────────────────
// Express & Socket.IO
// ────────────────────────────────────────────────────────

const app = express();
const server = http.createServer(app);

// Serve built React client (production mode)
const clientDistPath = path.join(__dirname, '../../client/dist');
app.use(express.static(clientDistPath));
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

const io = new Server(server, {
  cors: {
    origin: function (origin, callback) {
      // Allow all origins (including Ngrok URLs)
      callback(null, true);
    },
    methods: ['GET', 'POST'],
    allowEIO3: true,
    credentials: true,
  },
  transports: ['websocket', 'polling'],
});

// ────────────────────────────────────────────────────────
// mediasoup Workers (one per CPU core, round-robin)
// ────────────────────────────────────────────────────────

async function createWorkers() {
  const numWorkers = Math.min(require('os').cpus().length, 4);
  console.log(`[mediasoup] Creating ${numWorkers} worker(s)...`);

  for (let i = 0; i < numWorkers; i++) {
    const worker = await mediasoup.createWorker({
      logLevel: config.worker.logLevel,
      logTags: config.worker.logTags,
      rtcMinPort: config.worker.rtcMinPort,
      rtcMaxPort: config.worker.rtcMaxPort,
    });

    worker.on('died', () => {
      console.error(`[mediasoup] Worker ${worker.pid} died! Exiting...`);
      process.exit(1);
    });

    workers.push(worker);
    console.log(`[mediasoup] Worker ${worker.pid} created`);
  }
}

/** Round-robin worker selection */
function getNextWorker() {
  const worker = workers[nextWorkerIdx];
  nextWorkerIdx = (nextWorkerIdx + 1) % workers.length;
  return worker;
}

/** Get or create a Room (each room has its own Router) */
async function getOrCreateRoom(roomId) {
  if (rooms.has(roomId)) return rooms.get(roomId);

  const worker = getNextWorker();
  const router = await worker.createRouter({
    mediaCodecs: config.router.mediaCodecs,
  });

  const room = new Room(roomId, router);
  rooms.set(roomId, room);
  console.log(`[Room] Created room "${roomId}"`);
  return room;
}

// ────────────────────────────────────────────────────────
// Socket.IO Signaling
// ────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[Socket] Connected: ${socket.id}`);

  let currentRoomId = null; // track which room this socket is in

  // ── Join Room ──────────────────────────────────────
  socket.on('joinRoom', async ({ roomId, displayName }, callback) => {
    try {
      const room = await getOrCreateRoom(roomId);
      room.addPeer(socket.id, displayName);
      socket.join(roomId);
      currentRoomId = roomId;

      // Return RTP capabilities so client can load its Device,
      // plus a list of existing peers & their producers to consume.
      callback({
        routerRtpCapabilities: room.getRouterRtpCapabilities(),
        existingPeers: room.getExistingPeers(socket.id),
      });

      // Notify others in the room about the new peer
      socket.to(roomId).emit('newPeer', {
        peerId: socket.id,
        displayName,
      });

      console.log(`[Room ${roomId}] "${displayName}" joined (${socket.id})`);
    } catch (err) {
      console.error('[joinRoom]', err);
      callback({ error: err.message });
    }
  });

  // ── Create WebRTC Transport ────────────────────────
  socket.on('createTransport', async ({ direction }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      const transportParams = await room.createTransport(socket.id, direction);
      callback(transportParams);
    } catch (err) {
      console.error('[createTransport]', err);
      callback({ error: err.message });
    }
  });

  // ── Connect Transport (DTLS handshake) ─────────────
  socket.on('connectTransport', async ({ transportId, dtlsParameters }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      await room.connectTransport(socket.id, transportId, dtlsParameters);
      callback({ connected: true });
    } catch (err) {
      console.error('[connectTransport]', err);
      callback({ error: err.message });
    }
  });

  // ── Produce (send audio/video to SFU) ─────────────
  socket.on('produce', async ({ transportId, kind, rtpParameters, appData }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      const producer = await room.produce(
        socket.id, transportId, kind, rtpParameters, appData
      );

      callback({ producerId: producer.id });

      // Broadcast new producer to all other peers in the room
      socket.to(currentRoomId).emit('newProducer', {
        peerId: socket.id,
        producerId: producer.id,
        kind: producer.kind,
        appData: producer.appData,
      });
    } catch (err) {
      console.error('[produce]', err);
      callback({ error: err.message });
    }
  });

  // ── Consume (receive audio/video from SFU) ────────
  socket.on('consume', async ({ producerId, rtpCapabilities }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      const consumerParams = await room.consume(
        socket.id, producerId, rtpCapabilities
      );

      callback(consumerParams);
    } catch (err) {
      console.error('[consume]', err);
      callback({ error: err.message });
    }
  });

  // ── Resume Consumer ────────────────────────────────
  socket.on('resumeConsumer', async ({ consumerId }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      await room.resumeConsumer(socket.id, consumerId);
      callback({ resumed: true });
    } catch (err) {
      console.error('[resumeConsumer]', err);
      callback({ error: err.message });
    }
  });

  // ── Close Producer (e.g. stop screen share) ───────
  socket.on('closeProducer', async ({ producerId }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      room.closeProducer(socket.id, producerId);
      callback({ closed: true });

      // Notify others that this producer is gone
      socket.to(currentRoomId).emit('producerClosed', {
        peerId: socket.id,
        producerId,
      });
    } catch (err) {
      console.error('[closeProducer]', err);
      callback({ error: err.message });
    }
  });

  // ── Produce Data (DataChannel for chat) ────────────
  socket.on('produceData', async ({ transportId, sctpStreamParameters, label, protocol, appData }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      const dataProducer = await room.produceData(
        socket.id, transportId, sctpStreamParameters, label, protocol, appData
      );

      callback({ dataProducerId: dataProducer.id });

      // Notify others about the new data producer
      socket.to(currentRoomId).emit('newDataProducer', {
        peerId: socket.id,
        dataProducerId: dataProducer.id,
      });
    } catch (err) {
      console.error('[produceData]', err);
      callback({ error: err.message });
    }
  });

  // ── Consume Data (receive chat DataChannel) ────────
  socket.on('consumeData', async ({ dataProducerId }, callback) => {
    try {
      const room = rooms.get(currentRoomId);
      if (!room) throw new Error('Not in a room');

      const dataConsumerParams = await room.consumeData(socket.id, dataProducerId);
      callback(dataConsumerParams);
    } catch (err) {
      console.error('[consumeData]', err);
      callback({ error: err.message });
    }
  });

  // ── Disconnect ─────────────────────────────────────
  socket.on('disconnect', () => {
    console.log(`[Socket] Disconnected: ${socket.id}`);

    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    const removed = room.removePeer(socket.id);
    if (removed) {
      // Tell remaining peers this person left and which producers are gone
      socket.to(currentRoomId).emit('peerClosed', {
        peerId: socket.id,
      });
    }

    // Garbage-collect empty rooms
    if (room.isEmpty) {
      room.close();
      rooms.delete(currentRoomId);
      console.log(`[Room] Deleted empty room "${currentRoomId}"`);
    }
  });
});

// ────────────────────────────────────────────────────────
// ngrok tunnel
// ────────────────────────────────────────────────────────

async function startNgrok(port) {
  const authtoken = process.env.NGROK_AUTHTOKEN;
  if (!authtoken) {
    console.log('[ngrok] No NGROK_AUTHTOKEN found. Skipping tunnel.');
    return null;
  }

  try {
    const ngrok = require('@ngrok/ngrok');
    const listener = await ngrok.forward({
      addr: port,
      authtoken,
    });
    const url = listener.url();
    console.log('┌──────────────────────────────────────────────┐');
    console.log(`│  ngrok public URL: ${url}`);
    console.log('│  Share this link so others can join your room │');
    console.log('└──────────────────────────────────────────────┘');
    return url;
  } catch (err) {
    console.error('[ngrok] Failed to start tunnel:', err.message);
    return null;
  }
}

// ────────────────────────────────────────────────────────
// Bootstrap
// ────────────────────────────────────────────────────────

(async () => {
  await createWorkers();

  server.listen(config.port, '0.0.0.0', async () => {
    console.log(`[Server] Listening on http://localhost:${config.port}`);
    await startNgrok(config.port);
  });
})();
