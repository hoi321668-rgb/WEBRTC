# Socket.IO Signaling Mechanism

<cite>
**Referenced Files in This Document**
- [server.js](file://server.js)
- [src/App.jsx](file://src/App.jsx)
- [vite.config.js](file://vite.config.js)
- [package.json](file://package.json)
- [index.html](file://index.html)
- [GUIDE.md](file://GUIDE.md)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction
This document explains RTC1’s Socket.IO-based signaling mechanism that coordinates WebRTC peer-to-peer connections. It covers the signaling protocol, room-based peer management with capacity limits, event definitions and message formats, bidirectional communication flows, and the integration between Socket.IO and WebRTC lifecycle. It also provides practical guidance for client-side event listeners, message emission patterns, error handling, connection management, room coordination, graceful disconnection, and the correct signaling sequence for successful peer connection establishment.

## Project Structure
The project consists of:
- A signaling server built with Express and Socket.IO that manages rooms and forwards signaling messages.
- A React-based client that establishes WebRTC connections and uses Socket.IO for signaling.
- A Vite development server with a proxy to route Socket.IO traffic to the signaling server.
- An optional Ngrok tunnel to expose the development environment securely over HTTPS.

```mermaid
graph TB
subgraph "Development Environment"
A["Vite Dev Server (:5173)"]
B["Socket.IO Proxy (/socket.io → :3000)"]
C["Signaling Server (:3000)"]
end
subgraph "Clients"
D["Browser A (Local)"]
E["Browser B (Remote)"]
end
D --> |"HTTPS/WSS"| A
E --> |"HTTPS/WSS"| A
A --> B
B --> C
C --> |"Broadcast to room"| D
C --> |"Direct to peer"| E
```

**Diagram sources**
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [server.js:12-14](file://server.js#L12-L14)
- [GUIDE.md:20-32](file://GUIDE.md#L20-L32)

**Section sources**
- [GUIDE.md:3-16](file://GUIDE.md#L3-L16)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:1-28](file://package.json#L1-L28)

## Core Components
- Signaling Server (server.js): Manages rooms, enforces capacity limits, and forwards signaling messages between peers.
- Client Application (src/App.jsx): Establishes RTCPeerConnection, handles media streams, and emits/receives Socket.IO signaling events.
- Vite Proxy (vite.config.js): Routes Socket.IO WebSocket traffic to the signaling server.
- Runtime Dependencies (package.json): Socket.IO server and client libraries, Express, CORS, dotenv, ngrok.

Key responsibilities:
- Room management: Track participants per room and enforce a maximum of two peers.
- Message forwarding: Relay offers, answers, ICE candidates, and room events.
- Graceful handling: Notify peers on disconnect and clean up room state.

**Section sources**
- [server.js:16-63](file://server.js#L16-L63)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:12-26](file://package.json#L12-L26)

## Architecture Overview
The signaling server acts as a message broker for WebRTC setup. Clients join a room by emitting a join request. Upon peer discovery, the first peer to join creates an offer; the second peer responds with an answer. ICE candidates are exchanged bidirectionally. When a peer leaves, the server notifies the remaining peer and cleans up room state.

```mermaid
sequenceDiagram
participant A as "Client A"
participant S as "Signaling Server"
participant B as "Client B"
A->>S : "join-room(roomId)"
B->>S : "join-room(roomId)"
S-->>A : "peer-joined(peerId_B)"
A->>S : "offer({to : peerId_B, offer})"
S-->>B : "offer({from : peerId_A, offer})"
B->>S : "answer({to : peerId_A, answer})"
S-->>A : "answer({answer})"
loop ICE Candidate Exchange
A->>S : "ice-candidate({to : peerId_B, candidate})"
S-->>B : "ice-candidate({from : peerId_A, candidate})"
B->>S : "ice-candidate({to : peerId_A, candidate})"
S-->>A : "ice-candidate({from : peerId_B, candidate})"
end
Note over A,B : "RTCPeerConnection established"
B->>S : "disconnect"
S-->>A : "peer-left(peerId_B)"
```

**Diagram sources**
- [server.js:22-52](file://server.js#L22-L52)
- [src/App.jsx:128-180](file://src/App.jsx#L128-L180)

## Detailed Component Analysis

### Signaling Server (server.js)
Responsibilities:
- Maintain room membership with a map of room IDs to sets of socket IDs.
- Enforce a 2-participant limit per room.
- Join sockets to rooms and broadcast room events.
- Forward signaling messages to specific peers.
- Clean up room state on disconnect.

Room management and capacity:
- Rooms are tracked as a map from room ID to a set of socket IDs.
- On join, if the room size reaches two, the joining socket receives a room-full notification and is not added to the room.
- When a socket disconnects, remove it from the room and notify remaining peers.

Signaling event handling:
- join-room: Validates capacity, joins the room, stores room ID on the socket, and notifies others.
- offer: Forwards offer to the specified peer.
- answer: Forwards answer to the specified peer.
- ice-candidate: Forwards ICE candidate to the specified peer.
- disconnect: Removes socket from room and notifies others.

```mermaid
flowchart TD
Start(["join-room(roomId)"]) --> CheckRoom["Check rooms.has(roomId)"]
CheckRoom --> InitRoom["rooms.set(roomId, new Set())"]
CheckRoom --> GetRoom["const room = rooms.get(roomId)"]
InitRoom --> GetRoom
GetRoom --> SizeCheck{"room.size >= 2?"}
SizeCheck --> |Yes| EmitFull["socket.emit('room-full')"]
SizeCheck --> |No| AddSocket["room.add(socket.id)"]
AddSocket --> JoinRoom["socket.join(roomId)"]
JoinRoom --> StoreId["socket.roomId = roomId"]
StoreId --> NotifyOthers["socket.to(roomId).emit('peer-joined', socket.id)"]
EmitFull --> End(["Exit"])
NotifyOthers --> End
```

**Diagram sources**
- [server.js:22-40](file://server.js#L22-L40)

**Section sources**
- [server.js:16-63](file://server.js#L16-L63)

### Client Application (src/App.jsx)
Responsibilities:
- Initialize Socket.IO connection to the same origin with the Socket.IO path configured for proxying.
- Manage media streams, RTCPeerConnection, and RTCDataChannel for chat.
- Emit signaling events and handle incoming events to establish WebRTC connectivity.
- Handle UI state transitions for lobby, conference view, controls, and chat.

Connection lifecycle:
- Media acquisition: On join, request camera and microphone permissions and store the stream.
- Offer creation: When a peer joins the room, create a peer connection and offer, then emit the offer.
- Answer handling: When receiving an offer, create an answer and emit it back.
- ICE candidate exchange: Emit local ICE candidates and add received ICE candidates to the peer connection.
- State updates: Update UI when peer connects/disconnects and when screen sharing starts/ends.

```mermaid
sequenceDiagram
participant UI as "UI Layer"
participant PC as "RTCPeerConnection"
participant DC as "RTCDataChannel"
participant SIO as "Socket.IO Client"
UI->>SIO : "join-room(roomId)"
SIO-->>UI : "peer-joined(remoteId)"
UI->>PC : "createPeerConnection(remoteId)"
UI->>PC : "createOffer()"
UI->>SIO : "offer({to : remoteId, offer})"
SIO-->>UI : "answer({answer})"
UI->>PC : "setRemoteDescription(answer)"
SIO-->>UI : "ice-candidate({candidate})"
UI->>PC : "addIceCandidate(candidate)"
UI->>DC : "createDataChannel('chat')"
SIO-->>UI : "ondatachannel"
UI->>DC : "setupDataChannel()"
```

**Diagram sources**
- [src/App.jsx:128-180](file://src/App.jsx#L128-L180)
- [src/App.jsx:55-109](file://src/App.jsx#L55-L109)

Client-side event handlers and emissions:
- peer-joined: Create peer connection, create offer, set local description, emit offer.
- offer: Set remote description, create answer, set local description, emit answer.
- answer: Set remote description.
- ice-candidate: Add ICE candidate to peer connection.
- peer-left: Close peer connection, reset UI state.
- room-full: Alert user and reset joined state.

Room join flow:
- Acquire media stream.
- Emit join-room with trimmed room ID.
- Set joined state after emitting join to ensure peer connection setup occurs after rendering.

```mermaid
flowchart TD
JoinClick["User clicks Join Room"] --> Validate["Validate roomId"]
Validate --> |Invalid| Exit["Exit"]
Validate --> |Valid| GetUserMedia["navigator.mediaDevices.getUserMedia(video,audio)"]
GetUserMedia --> StreamOK{"Got stream?"}
StreamOK --> |No| Alert["Alert permission error"]
StreamOK --> |Yes| EmitJoin["socket.emit('join-room', roomId)"]
EmitJoin --> SetJoined["setJoined(true)"]
SetJoined --> End(["Conference View Mounted"])
Alert --> End
```

**Diagram sources**
- [src/App.jsx:183-199](file://src/App.jsx#L183-L199)

**Section sources**
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)

### Vite Proxy Configuration (vite.config.js)
Purpose:
- Route all Socket.IO WebSocket traffic from the frontend to the signaling server running on port 3000.
- Enable secure WSS connections through the Ngrok tunnel.

Behavior:
- Proxies /socket.io to http://localhost:3000 with WebSocket support and origin change enabled.

**Section sources**
- [vite.config.js:10-16](file://vite.config.js#L10-L16)

### Package Dependencies (package.json)
Runtime and development dependencies include:
- socket.io and socket.io-client for signaling.
- express and cors for the signaling server.
- dotenv for environment variables.
- ngrok for tunneling during development.

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)

## Dependency Analysis
High-level dependencies:
- The client depends on socket.io-client and React for UI and signaling.
- The server depends on express, socket.io, and child_process/ngrok for tunneling.
- Vite proxy depends on the server listening on port 3000.

```mermaid
graph LR
Client["Client App (src/App.jsx)"] --> SIOClient["socket.io-client"]
Client --> React["React"]
Client --> RTC["WebRTC APIs"]
Server["Signaling Server (server.js)"] --> Express["express"]
Server --> SIOServer["socket.io"]
Server --> Ngrok["ngrok (child_process)"]
Vite["Vite Dev Server (vite.config.js)"] --> Proxy["Proxy /socket.io → :3000"]
Proxy --> Server
```

**Diagram sources**
- [src/App.jsx:1-4](file://src/App.jsx#L1-L4)
- [server.js:1-8](file://server.js#L1-L8)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:12-26](file://package.json#L12-L26)

**Section sources**
- [src/App.jsx:1-4](file://src/App.jsx#L1-L4)
- [server.js:1-8](file://server.js#L1-L8)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:12-26](file://package.json#L12-L26)

## Performance Considerations
- Room capacity: Enforced at the server level to prevent overload and ensure predictable signaling overhead.
- ICE candidate batching: The client emits candidates as they arrive; the server forwards them immediately to minimize latency.
- Data channel: Text chat uses RTCDataChannel, avoiding server relay and reducing bandwidth.
- STUN usage: Google STUN server is used to improve NAT traversal reliability.
- Cleanup: Properly close peer connections and stop media tracks on unmount and disconnect to free resources.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Camera/microphone not working: Ensure HTTPS (Ngrok) and grant browser permissions.
- Peer cannot connect: Verify both clients use the exact same room ID and that the signaling server is reachable.
- Black/no video: Some browsers block getUserMedia on HTTP; use HTTPS or localhost.
- Chat not sending: DataChannel requires an active peer connection; wait until both peers join.
- “Room is full” error: Rooms support a maximum of two participants; ask the other peer to leave.

Operational tips:
- Use the Ngrok tunnel URL for remote access; the Vite proxy forwards Socket.IO to the signaling server.
- Confirm the signaling server logs show “peer-joined” and “peer-left” events when peers enter/leave a room.
- Ensure ICE candidates are flowing in both directions; failures to add candidates will cause connection delays.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [server.js:27-30](file://server.js#L27-L30)
- [src/App.jsx:150-156](file://src/App.jsx#L150-L156)

## Conclusion
RTC1’s signaling mechanism uses Socket.IO to coordinate WebRTC setup in a room-based model with strict capacity limits. The client emits and listens to signaling events while the server forwards messages and maintains room state. The integration with Vite and Ngrok ensures a seamless development and testing experience. Following the documented signaling sequence and handling errors gracefully leads to reliable peer-to-peer connections with efficient media and chat delivery.