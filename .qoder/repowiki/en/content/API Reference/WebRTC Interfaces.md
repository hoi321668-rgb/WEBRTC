# WebRTC Interfaces

<cite>
**Referenced Files in This Document**
- [App.jsx](file://src/App.jsx)
- [main.jsx](file://src/main.jsx)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
- [index.html](file://index.html)
- [package.json](file://package.json)
- [App.css](file://src/App.css)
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
This document explains RTC1’s WebRTC interfaces and usage patterns implemented in the client application. It covers:
- RTCPeerConnection configuration and lifecycle
- MediaStream acquisition, track toggling, and screen sharing with track replacement
- RTCDataChannel setup, message formatting, and chat protocol
- Signaling flow via Socket.IO
- Browser compatibility, permissions, and error recovery
- Performance and QoS considerations for real-time communication

## Project Structure
The project is a React frontend with a signaling server and optional Ngrok tunneling for external access. The WebRTC logic resides in the React component that manages peer connections, media streams, and data channels.

```mermaid
graph TB
subgraph "Browser A (Local)"
A_UI["React UI<br/>src/App.jsx"]
A_PC["RTCPeerConnection<br/>ICE + Offer/Answer"]
A_MS["Local MediaStream<br/>camera/mic"]
A_DC["RTCDataChannel 'chat'"]
end
subgraph "Browser B (Remote)"
B_UI["React UI<br/>src/App.jsx"]
B_PC["RTCPeerConnection<br/>ICE + Offer/Answer"]
B_MS["Remote MediaStream"]
B_DC["RTCDataChannel 'chat'"]
end
Signaling["Socket.IO Signaling<br/>server.js"]
STUN["STUN Server<br/>stun:stun.l.google.com:19302"]
A_UI --> A_PC
A_UI --> A_MS
A_UI --> A_DC
B_UI --> B_PC
B_UI --> B_MS
B_UI --> B_DC
A_PC --- STUN
B_PC --- STUN
A_PC <- --> B_PC
A_DC <- --> B_DC
A_UI --> Signaling
B_UI --> Signaling
```

**Diagram sources**
- [App.jsx:5-109](file://src/App.jsx#L5-L109)
- [server.js:12-63](file://server.js#L12-L63)

**Section sources**
- [GUIDE.md:1-32](file://GUIDE.md#L1-L32)
- [vite.config.js:4-18](file://vite.config.js#L4-L18)
- [package.json:1-28](file://package.json#L1-L28)

## Core Components
- RTCPeerConnection: Created with STUN ICE servers, ICE candidates sent via signaling, offer/answer exchange handled by Socket.IO, and connection state tracked.
- MediaStream: Acquired via getUserMedia for camera/mic, tracks toggled live, and replaced with screen share tracks using replaceTrack.
- RTCDataChannel: Created by the caller, received by the callee, with JSON-formatted chat messages and screen status notifications.

**Section sources**
- [App.jsx:5-109](file://src/App.jsx#L5-L109)
- [App.jsx:182-266](file://src/App.jsx#L182-L266)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

## Architecture Overview
The signaling server routes SDP offers/answers and ICE candidates between two peers in the same room. Once connected, the peers establish a direct WebRTC peer-to-peer channel and optionally share screens and chat via RTCDataChannel.

```mermaid
sequenceDiagram
participant L as "Local Browser<br/>src/App.jsx"
participant S as "Signaling Server<br/>server.js"
participant R as "Remote Browser<br/>src/App.jsx"
L->>S : "join-room(roomId)"
S-->>R : "peer-joined(socketId)"
R->>S : "join-room(roomId)"
alt Local is Caller
L->>L : "createPeerConnection()"
L->>L : "createOffer()"
L->>S : "offer({to, offer})"
S-->>R : "offer({from, offer})"
R->>R : "createPeerConnection(from)"
R->>R : "setRemoteDescription(offer)"
R->>R : "createAnswer()"
R->>R : "setLocalDescription(answer)"
R->>S : "answer({to, answer})"
S-->>L : "answer({answer})"
L->>L : "setRemoteDescription(answer)"
else Remote is Caller
R->>R : "createPeerConnection()"
R->>R : "createOffer()"
R->>S : "offer({to, offer})"
S-->>L : "offer({from, offer})"
L->>L : "createPeerConnection(from)"
L->>L : "setRemoteDescription(offer)"
L->>L : "createAnswer()"
L->>L : "setLocalDescription(answer)"
L->>S : "answer({to, answer})"
S-->>R : "answer({answer})"
R->>R : "setRemoteDescription(answer)"
end
Note over L,R : "ICE candidates exchanged via signaling"
L->>S : "ice-candidate({to, candidate})"
S-->>R : "ice-candidate({candidate})"
R->>R : "addIceCandidate(candidate)"
Note over L,R : "ontrack updates remote video"
L->>L : "ontrack -> remoteVideoRef.srcObject = stream"
```

**Diagram sources**
- [App.jsx:128-180](file://src/App.jsx#L128-L180)
- [server.js:22-52](file://server.js#L22-L52)

## Detailed Component Analysis

### RTCPeerConnection Configuration and Lifecycle
- ICE Servers: STUN server configured globally for NAT traversal.
- Creation: RTCPeerConnection instantiated with ICE servers and stored in a ref.
- ICE Candidates: Outgoing candidates emitted via Socket.IO; incoming candidates added with error handling.
- Offer/Answer: Offer created by the caller; answer created by the callee; both set local/remote descriptions.
- Connection State: Tracks connectionState changes to reflect UI state and disable controls when disconnected.
- Data Channel: Caller creates a named data channel; callee receives it via ondatachannel.

```mermaid
flowchart TD
Start(["createPeerConnection(remoteId)"]) --> NewPC["Create RTCPeerConnection(ICE_SERVERS)"]
NewPC --> BindHandlers["Bind onicecandidate/ontrack/onconnectionstatechange"]
BindHandlers --> CreateDC["Caller: createDataChannel('chat')"]
CreateDC --> SetupDC["setupDataChannel()"]
SetupDC --> AddLocalTracks["Add local tracks to PC"]
AddLocalTracks --> OfferAnswer["Offer/Answer exchange via Socket.IO"]
OfferAnswer --> ICE["Exchange ICE candidates"]
ICE --> Connected{"connectionState == 'connected'?"}
Connected --> |Yes| EnableControls["Enable controls (screen/share/chat)"]
Connected --> |No| Disconnected["Disable controls / show disconnected"]
```

**Diagram sources**
- [App.jsx:55-109](file://src/App.jsx#L55-L109)
- [App.jsx:128-180](file://src/App.jsx#L128-L180)

**Section sources**
- [App.jsx:5-109](file://src/App.jsx#L5-L109)
- [App.jsx:128-180](file://src/App.jsx#L128-L180)

### MediaStream Handling and Track Replacement
- Camera/Microphone Access: getUserMedia invoked on join; local stream stored and attached to local video element.
- Track Toggling: Audio/video tracks toggled by enabling/disabling them; UI reflects mic/cam state.
- Screen Sharing: getDisplayMedia used to capture screen; replaceTrack replaces the video sender’s track; local preview switches to screen stream; onended restores camera automatically.

```mermaid
flowchart TD
Join(["joinRoom()"]) --> GetUserMedia["navigator.mediaDevices.getUserMedia({video:true,audio:true})"]
GetUserMedia --> StoreStream["Store local stream in ref"]
StoreStream --> AttachPreview["Attach to local video element"]
AttachPreview --> ToggleMic["toggleMic(): enable/disable audio track"]
AttachPreview --> ToggleCam["toggleCam(): enable/disable video track"]
AttachPreview --> ToggleShare["toggleShareScreen()"]
ToggleShare --> IsSharing{"sharing flag?"}
IsSharing --> |Yes| ReplaceWithCam["Find video sender -> replaceTrack(camera)"]
ReplaceWithCam --> StopScreenshare["Stop screen tracks"]
ReplaceWithCam --> NotifyPeer["sendDataMessage({type:'screen-status', sharing:false})"]
ReplaceWithCam --> RestorePreview["Set local preview to camera"]
IsSharing --> |No| GetDisplayMedia["getDisplayMedia({video:true})"]
GetDisplayMedia --> StoreScreen["Store screen stream"]
StoreScreen --> ReplaceWithScreen["Find video sender -> replaceTrack(screen)"]
ReplaceWithScreen --> NotifyPeer2["sendDataMessage({type:'screen-status', sharing:true})"]
ReplaceWithScreen --> ShowPreview["Set local preview to screen"]
ReplaceWithScreen --> OnEnded["screenTrack.onended -> toggleShareScreen()"]
```

**Diagram sources**
- [App.jsx:182-266](file://src/App.jsx#L182-L266)
- [App.jsx:269-280](file://src/App.jsx#L269-L280)

**Section sources**
- [App.jsx:182-266](file://src/App.jsx#L182-L266)

### RTCDataChannel Implementation and Chat Protocol
- Channel Creation: Caller creates a data channel named "chat"; callee receives it via ondatachannel.
- Message Formatting: Messages are JSON-encoded with a type field; supports "chat" and "screen-status".
- Reliability: No explicit reliability options are set; default is unordered/reliable delivery semantics per browser defaults.
- Chat UI: Messages appended to state; UI scrolls to bottom; input disabled until peer is connected.

```mermaid
sequenceDiagram
participant L as "Local Browser"
participant DC_L as "Local DataChannel"
participant DC_R as "Remote DataChannel"
participant R as "Remote Browser"
L->>DC_L : "createDataChannel('chat')"
R->>R : "ondatachannel -> setupDataChannel(channel)"
DC_L -->> DC_R : "JSON {type : 'chat', text}"
DC_R -->> R : "onmessage -> parse JSON"
R->>R : "setMessages([...])"
L->>L : "sendDataMessage({type : 'screen-status', sharing : true/false})"
R->>R : "onmessage -> update remoteSharing state"
```

**Diagram sources**
- [App.jsx:87-125](file://src/App.jsx#L87-L125)
- [App.jsx:269-280](file://src/App.jsx#L269-L280)

**Section sources**
- [App.jsx:87-125](file://src/App.jsx#L87-L125)
- [App.jsx:269-280](file://src/App.jsx#L269-L280)

### Signaling and Room Management
- Room Join: Clients emit join-room with a room ID; server enforces a max of two participants.
- Peer Discovery: When a peer joins, the server notifies others in the room.
- Offer/Answer and ICE: Offers/answers and ICE candidates are forwarded to the intended peer.
- Cleanup: On disconnect, server emits peer-left to remaining peer; client closes peer connection and stops tracks.

```mermaid
sequenceDiagram
participant C as "Client"
participant S as "Signaling Server"
C->>S : "join-room(roomId)"
S-->>C : "room-full?"
S-->>OtherPeers : "peer-joined(socketId)"
OtherPeers->>S : "offer({to, offer})"
S-->>TargetPeer : "offer({from, offer})"
TargetPeer->>S : "answer({to, answer})"
S-->>OriginalPeer : "answer({from, answer})"
TargetPeer->>S : "ice-candidate({to, candidate})"
S-->>OriginalPeer : "ice-candidate({candidate})"
C->>S : "disconnect"
S-->>OtherPeers : "peer-left(socketId)"
```

**Diagram sources**
- [server.js:22-63](file://server.js#L22-L63)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

**Section sources**
- [server.js:12-63](file://server.js#L12-L63)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

## Dependency Analysis
- Client-side dependencies:
  - React and React DOM for UI rendering
  - socket.io-client for signaling transport
- Server-side dependencies:
  - Express and Socket.IO for signaling
  - Ngrok binary spawned for tunneling (development)
- Build tooling:
  - Vite for dev server and proxy configuration

```mermaid
graph LR
React["React (UI)"] --> AppJSX["src/App.jsx"]
SocketIOClient["socket.io-client"] --> AppJSX
AppJSX --> Signaling["server.js"]
Express["Express"] --> Signaling
SocketIO["Socket.IO"] --> Signaling
Ngrok["Ngrok Binary"] --> Signaling
Vite["Vite Dev Server"] --> AppJSX
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:1-14](file://server.js#L1-L14)
- [vite.config.js:4-18](file://vite.config.js#L4-L18)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:1-14](file://server.js#L1-L14)
- [vite.config.js:4-18](file://vite.config.js#L4-L18)

## Performance Considerations
- Bandwidth Management
  - Prefer adaptive bitrate by relying on browser defaults; avoid forcing codec profiles unless necessary.
  - Use replaceTrack to switch between camera and screen sharing to minimize renegotiation overhead.
- Quality of Service
  - Keep ICE servers minimal; STUN is sufficient for NAT traversal in this implementation.
  - Avoid unnecessary renegotiations; reuse existing peer connections when toggling tracks.
- UI Responsiveness
  - Use refs for DOM updates (e.g., setting video.srcObject) to avoid re-renders.
  - Debounce chat input if needed; current implementation sends immediately upon Enter.
- Resource Cleanup
  - Close peer connections and stop tracks on unmount to prevent memory leaks.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Camera/Microphone Not Working
  - Ensure HTTPS context (use Ngrok or localhost); some browsers block getUserMedia on HTTP.
  - Verify permissions are granted; errors surfaced to UI alerts.
- Peer Cannot Connect
  - Confirm both peers use the same room ID.
  - Ensure the signaling server is running and Ngrok tunnel is active.
- Black Video or No Stream
  - Some browsers block getUserMedia on HTTP; use HTTPS via Ngrok or localhost.
- Chat Messages Not Sending
  - DataChannel requires an active peer connection; wait until both peers join and connectionState is connected.
- Room Full Error
  - Rooms support up to two participants; ask the other user to leave first.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [App.jsx:195-198](file://src/App.jsx#L195-L198)
- [App.jsx:167-170](file://src/App.jsx#L167-L170)

## Conclusion
RTC1 demonstrates a clean, minimal WebRTC implementation:
- Signaling via Socket.IO for offer/answer and ICE exchange
- STUN-based NAT traversal
- MediaStream track toggling and screen sharing with replaceTrack
- RTCDataChannel for chat with JSON-formatted messages
- Robust cleanup and state management for a smooth user experience

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Browser Compatibility and Permissions
- HTTPS Requirement: getUserMedia requires secure contexts; use Ngrok or localhost during development.
- Permissions: Camera/mic prompts are handled by the browser; errors are caught and surfaced to the UI.
- DataChannel: Available in modern browsers; reliability depends on browser defaults.

**Section sources**
- [GUIDE.md:119-122](file://GUIDE.md#L119-L122)
- [App.jsx:186-198](file://src/App.jsx#L186-L198)

### Initialization, Event Handling, and Cleanup Procedures
- Initialization
  - Create RTCPeerConnection with ICE servers and bind handlers for ICE candidates, tracks, and connection state.
  - Acquire MediaStream via getUserMedia and attach to local video element.
  - Join room via Socket.IO and initiate offer/answer exchange depending on role.
- Event Handling
  - ICE candidates: Emit outgoing candidates; add incoming candidates with error handling.
  - Tracks: Update remote video element when remote tracks arrive; detect screen sharing via track label/contentHint.
  - DataChannel: Parse JSON messages; handle chat and screen status updates.
- Cleanup
  - On unmount: close peer connection, stop local and screen tracks.
  - On peer-left: reset UI state and clear references.

**Section sources**
- [App.jsx:45-52](file://src/App.jsx#L45-L52)
- [App.jsx:128-180](file://src/App.jsx#L128-L180)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

### Code Example Paths
- RTCPeerConnection creation and ICE handling
  - [createPeerConnection:55-109](file://src/App.jsx#L55-L109)
- Offer/Answer exchange
  - [Socket listeners for offer/answer:128-148](file://src/App.jsx#L128-L148)
- Track replacement for screen sharing
  - [toggleShareScreen:219-266](file://src/App.jsx#L219-L266)
- DataChannel message formatting and chat protocol
  - [setupDataChannel:111-125](file://src/App.jsx#L111-L125)
  - [sendDataMessage:269-273](file://src/App.jsx#L269-L273)