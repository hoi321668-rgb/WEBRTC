# Project Overview

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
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

## Introduction
RTC1 is a real-time communication platform built with WebRTC that enables secure, peer-to-peer 1-on-1 video conferencing directly in modern browsers. The platform emphasizes privacy and low-latency communication by routing media streams directly between peers while using a lightweight signaling server to coordinate connections.

The project delivers essential collaboration features including:
- Real-time 1-on-1 video calling with camera and microphone controls
- Screen sharing with automatic layout switching between pip and main view modes
- Real-time text chat via RTCDataChannel (peer-to-peer, no server relay)
- Responsive lobby interface with room-based session management
- Glassmorphism UI with intuitive controls and visual feedback

Target audience includes developers seeking a minimal WebRTC implementation, educators requiring simple video conferencing solutions, and teams needing privacy-focused collaboration tools. The platform is particularly suited for scenarios where direct peer-to-peer communication is preferred over centralized media servers.

Core value propositions:
- Zero-trust architecture: media bypasses central servers, reducing attack surface
- Low latency: direct peer-to-peer media paths minimize buffering and delays
- Privacy-first: sensitive conversations remain between participants
- Developer-friendly: clean, modular codebase with clear separation of concerns
- Cross-platform: works across modern browsers without additional plugins

## Project Structure
The project follows a clean, layered architecture with clear separation between frontend and backend components:

```mermaid
graph TB
subgraph "Frontend Layer"
A[src/main.jsx<br/>React Entry Point]
B[src/App.jsx<br/>WebRTC Logic + UI]
C[src/App.css<br/>Styling + Layout]
D[index.html<br/>HTML Shell]
end
subgraph "Backend Layer"
E[server.js<br/>Signaling Server]
F[vite.config.js<br/>Dev Server + Proxy]
end
subgraph "External Services"
G[Ngrok Tunnel<br/>HTTPS/WSS Proxy]
H[STUN Server<br/>NAT Traversal]
end
A --> B
B --> C
B --> D
B --> E
E --> G
B --> H
```

