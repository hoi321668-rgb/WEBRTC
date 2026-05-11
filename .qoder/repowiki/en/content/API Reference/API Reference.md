# API Reference

<cite>
**Referenced Files in This Document**
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
- [package.json](file://package.json)
- [index.html](file://index.html)
- [src/main.jsx](file://src/main.jsx)
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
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
10. [Appendices](#appendices)

## Introduction
This document provides a complete API reference for RTC1’s signaling server and WebRTC client. It covers:
- Socket.IO signaling events: join-room, offer, answer, ice-candidate, and server-sent events peer-joined, peer-left, room-full
- WebSocket connection handling and real-time interaction patterns
- WebRTC interfaces: RTCPeerConnection, MediaStream, and RTCDataChannel usage patterns
- Authentication, rate limiting considerations, and error handling strategies
- Client implementation guidelines, debugging tools, monitoring approaches, and performance optimization tips
- Common use cases and integration patterns for reliable real-time communication

## Project Structure
The project consists of:
- A signaling server built with Express and Socket.IO
- A React frontend served by Vite with a reverse proxy to the signaling server
- A WebRTC client that uses STUN for NAT traversal and RTCDataChannel for chat

```mermaid
graph TB
subgraph "Frontend"
A["Browser A<br/>React App"]
B["Browser B<br/>React App"]
C["Vite Dev Server<br/>Port 5173"]
D["Reverse Proxy<br/>/socket.io → :3000"]
end
subgraph "Signaling"
E["Express Server"]
F["Socket.IO Server"]
G["Rooms Map<br/>roomId → Set of socket ids"]
end
subgraph "WebRTC"
H["RTCPeerConnection<br/>STUN: stun.l.google.com:19302"]
I["MediaStream<br/>getUserMedia/getDisplayMedia"]
J["RTCDataChannel<br/>Chat"]
end
A --> C
B --> C
C --> D
D --> E
E --> F
F --> G
A --> H
B --> H
A --> I
B --> I
A --> J
B --> J
```

**Diagram sources**
- [server.js:12-63](file://server.js#L12-L63)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [src/App.jsx:5, 55-109, 127-180:5-109](file://src/App.jsx#L5-L109)

**Section sources**
- [GUIDE.md:3-32](file://GUIDE.md#L3-L32)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [server.js:1-106](file://server.js#L1-L106)

## Core Components
- Signaling server: Manages rooms, forwards signaling messages, and notifies peers of state changes
- Socket.IO client: Connects to the signaling server and handles signaling events
- WebRTC client: Creates RTCPeerConnection, manages MediaStream, and uses RTCDataChannel for chat

Key responsibilities:
- Room management and participant limits
- Forwarding of SDP offers, answers, and ICE candidates
- Real-time chat via RTCDataChannel
- UI state updates for peer connection status and screen sharing

**Section sources**
- [server.js:16-63](file://server.js#L16-L63)
- [src/App.jsx:127-180](file://src/App.jsx#L127-L180)

## Architecture Overview
The signaling server runs on port 3000 and is proxied by Vite on port 5173. Clients connect via HTTPS (via Ngrok) to receive media and exchange signaling messages. WebRTC P2P uses STUN for NAT traversal.

```mermaid
sequenceDiagram
participant ClientA as "Client A"
participant Vite as "Vite Proxy"
participant Server as "Signaling Server"
participant ClientB as "Client B"
ClientA->>Vite : "GET /socket.io"
Vite->>Server : "Proxy WS upgrade"
ClientB->>Vite : "GET /socket.io"
Vite->>Server : "Proxy WS upgrade"
ClientA->>Server : "join-room(roomId)"
Server-->>ClientB : "peer-joined(socketId)"
ClientB->>Server : "join-room(roomId)"
ClientA->>Server : "offer({to, offer})"
Server-->>ClientB : "offer({from, offer})"
ClientB->>Server : "answer({to, answer})"
Server-->>ClientA : "answer({answer})"
ClientA->>Server : "ice-candidate({to, candidate})"
Server-->>ClientB : "ice-candidate({candidate})"
ClientB->>Server : "ice-candidate({to, candidate})"
Server-->>ClientA : "ice-candidate({candidate})"
```

**Diagram sources**
- [server.js:22-52](file://server.js#L22-L52)
- [src/App.jsx:129-156](file://src/App.jsx#L129-L156)

**Section sources**
- [GUIDE.md:18-36](file://GUIDE.md#L18-L36)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)

## Detailed Component Analysis

### Signaling Server API

#### Events and Message Formats
- join-room
  - Client emits: join-room(roomId)
  - Server responds:
    - peer-joined(socketId) to the newly joined peer
    - peer-joined(socketId) to the existing peer in the room
    - room-full to the joining peer if room size reaches 2
- offer
  - Client emits: offer({ to, offer })
  - Server emits: offer({ from, offer }) to the target peer
- answer
  - Client emits: answer({ to, answer })
  - Server emits: answer({ answer }) to the original offerer
- ice-candidate
  - Client emits: ice-candidate({ to, candidate })
  - Server emits: ice-candidate({ from, candidate }) to the target peer
- disconnect
  - Server emits: peer-left(socketId) to remaining peer in the room

Room management:
- Rooms are tracked as roomId → Set of socket ids
- Maximum 2 participants per room enforced

```mermaid
flowchart TD
Start(["join-room(roomId)"]) --> CheckRoom["Lookup room in rooms Map"]
CheckRoom --> SizeLimit{"Room size < 2?"}
SizeLimit --> |No| Full["emit room-full"]
SizeLimit --> |Yes| Add["Add socket to room"]
Add --> Join["socket.join(roomId)"]
Join --> Notify["Notify others with peer-joined(socketId)"]
Full --> End(["Done"])
Notify --> End
```

**Diagram sources**
- [server.js:22-40](file://server.js#L22-L40)

**Section sources**
- [server.js:16-63](file://server.js#L16-L63)

### Socket.IO Client API

#### Connection Handling
- Client connects to the same origin with path /socket.io
- Uses the same origin to work with Ngrok proxy

#### Event Handlers
- peer-joined: Initiates call setup (caller creates offer)
- offer: Handles incoming offer (callee creates answer)
- answer: Applies remote answer
- ice-candidate: Adds received ICE candidates
- peer-left: Cleans up connection and UI state
- room-full: Alerts user and resets UI

#### Real-time Interaction Patterns
- Offer-answer handshake via signaling
- Bidirectional ICE candidate forwarding
- DataChannel-based chat with fallback parsing

```mermaid
sequenceDiagram
participant UI as "UI"
participant PC as "RTCPeerConnection"
participant DC as "RTCDataChannel"
participant SIO as "Socket.IO Client"
UI->>SIO : "join-room(roomId)"
SIO-->>UI : "peer-joined(socketId)"
UI->>PC : "createPeerConnection(remoteId)"
UI->>PC : "createOffer()"
PC-->>UI : "offer"
UI->>SIO : "offer({to, offer})"
SIO-->>UI : "offer({from, offer})"
UI->>PC : "setRemoteDescription(offer)"
UI->>PC : "createAnswer()"
PC-->>UI : "answer"
UI->>SIO : "answer({to, answer})"
SIO-->>UI : "answer({answer})"
UI->>PC : "setRemoteDescription(answer)"
PC-->>UI : "onicecandidate"
UI->>SIO : "ice-candidate({to, candidate})"
SIO-->>UI : "ice-candidate({candidate})"
UI->>PC : "addIceCandidate(candidate)"
UI->>DC : "createDataChannel('chat')"
SIO-->>UI : "ondatachannel"
UI->>DC : "setupDataChannel"
DC-->>UI : "onmessage"
UI->>DC : "send(JSON)"
```

**Diagram sources**
- [src/App.jsx:55-109, 127-180:55-109](file://src/App.jsx#L55-L109)

**Section sources**
- [src/App.jsx:8, 127-180:8-180](file://src/App.jsx#L8-L180)

### WebRTC Interfaces

#### RTCPeerConnection
- ICE servers configured with STUN
- Tracks local stream and adds to peer connection
- Handles onicecandidate, ontrack, onconnectionstatechange
- Creates and receives DataChannel

#### MediaStream
- getUserMedia for camera/mic
- getDisplayMedia for screen sharing
- Replaces video track during screen share
- Stops tracks on cleanup

#### RTCDataChannel
- Caller creates channel named 'chat'
- Callee receives channel via ondatachannel
- Messages are JSON-encoded with type and payload
- Supports chat and screen-status notifications

```mermaid
classDiagram
class RTCPeerConnection {
+onicecandidate
+ontrack
+onconnectionstatechange
+createOffer()
+createAnswer()
+setLocalDescription()
+setRemoteDescription()
+addIceCandidate()
+createDataChannel(label)
+getSenders()
}
class MediaStream {
+getAudioTracks()
+getVideoTracks()
+getTracks()
}
class RTCDataChannel {
+send(data)
+onmessage
+readyState
}
RTCPeerConnection --> MediaStream : "addTrack()"
RTCPeerConnection --> RTCDataChannel : "createDataChannel()"
RTCDataChannel --> RTCPeerConnection : "ondatachannel"
```

**Diagram sources**
- [src/App.jsx:5, 55-109, 111-125:5-125](file://src/App.jsx#L5-L125)

**Section sources**
- [src/App.jsx:5, 55-109, 111-125:5-125](file://src/App.jsx#L5-L125)

### Protocol-Specific Examples

#### Request/Response Schemas
- join-room
  - Request: string roomId
  - Responses:
    - peer-joined(string socketId)
    - room-full()
- offer
  - Request: { to: string, offer: RTCSessionDescriptionInit }
  - Response: { from: string, offer: RTCSessionDescriptionInit }
- answer
  - Request: { to: string, answer: RTCSessionDescriptionInit }
  - Response: { answer: RTCSessionDescriptionInit }
- ice-candidate
  - Request: { to: string, candidate: RTCIceCandidateInit }
  - Response: { from: string, candidate: RTCIceCandidateInit }
- disconnect
  - Response: peer-left(string socketId) to remaining peer

#### Data Validation
- Room size limited to 2 participants
- ICE candidate addition wrapped in try/catch
- DataChannel message parsing with fallback

**Section sources**
- [server.js:22-52](file://server.js#L22-L52)
- [src/App.jsx:146-156, 111-125:146-156](file://src/App.jsx#L146-L156)

### Authentication and Rate Limiting
- No explicit authentication is implemented in the signaling server
- Room capacity acts as a soft rate limit (2 participants)
- Consider adding token-based authentication and per-IP rate limiting for production deployments

**Section sources**
- [server.js:27-30](file://server.js#L27-L30)

### Error Handling Strategies
- ICE errors caught and logged
- room-full alerts user and resets UI
- peer-left cleans up connection and UI state
- getUserMedia errors handled with user feedback

**Section sources**
- [src/App.jsx:150-156, 167-170, 185-198, 158-165:150-198](file://src/App.jsx#L150-L198)

## Dependency Analysis
- Frontend depends on socket.io-client and React
- Signaling server depends on Express, Socket.IO, and ngrok for tunneling
- Vite proxy routes /socket.io to the signaling server

```mermaid
graph LR
FE["Frontend (React)"] --> SIO["socket.io-client"]
FE --> RTC["WebRTC APIs"]
SIO --> SIG["Signaling Server"]
SIG --> EXP["Express"]
SIG --> IO["Socket.IO"]
VITE["Vite Dev Server"] --> PROXY["/socket.io → :3000"]
PROXY --> SIG
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

## Performance Considerations
- Minimize signaling overhead by batching ICE candidates when possible
- Use efficient STUN/TURN configurations for your deployment region
- Monitor peer connection state changes to detect and recover from failures
- Optimize UI rendering by avoiding unnecessary re-renders during rapid ICE updates
- Consider TURN relay for environments with restrictive NATs

## Troubleshooting Guide
Common issues and resolutions:
- Camera/mic not working: Ensure HTTPS (Ngrok) and grant permissions
- Peer cannot connect: Verify identical Room ID and Ngrok tunnel status
- Black video: Some browsers block getUserMedia on HTTP; use HTTPS
- Chat not sending: DataChannel requires active peer connection; wait for both to join
- Room full: Ask the other participant to leave before joining

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)

## Conclusion
RTC1 demonstrates a minimal yet robust signaling and WebRTC stack. The Socket.IO signaling server focuses solely on exchanging SDP and ICE candidates, while the React client manages media and chat via WebRTC primitives. For production, consider adding authentication, rate limiting, TURN relay, and comprehensive logging/metrics.

## Appendices

### Client Implementation Guidelines
- Connect to the same origin with path /socket.io
- Use STUN for ICE; configure TURN if needed
- Implement graceful error handling for ICE and media
- Use DataChannel for low-latency chat; fall back to JSON parsing
- Clean up resources on disconnect

**Section sources**
- [src/App.jsx:8, 5, 55-109, 111-125:8-125](file://src/App.jsx#L8-L125)

### Debugging Tools and Monitoring
- Inspect ICE candidates and connection state in browser DevTools
- Enable verbose logs in the signaling server
- Monitor room occupancy and peer events
- Use network tab to verify WebSocket upgrades and proxy behavior

**Section sources**
- [server.js:19-62](file://server.js#L19-L62)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)

### Integration Patterns
- Single Ngrok URL for both UI and signaling
- 1-on-1 rooms with automatic offer-answer orchestration
- Screen sharing with track replacement and status broadcast
- Glassmorphism UI with responsive layouts and controls

**Section sources**
- [GUIDE.md:67-87](file://GUIDE.md#L67-L87)
- [src/App.jsx:219-266, 268-280, 312-415:219-415](file://src/App.jsx#L219-L415)