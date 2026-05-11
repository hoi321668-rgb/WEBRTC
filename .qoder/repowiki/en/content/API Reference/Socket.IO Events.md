# Socket.IO Events

<cite>
**Referenced Files in This Document**
- [server.js](file://server.js)
- [App.jsx](file://src/App.jsx)
- [vite.config.js](file://vite.config.js)
- [GUIDE.md](file://GUIDE.md)
- [package.json](file://package.json)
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
This document describes the Socket.IO signaling protocol used by RTC1 for establishing peer-to-peer connections. It covers all signaling events, their roles, message formats, validation rules, expected responses, and client-side handling patterns. It also documents the connection lifecycle, room management, peer coordination, and practical guidance for clients including error handling, reconnection strategies, rate limiting considerations, security implications, and debugging approaches.

## Project Structure
The signaling server is implemented as a Socket.IO server that runs alongside a Vite development server. The client connects via a WebSocket transport and uses a proxy to route Socket.IO traffic to the signaling server.

```mermaid
graph TB
subgraph "Client (Browser)"
A["React App<br/>src/App.jsx"]
B["Socket.IO Client<br/>socket.io-client"]
end
subgraph "Proxy Layer"
C["Vite Dev Server<br/>vite.config.js"]
end
subgraph "Signaling Server"
D["Express + Socket.IO Server<br/>server.js"]
end
A --> B
B --> C
C --> D
```

**Diagram sources**
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [server.js:12-14](file://server.js#L12-L14)
- [App.jsx:8](file://src/App.jsx#L8)

**Section sources**
- [GUIDE.md:18-32](file://GUIDE.md#L18-L32)
- [vite.config.js:6-18](file://vite.config.js#L6-L18)
- [server.js:1-14](file://server.js#L1-L14)

## Core Components
- Signaling server: Implements room-based signaling and forwards media-related SDP and ICE candidates between peers.
- Client application: Manages WebRTC state, emits signaling events, and reacts to server-emitted events to coordinate peer negotiation.

Key runtime behaviors:
- Room membership is tracked per room identifier with a maximum of two participants.
- Media events are forwarded point-to-point using Socket.IO rooms and targeted emits.
- Disconnection cleans up room membership and notifies remaining peers.

**Section sources**
- [server.js:16-62](file://server.js#L16-L62)
- [App.jsx:127-180](file://src/App.jsx#L127-L180)

## Architecture Overview
The signaling protocol is strictly used for exchanging SDP offers, answers, and ICE candidates. Real-time chat is handled via RTCDataChannel, not the signaling server.

```mermaid
sequenceDiagram
participant A as "Peer A (Caller)"
participant S as "Signaling Server"
participant B as "Peer B (Callee)"
A->>S : "join-room(roomId)"
S-->>B : "peer-joined(A)"
B->>S : "join-room(roomId)"
S-->>A : "peer-joined(B)"
A->>S : "offer({to : B, offer})"
S-->>B : "offer({from : A, offer})"
B->>B : "create answer"
B->>S : "answer({to : A, answer})"
S-->>A : "answer({from : B, answer})"
loop "ICE Candidate Exchange"
A->>S : "ice-candidate({to : B, candidate})"
S-->>B : "ice-candidate({from : A, candidate})"
B->>S : "ice-candidate({to : A, candidate})"
S-->>A : "ice-candidate({from : B, candidate})"
end
Note over A,B : "WebRTC connection established"
```

**Diagram sources**
- [server.js:22-52](file://server.js#L22-L52)
- [App.jsx:129-156](file://src/App.jsx#L129-L156)

## Detailed Component Analysis

### Event: join-room
- Sender: Peer (client)
- Receiver: Signaling server
- Purpose: Attempt to join a room identified by a string roomId. Enforced room size limit is 2 participants.
- Message format:
  - Payload: string roomId
- Validation rules:
  - Must be a non-empty string. The server enforces a maximum of two participants per room.
- Expected responses:
  - On success: No explicit response; the server emits "peer-joined" to the other peer in the room.
  - On failure: Server emits "room-full" to the joining peer.
- Client handling:
  - Emit immediately upon successful capture of local media.
  - Transition to joined state after emitting to ensure peer connection setup occurs after rendering.
- Error handling:
  - If "room-full" is received, revert to lobby state and inform the user.

```mermaid
sequenceDiagram
participant C as "Client"
participant S as "Signaling Server"
C->>S : "join-room(roomId)"
alt "Room has < 2 peers"
S-->>C : "No response"
S-->>OtherPeer : "peer-joined(C)"
else "Room has 2 peers"
S-->>C : "room-full"
end
```

**Diagram sources**
- [server.js:22-40](file://server.js#L22-L40)
- [App.jsx:183-199](file://src/App.jsx#L183-L199)

**Section sources**
- [server.js:22-40](file://server.js#L22-L40)
- [App.jsx:183-199](file://src/App.jsx#L183-L199)

### Event: offer
- Sender: Peer A (caller)
- Receiver: Peer B (callee)
- Purpose: Send the SDP offer from the caller to the callee.
- Message format:
  - Payload: object with keys
    - to: string peer socket id
    - offer: RTCSessionDescriptionInit-like object (SDP)
- Validation rules:
  - to must be a valid socket id of the intended recipient.
  - offer must be a valid SDP description object.
- Expected responses:
  - None; the callee responds with "answer".
- Client handling:
  - Emitted after creating and setting the local offer.
  - Triggered automatically by the server when the callee joins the same room.

```mermaid
sequenceDiagram
participant A as "Peer A (Caller)"
participant S as "Signaling Server"
participant B as "Peer B (Callee)"
A->>S : "offer({to : B, offer})"
S-->>B : "offer({from : A, offer})"
B->>B : "create answer"
B->>S : "answer({to : A, answer})"
S-->>A : "answer({from : B, answer})"
```

**Diagram sources**
- [server.js:42-44](file://server.js#L42-L44)
- [App.jsx:137-144](file://src/App.jsx#L137-L144)

**Section sources**
- [server.js:42-44](file://server.js#L42-L44)
- [App.jsx:137-144](file://src/App.jsx#L137-L144)

### Event: answer
- Sender: Peer B (callee)
- Receiver: Peer A (caller)
- Purpose: Send the SDP answer from the callee to the caller.
- Message format:
  - Payload: object with keys
    - to: string peer socket id
    - answer: RTCSessionDescriptionInit-like object (SDP)
- Validation rules:
  - to must be a valid socket id of the intended recipient.
  - answer must be a valid SDP description object.
- Expected responses:
  - None; the caller sets the remote description locally.
- Client handling:
  - Emitted after creating and setting the local answer.
  - The caller applies the answer as the remote description.

```mermaid
sequenceDiagram
participant A as "Peer A (Caller)"
participant S as "Signaling Server"
participant B as "Peer B (Callee)"
B->>S : "answer({to : A, answer})"
S-->>A : "answer({from : B, answer})"
A->>A : "setRemoteDescription(answer)"
```

**Diagram sources**
- [server.js:46-48](file://server.js#L46-L48)
- [App.jsx:146-148](file://src/App.jsx#L146-L148)

**Section sources**
- [server.js:46-48](file://server.js#L46-L48)
- [App.jsx:146-148](file://src/App.jsx#L146-L148)

### Event: ice-candidate
- Sender: Peer A or Peer B
- Receiver: Peer B or Peer A respectively
- Purpose: Forward ICE candidates between peers to enable NAT traversal.
- Message format:
  - Payload: object with keys
    - to: string peer socket id
    - candidate: RTCIceCandidateInit-like object (ICE candidate)
- Validation rules:
  - to must be a valid socket id of the intended recipient.
  - candidate must be a valid ICE candidate object.
- Expected responses:
  - None; the recipient adds the candidate to their RTCPeerConnection.
- Client handling:
  - Emitted whenever pc.onicecandidate fires with a non-null candidate.
  - The recipient adds the candidate to their peer connection.

```mermaid
sequenceDiagram
participant A as "Peer A"
participant S as "Signaling Server"
participant B as "Peer B"
A->>S : "ice-candidate({to : B, candidate})"
S-->>B : "ice-candidate({from : A, candidate})"
B->>B : "addIceCandidate(candidate)"
```

**Diagram sources**
- [server.js:50-52](file://server.js#L50-L52)
- [App.jsx:62-66](file://src/App.jsx#L62-L66)
- [App.jsx:150-156](file://src/App.jsx#L150-L156)

**Section sources**
- [server.js:50-52](file://server.js#L50-L52)
- [App.jsx:62-66](file://src/App.jsx#L62-L66)
- [App.jsx:150-156](file://src/App.jsx#L150-L156)

### Event: peer-joined
- Sender: Signaling server
- Receiver: Peer in the same room (other peer)
- Purpose: Notify a peer that another peer has joined the room.
- Message format:
  - Payload: string socket id of the newly joined peer
- Validation rules:
  - The payload is a socket id string.
- Expected responses:
  - None; triggers the caller to initiate negotiation.
- Client handling:
  - On reception, the peer creates an RTCPeerConnection and emits "offer".

```mermaid
sequenceDiagram
participant S as "Signaling Server"
participant A as "Peer A"
participant B as "Peer B"
S-->>A : "peer-joined(B)"
A->>A : "createPeerConnection(B)"
A->>S : "offer({to : B, offer})"
```

**Diagram sources**
- [server.js:39-39](file://server.js#L39-L39)
- [App.jsx:129-135](file://src/App.jsx#L129-L135)

**Section sources**
- [server.js:39-39](file://server.js#L39-L39)
- [App.jsx:129-135](file://src/App.jsx#L129-L135)

### Event: peer-left
- Sender: Signaling server
- Receiver: Peers in the same room (excluding the leaving peer)
- Purpose: Notify remaining peers that a peer has disconnected.
- Message format:
  - Payload: string socket id of the leaving peer
- Validation rules:
  - The payload is a socket id string.
- Expected responses:
  - None; the client tears down the peer connection and resets UI state.
- Client handling:
  - On reception, close the peer connection, reset data channels, and clear remote streams.

```mermaid
sequenceDiagram
participant S as "Signaling Server"
participant A as "Peer A"
participant B as "Peer B"
S-->>A : "peer-left(B)"
A->>A : "close peer connection"
A->>A : "reset UI state"
```

**Diagram sources**
- [server.js:59-59](file://server.js#L59-L59)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

**Section sources**
- [server.js:54-62](file://server.js#L54-L62)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

### Event: room-full
- Sender: Signaling server
- Receiver: Peer attempting to join
- Purpose: Indicate that the room has reached capacity (2 participants).
- Message format:
  - Payload: none
- Validation rules:
  - No payload; emitted when the room size is 2.
- Expected responses:
  - None; the client returns to the lobby and informs the user.
- Client handling:
  - On reception, show an alert and revert to the lobby state.

```mermaid
sequenceDiagram
participant S as "Signaling Server"
participant C as "Client"
C->>S : "join-room(roomId)"
S-->>C : "room-full"
C->>C : "alert + return to lobby"
```

**Diagram sources**
- [server.js:27-30](file://server.js#L27-L30)
- [App.jsx:167-170](file://src/App.jsx#L167-L170)

**Section sources**
- [server.js:27-30](file://server.js#L27-L30)
- [App.jsx:167-170](file://src/App.jsx#L167-L170)

## Dependency Analysis
- The client depends on socket.io-client for signaling and on the browser’s WebRTC APIs for media and ICE.
- The proxy configuration ensures Socket.IO WebSocket traffic is routed to the signaling server.
- The signaling server depends on Express and Socket.IO to manage rooms and forward events.

```mermaid
graph LR
Client["Client App<br/>src/App.jsx"] --> IOClient["socket.io-client"]
IOClient --> Proxy["Vite Proxy<br/>vite.config.js"]
Proxy --> Server["Signaling Server<br/>server.js"]
```

**Diagram sources**
- [App.jsx:8](file://src/App.jsx#L8)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [server.js:12-14](file://server.js#L12-L14)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:6-18](file://vite.config.js#L6-L18)
- [server.js:1-14](file://server.js#L1-L14)

## Performance Considerations
- Rate limiting:
  - The signaling server does not implement explicit rate limiting. Clients should throttle ICE candidate emissions to reduce network overhead.
- Bandwidth:
  - ICE candidates are small; the primary load is media. Keep candidate emission minimal and avoid flooding.
- Scalability:
  - Rooms are limited to 2 participants. This simplifies signaling but constrains scalability. For larger groups, consider a centralized SFU or MCU.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Room is full:
  - Cause: Two peers already in the room.
  - Resolution: Ask the other peer to leave or choose a different room.
- Peer cannot connect:
  - Cause: Different room IDs or missing ICE candidates.
  - Resolution: Ensure identical room IDs and stable network connectivity.
- ICE errors:
  - Cause: Malformed or unsupported ICE candidates.
  - Resolution: Validate candidate objects and retry; ignore invalid candidates gracefully.
- DataChannel messages not sent:
  - Cause: DataChannel requires an active peer connection.
  - Resolution: Wait until both peers join and the connection state is connected.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [App.jsx:150-156](file://src/App.jsx#L150-L156)

## Conclusion
RTC1’s signaling protocol is minimal and robust, focusing solely on SDP and ICE exchange while delegating chat to RTCDataChannel. The server enforces a strict 1-on-1 room model, and the client coordinates negotiation automatically upon peer arrival. Following the event specifications and client handling patterns outlined here will ensure reliable signaling and smooth peer-to-peer communication.