**Diagram sources**
- [src/main.jsx:1-10](file://src/main.jsx#L1-L10)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)
- [src/App.css:1-408](file://src/App.css#L1-L408)
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

**Section sources**
- [package.json:1-28](file://package.json#L1-L28)
- [GUIDE.md:3-16](file://GUIDE.md#L3-L16)

## Core Components
The platform consists of three primary components working in concert:

### Signaling Server (server.js)
A lightweight Express server powered by Socket.IO that manages WebRTC signaling exchanges. It maintains room state, coordinates peer connections, and handles ICE candidate relay. The server enforces 1-on-1 room limits and provides automatic cleanup on peer disconnect.

Key responsibilities:
- Room management with participant limits (max 2)
- Signaling message routing (offer/answer/ICE candidates)
- Peer lifecycle management and notifications
- Integrated Ngrok tunnel management for external access

### Frontend Application (src/App.jsx)
A React-based interface implementing complete WebRTC functionality with a focus on user experience. The component manages:
- Media stream acquisition and control
- RTCPeerConnection lifecycle and state management
- RTCDataChannel setup for real-time chat
- Screen sharing with dynamic layout switching
- Real-time UI updates based on connection state

### Development Infrastructure
Vite provides the development server with WebSocket proxy configuration, while Ngrok enables secure external access during development. The HTML shell loads the React application and fonts for optimal presentation.

**Section sources**
- [server.js:16-63](file://server.js#L16-L63)
- [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- [vite.config.js:4-18](file://vite.config.js#L4-L18)

## Architecture Overview
RTC1 employs a hybrid architecture combining traditional WebRTC peer-to-peer media streaming with minimal signaling infrastructure:

```mermaid
sequenceDiagram
participant ClientA as "Browser A<br/>(Local)"
participant Signaling as "Signaling Server<br/>(server.js)"
participant ClientB as "Browser B<br/>(Remote)"
participant STUN as "STUN Server<br/>(NAT Traversal)"
ClientA->>Signaling : join-room(roomId)
ClientB->>Signaling : join-room(roomId)
Signaling-->>ClientA : peer-joined(socketId_B)
Signaling-->>ClientB : peer-joined(socketId_A)
Note over ClientA,ClientB : WebRTC Offer/Answer Exchange
ClientA->>Signaling : offer({to : socketId_B, offer})
Signaling-->>ClientB : offer({from : socketId_A, offer})
ClientB->>Signaling : answer({to : socketId_A, answer})
Signaling-->>ClientA : answer({from : socketId_B, answer})
Note over ClientA,ClientB : ICE Candidate Relay
ClientA->>Signaling : ice-candidate({to : socketId_B, candidate})
Signaling-->>ClientB : ice-candidate({from : socketId_A, candidate})
Note over ClientA,ClientB : Media Stream Establishment
ClientA->>STUN : STUN Discovery
ClientB->>STUN : STUN Discovery
STUN-->>ClientA : STUN Response
STUN-->>ClientB : STUN Response
ClientA->>ClientB : Media Streams (P2P)
ClientB->>ClientA : Media Streams (P2P)
Note over ClientA,ClientB : RTCDataChannel Chat
ClientA->>ClientB : Chat Messages (P2P)
ClientB->>ClientA : Chat Messages (P2P)
```

**Diagram sources**
- [server.js:19-62](file://server.js#L19-L62)
- [src/App.jsx:127-180](file://src/App.jsx#L127-L180)

The architecture ensures that:
- Media streams travel directly between peers (zero-trust)
- Signaling messages are minimal and ephemeral
- NAT traversal is handled through STUN servers
- RTCDataChannel provides encrypted, peer-to-peer messaging
- Room-based session management prevents conflicts

**Section sources**
- [GUIDE.md:18-37](file://GUIDE.md#L18-L37)
- [src/App.jsx:5,8:5-8](file://src/App.jsx#L5-L8)

## Detailed Component Analysis

### Signaling Server Implementation
The server implements a robust room-based signaling system with careful state management:

```mermaid
classDiagram
class SignalingServer {
+Map rooms
+Server io
+handleConnection(socket)
+handleJoinRoom(socket, roomId)
+handleOffer(socket, payload)
+handleAnswer(socket, payload)
+handleIceCandidate(socket, payload)
+handleDisconnect(socket)
+cleanupRoom(roomId, socketId)
}
class RoomState {
+Set socketIds
+String id
+addParticipant(socketId)
+removeParticipant(socketId)
+isFull() boolean
}
class SocketEventHandlers {
+on('join-room')
+on('offer')
+on('answer')
+on('ice-candidate')
+on('disconnect')
}
SignalingServer --> RoomState : manages
SignalingServer --> SocketEventHandlers : registers
```

**Diagram sources**
- [server.js:16-63](file://server.js#L16-L63)

Key architectural decisions:
- Room-based participant limiting ensures 1-on-1 quality
- Socket.IO event-driven architecture provides clean separation of concerns
- Automatic cleanup prevents memory leaks and stale connections
- CORS configuration enables flexible deployment options

### WebRTC Client Implementation
The frontend manages complete WebRTC lifecycle with sophisticated state handling:

```mermaid
flowchart TD
Start([User Joins Room]) --> GetMedia["Acquire Media Streams<br/>(camera + mic)"]
GetMedia --> CreatePC["Create RTCPeerConnection<br/>with STUN Server"]
CreatePC --> SetupDC["Setup RTCDataChannel<br/>(Chat Channel)"]
SetupDC --> WaitPeer["Wait for Peer<br/>via Socket.IO"]
WaitPeer --> PeerJoined{"Peer Joined?"}
PeerJoined --> |Yes| CreateOffer["Caller Creates Offer"]
PeerJoined --> |No| WaitPeer
CreateOffer --> SendOffer["Send Offer via Socket.IO"]
SendOffer --> ReceiveOffer["Receive Offer"]
ReceiveOffer --> CreateAnswer["Callee Creates Answer"]
CreateAnswer --> SendAnswer["Send Answer via Socket.IO"]
SendAnswer --> ReceiveAnswer["Receive Answer"]
ReceiveAnswer --> ICECandidates["Exchange ICE Candidates"]
ICECandidates --> Connected{"Connection<br/>Established?"}
Connected --> |Yes| EnableFeatures["Enable Features:<br/>- Screen Share<br/>- Chat<br/>- Controls"]
Connected --> |No| ICECandidates
EnableFeatures --> MediaStreams["Media Streams Active"]
MediaStreams --> ScreenShare{"Screen Share<br/>Requested?"}
ScreenShare --> |Yes| ReplaceTrack["Replace Video Track<br/>with Screen Stream"]
ScreenShare --> |No| Chat{"Chat Message<br/>Sent?"}
Chat --> |Yes| SendChat["Send via RTCDataChannel"]
Chat --> |No| MediaStreams
ReplaceTrack --> MediaStreams
```

**Diagram sources**
- [src/App.jsx:182-287](file://src/App.jsx#L182-L287)

Advanced features include:
- Dynamic layout switching between pip and main view modes
- Intelligent screen sharing detection using track metadata
- Real-time connection state monitoring and UI feedback
- Graceful degradation when peers disconnect

### UI/UX Architecture
The application implements a glassmorphism design system optimized for video conferencing:

```mermaid
graph LR
subgraph "Layout System"
A[Lobby View<br/>Simple Input]
B[Conference View<br/>Grid Layout]
C[Screen Share Mode<br/>Column Layout]
end
subgraph "Control System"
D[Camera/Mic Toggle<br/>Visual Feedback]
E[Screen Share Button<br/>Dynamic State]
F[Chat Panel<br/>Slide-out Interface]
end
subgraph "State Management"
G[Connection State<br/>Peer Connected]
H[Sharing State<br/>Local/Remote]
I[UI Visibility<br/>Responsive Layout]
end
A --> B
B --> C
D --> G
E --> H
F --> I
```

**Diagram sources**
- [src/App.jsx:292-415](file://src/App.jsx#L292-L415)
- [src/App.css:113-265](file://src/App.css#L113-L265)

**Section sources**
- [server.js:19-62](file://server.js#L19-L62)
- [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- [src/App.css:1-408](file://src/App.css#L1-L408)

## Dependency Analysis
The project maintains minimal dependencies for maximum reliability and security:

```mermaid
graph TB
subgraph "Runtime Dependencies"
A[express ^4.21.2<br/>HTTP Server]
B[socket.io ^4.8.1<br/>WebSocket Library]
C[cors ^2.8.5<br/>CORS Middleware]
D[ngrok ^5.0.0-beta.2<br/>Tunnel Service]
E[dotenv ^17.4.2<br/>Environment Variables]
end
subgraph "Development Dependencies"
F[react ^18.3.1<br/>UI Library]
G[react-dom ^18.3.1<br/>DOM Renderer]
H[@vitejs/plugin-react ^4.3.4<br/>Build Plugin]
I[socket.io-client ^4.8.1<br/>Client Library]
J[vite ^6.0.0<br/>Build Tool]
K[concurrently ^9.1.2<br/>Parallel Execution]
end
subgraph "Application Code"
L[server.js<br/>Signaling Server]
M[src/App.jsx<br/>WebRTC Client]
N[vite.config.js<br/>Dev Configuration]
end
A --> L
B --> L
C --> L
D --> L
E --> L
F --> M
G --> M
H --> N
I --> M
J --> N
K --> N
L --> M
N --> M
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)

Key dependency characteristics:
- Production dependencies are intentionally minimal (4 packages)
- Development dependencies support modern React development workflow
- No third-party WebRTC libraries are used, leveraging native browser APIs
- Socket.IO is used exclusively for signaling, not media transport

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)

## Performance Considerations
RTC1 is designed for optimal performance through several architectural choices:

### Network Efficiency
- Media streams traverse directly between peers, eliminating bandwidth bottlenecks
- Signaling messages are minimal and short-lived
- ICE candidate exchange is optimized for NAT traversal efficiency
- STUN server selection prioritizes reliable connectivity

### Resource Management
- Automatic cleanup of media tracks and peer connections on component unmount
- Lazy initialization of WebRTC resources until needed
- Efficient state updates minimizing re-renders
- Memory leak prevention through proper resource cleanup

### User Experience Optimization
- Predictive UI state updates based on connection lifecycle
- Smooth transitions between layout modes during screen sharing
- Optimized rendering through React's efficient update mechanisms
- Responsive design adapting to various screen sizes and orientations

## Troubleshooting Guide
Common issues and their solutions:

### Connection Problems
- **Symptom**: Peers cannot discover each other
- **Cause**: Different room IDs or signaling server issues
- **Solution**: Verify both participants use identical room IDs and confirm signaling server is running

### Media Access Issues
- **Symptom**: Camera/microphone not working
- **Cause**: Browser permission denials or insecure contexts
- **Solution**: Ensure HTTPS context (use Ngrok) and grant media permissions when prompted

### Screen Sharing Failures
- **Symptom**: Screen share button disabled or fails to switch
- **Cause**: Peer connection not established or browser restrictions
- **Solution**: Wait for peer connection, ensure both parties have active connections

### Chat Not Working
- **Symptom**: Chat messages not delivered
- **Cause**: DataChannel requires active peer connection
- **Solution**: Wait for both peers to join and establish connection before sending messages

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [src/App.jsx:167-170](file://src/App.jsx#L167-L170)

## Conclusion
RTC1 represents a mature, production-ready implementation of peer-to-peer video conferencing that balances simplicity with powerful functionality. The project demonstrates how modern web technologies can be combined to create secure, private, and efficient real-time communication platforms.

Key achievements include:
- Clean separation of signaling and media planes
- Minimal dependency footprint maintaining security and reliability
- Comprehensive feature set covering essential collaboration needs
- Developer-friendly architecture enabling easy extension and customization

The platform serves as an excellent foundation for educational projects, internal team collaboration tools, and privacy-focused communication applications. Its modular design and clear code organization make it suitable for both learning WebRTC fundamentals and building production systems.

Future enhancement opportunities include adding support for larger group calls, implementing media server fallbacks, extending chat capabilities, and integrating advanced features like recording or file transfer.