# Video Conferencing App – Build Guide

## Architecture Overview

```
Browser (React + mediasoup-client)
   |
   |  Socket.IO (signaling: SDP, ICE, room events)
   |  WebRTC (media: audio/video/screen via SRTP)
   |  SCTP DataChannel (chat messages)
   |
   v
Node.js Server
   ├─ Express          (serves built React app)
   ├─ Socket.IO        (signaling server)
   ├─ mediasoup SFU    (Selective Forwarding Unit – routes media)
   └─ ngrok            (public HTTPS tunnel)
```

**Connection Model – SFU (Selective Forwarding Unit):**
Each client sends its audio/video to the mediasoup server via a single
`WebRtcTransport` (send). The server then forwards each stream to every
other participant via individual `WebRtcTransport` (recv) connections.
This is far more scalable than mesh (P2P) topologies.

---

## Prerequisites

| Requirement | Purpose |
|---|---|
| **Node.js >= 18** | Runtime for both server and client build |
| **Python 3** | Required by mediasoup to compile its C++ worker |
| **C++ Build Tools** | Windows: `Visual Studio Build Tools` with "Desktop development with C++". Linux: `build-essential`. macOS: Xcode Command Line Tools. |

### Windows-specific setup

If you don't have Visual Studio Build Tools, run in an **Administrator** PowerShell:

```powershell
npm install --global windows-build-tools
```

Or install "Build Tools for Visual Studio" from https://visualstudio.microsoft.com/downloads/ and select the **"Desktop development with C++"** workload.

---

## Step 1 – Initialize Project & Install Dependencies

```bash
# From the project root (testcode/)

# Install server dependencies (includes mediasoup – this compiles C++ code)
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### Project Structure

```
testcode/
├── .env                     # ngrok token & config
├── GUIDE.md                 # This file
├── server/
│   ├── package.json
│   └── src/
│       ├── index.js         # Main entry: Express + Socket.IO + mediasoup + ngrok
│       ├── config.js        # mediasoup codecs, transport & worker config
│       └── Room.js          # Room & Peer classes (transport/producer/consumer mgmt)
└── client/
    ├── package.json
    ├── vite.config.js       # Vite config with Socket.IO proxy
    ├── index.html
    └── src/
        ├── main.jsx         # React entry point
        ├── App.jsx          # Root component (Lobby ↔ Room routing)
        ├── App.css          # Global styles (dark theme, video grid, chat)
        └── components/
            ├── Lobby.jsx    # Room creation / join form
            ├── Room.jsx     # Core: mediasoup signaling, produce/consume logic
            ├── VideoGrid.jsx# Renders local + remote video tiles
            ├── Controls.jsx # Mic / Cam / Screen Share / Leave buttons
            └── Chat.jsx     # Chat panel (RTCDataChannel via SCTP)
