# Video Conference P2P - Usage Guide

## Project Structure

```
RTC1/
├── server.js          # Signaling server (Express + Socket.IO, port 3000)
├── vite.config.js     # Vite dev server + proxy config (port 5173)
├── package.json
├── .env               # NGROK_AUTHTOKEN
├── index.html
└── src/
    ├── main.jsx       # React entry
    ├── App.jsx        # WebRTC logic + UI
    └── App.css        # Styles
```

## Architecture

```
┌─────────────┐   Ngrok Tunnel   ┌───────────────────────────────┐
│  Browser B   │ ◄──────────────► │  Vite Dev Server (:5173)      │
│  (Remote)    │   HTTPS/WSS     │    ├─ /socket.io → proxy ──► │──► Signaling Server (:3000)
└──────┬───────┘                  │    └─ /* → React App          │
       │                          └───────────────────────────────┘
       │  WebRTC P2P (STUN NAT traversal)
       │
┌──────┴───────┐
│  Browser A   │
│  (Local)     │
└──────────────┘
```

- **Socket.IO** is ONLY used for signaling: `join-room`, `offer`, `answer`, `ice-candidate`
- **RTCDataChannel** handles real-time text chat (P2P, no server relay)
- **STUN server** (`stun:stun.l.google.com:19302`) enables NAT traversal

## Step 1: Install Dependencies

```bash
cd RTC1
npm install
```

## Step 2: Start Backend + Frontend

Open **2 terminals**:

**Terminal 1 - Signaling Server:**
```bash
node server.js
# Output: Signaling server running on http://localhost:3000
```

**Terminal 2 - Vite Dev Server:**
```bash
npm run dev
# Output: Local: http://localhost:5173/
```

Or use the combined command:
```bash
npm start
# Runs both concurrently
```

## Step 3: Create Ngrok Tunnel

Open **Terminal 3**:

```bash
ngrok config add-authtoken 38Ht8l18ZoSKuKfz9H8bE8lADuP_6Tu4p8H6E5QWbjvUnmVkM
ngrok http 5173
```

Ngrok will output something like:
```
Forwarding  https://xxxx-xxxx.ngrok-free.app -> http://localhost:5173
```

Copy that `https://xxxx-xxxx.ngrok-free.app` URL.

**Why tunnel port 5173?**
- Vite serves the React frontend on 5173
- `vite.config.js` proxies all `/socket.io` requests to the signaling server on port 3000
- So a single Ngrok URL carries both the UI and the signaling

## Step 4: Test Scenario

### Machine A (Host, on the same computer running the servers)

1. Open browser: `http://localhost:5173`
2. Enter a Room ID, e.g. `demo-room`
3. Click **Join Room**
4. Allow camera/mic permissions
5. You'll see your own video. Status: "Waiting for peer..."

### Machine B (Remote, on another device/network)

1. Open browser: `https://xxxx-xxxx.ngrok-free.app` (the Ngrok URL)
2. If Ngrok shows a warning page, click "Visit Site"
3. Enter the **same** Room ID: `demo-room`
4. Click **Join Room**
5. Allow camera/mic permissions

### Expected Result

- Both users see each other's video in a 50-50 split view
- The "Waiting for peer..." label changes to "Peer"
- You can:
  - **Toggle Mic/Cam** independently
  - **Share Screen** (the sharer's video becomes full-size, the other shrinks to PiP)
  - **Open Chat** panel and send messages via RTCDataChannel (no server relay)

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Camera/mic not working | Check browser permissions, ensure HTTPS (Ngrok provides this) |
| Peer can't connect | Both must use the exact same Room ID. Check Ngrok is running. |
| Video black/no stream | Some browsers block `getUserMedia` on HTTP. Use HTTPS (Ngrok) or localhost. |
| Chat messages not sending | DataChannel requires an active peer connection. Wait until both join. |
| "Room is full" error | Room supports max 2 users. Ask the other person to leave first. |