```

---

## Step 2 – Backend Code Walkthrough

### 2.1 mediasoup Configuration (`server/src/config.js`)

- **Workers**: One mediasoup Worker per CPU core (max 4). Each Worker runs a
  separate C++ process that handles RTP routing.
- **Router**: Created per-room with VP8 (video) and Opus (audio) codecs.
- **WebRtcTransport**: Listens on `0.0.0.0` with SCTP enabled for DataChannel.
  `announcedIp` is auto-detected from the machine's network interfaces.

### 2.2 Room & Peer (`server/src/Room.js`)

- **Room**: Wraps a mediasoup `Router`. Manages a `Map<socketId, Peer>`.
- **Peer**: Holds `sendTransport`, `recvTransport`, and maps of
  `producers`, `consumers`, `dataProducers`, `dataConsumers`.
- Key methods:
  - `createTransport(socketId, direction)` – creates a `WebRtcTransport`
  - `produce(...)` – creates a `Producer` on the peer's send transport
  - `consume(...)` – creates a `Consumer` on the peer's recv transport
  - `produceData(...)` / `consumeData(...)` – SCTP DataChannel for chat

### 2.3 Signaling Server (`server/src/index.js`)

Socket.IO events (request → response via acknowledgment callbacks):

| Event | Direction | Purpose |
|---|---|---|
| `joinRoom` | Client → Server | Join/create room, get RTP capabilities |
| `createTransport` | Client → Server | Create send or recv WebRtcTransport |
| `connectTransport` | Client → Server | DTLS handshake |
| `produce` | Client → Server | Start sending audio/video/screen |
| `consume` | Client → Server | Start receiving a remote producer |
| `resumeConsumer` | Client → Server | Unpause a consumer after setup |
| `closeProducer` | Client → Server | Stop screen share |
| `produceData` | Client → Server | Create DataProducer for chat |
| `consumeData` | Client → Server | Create DataConsumer for chat |
| `newPeer` | Server → Clients | A new participant joined |
| `newProducer` | Server → Clients | A participant started sending media |
| `newDataProducer` | Server → Clients | A participant opened a chat channel |
| `producerClosed` | Server → Clients | A producer was closed |
| `peerClosed` | Server → Clients | A participant left |

---

## Step 3 – Frontend Code Walkthrough

### 3.1 Connection Flow (`Room.jsx`)

```
1. Socket.IO connect
2. emit('joinRoom') → receive routerRtpCapabilities + existingPeers
3. new Device().load(routerRtpCapabilities)
4. emit('createTransport', 'send') → create local sendTransport
5. emit('createTransport', 'recv') → create local recvTransport
6. getUserMedia() → produce audio & video through sendTransport
7. produceData() → open DataChannel for chat
8. For each existing peer's producers → consume through recvTransport
9. Listen for newProducer / newDataProducer → consume dynamically
```

### 3.2 Screen Sharing

Uses `navigator.mediaDevices.getDisplayMedia()` to capture the screen.
The captured track is produced through the same `sendTransport` with
`appData: { share: true }` so remote peers can distinguish it from the
camera feed. When the user clicks the browser's "Stop Sharing" button,
the producer is closed and other peers are notified via `closeProducer`.

### 3.3 Chat via RTCDataChannel

Chat uses mediasoup's SCTP DataChannel support:
- Each peer creates a `DataProducer` on their send transport
- Other peers create `DataConsumer`s to receive messages
- Messages are JSON strings: `{ sender, message, timestamp }`
- Data flows through the SFU (not peer-to-peer), which is the correct
  architecture for an SFU model

### 3.4 Video Grid (`VideoGrid.jsx`)

Dynamic CSS Grid layout:
- 1 participant: 1 column
- 2 participants: 2 columns
- 3–4 participants: 2 columns
- 5–9 participants: 3 columns
- 10+ participants: 4 columns

Screen share tracks get `grid-column: span 2` for emphasis.

---

## Step 4 – Running the Application

### Development Mode (with hot reload)

Open **two terminals**:

```bash
# Terminal 1 – Start the backend
cd server
npm run dev

# Terminal 2 – Start the Vite dev server
cd client
npm run dev
```

Open `http://localhost:5173` in your browser. The Vite dev server proxies
Socket.IO requests to the backend on port 3000.

### Production Mode (with ngrok)

```bash
# 1. Build the React client
cd client
npm run build

# 2. Start the server (serves built client + signaling + SFU + ngrok)
cd ../server
npm start
```

The server will:
1. Start on `http://localhost:3000`
2. Automatically create an ngrok HTTPS tunnel
3. Print the public ngrok URL in the console

Share the ngrok URL with others to join your room.

### ngrok Configuration

The ngrok auth token is stored in `.env`:

```
NGROK_AUTHTOKEN=your_token_here
```

The server reads this and creates a tunnel automatically.
If `NGROK_AUTHTOKEN` is not set, the server still works on localhost.

---

## Important Notes

### Network & NAT Traversal

- **Same network (LAN)**: Everything works out of the box. mediasoup
  announces your local IP and peers can reach the SFU directly.
- **Internet via ngrok**: ngrok tunnels HTTP/WebSocket traffic (signaling).
  However, WebRTC media uses UDP which ngrok does not tunnel. For full
  internet connectivity, you need either:
  - A server with a **public IP** (cloud VM)
  - A **TURN server** for NAT traversal (e.g., coturn)
  - Set `ANNOUNCED_IP` in `.env` to your public IP

### Error Handling

- Transport DTLS failures are caught and the transport is auto-closed
- Socket disconnection triggers full peer cleanup and resource release
- Camera/mic permission denied is handled gracefully (avatar shown)
- Empty rooms are garbage-collected automatically

### Firewall

Ensure UDP ports `40000–49999` are open for mediasoup RTP traffic.
TCP port `3000` (or your configured PORT) for HTTP + WebSocket.
