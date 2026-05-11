# Core Features

<cite>
**Referenced Files in This Document**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
- [src/main.jsx](file://src/main.jsx)
- [server.js](file://server.js)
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
10. [Appendices](#appendices)

## Introduction
This document explains RTC1’s core features with a focus on video conferencing, screen sharing, real-time chat, and media controls. It details the WebRTC peer connection lifecycle, media stream handling, and ICE candidate exchange, and maps UI interactions to underlying WebRTC APIs. The goal is to make the implementation approachable for beginners while providing sufficient technical depth for developers building similar real-time communication experiences.

## Project Structure
RTC1 is a minimal, single-page React application with a companion signaling server. The frontend manages WebRTC media and data channels, while the backend coordinates signaling messages between peers.

```mermaid
graph TB
subgraph "Frontend (React)"
A["src/main.jsx<br/>React entry"]
B["src/App.jsx<br/>WebRTC + UI"]
C["src/App.css<br/>Styling"]
D["index.html<br/>DOM root"]
end
subgraph "Backend (Node.js)"
E["server.js<br/>Socket.IO signaling server"]
F["vite.config.js<br/>Dev server + proxy"]
end
subgraph "External"
G["Ngrok tunnel<br/>HTTPS + WSS"]
end
A --> B
B --> C
D --> A
F --> |"proxy '/socket.io' to"| E
G --> F
B --> |"Socket.IO client"| E
```

**Diagram sources**
- [src/main.jsx:1-10](file://src/main.jsx#L1-L10)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)
- [src/App.css:1-408](file://src/App.css#L1-L408)
- [index.html:1-16](file://index.html#L1-L16)
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

**Section sources**
- [GUIDE.md:18-32](file://GUIDE.md#L18-L32)
- [package.json:1-28](file://package.json#L1-L28)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [server.js:1-106](file://server.js#L1-L106)

## Core Components
- WebRTC peer connection manager: Creates RTCPeerConnection, sets up ICE handling, tracks, and data channels.
- Media stream controller: Acquires camera/mic, manages screen sharing, and toggles tracks.
- Real-time chat: Uses RTCDataChannel for P2P messaging.
- UI orchestration: Renders lobby and conference views, controls media and chat visibility, and updates state based on WebRTC events.

Key implementation anchors:
- Peer connection creation and event handlers: [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- ICE candidate signaling: [src/App.jsx:61-66](file://src/App.jsx#L61-L66), [src/App.jsx:150-156](file://src/App.jsx#L150-L156)
- Offer/answer signaling: [src/App.jsx:128-148](file://src/App.jsx#L128-L148)
- Media acquisition and toggling: [src/App.jsx:182-217](file://src/App.jsx#L182-L217)
- Screen sharing: [src/App.jsx:219-266](file://src/App.jsx#L219-L266)
- Data channel setup and chat: [src/App.jsx:87-125](file://src/App.jsx#L87-L125), [src/App.jsx:268-287](file://src/App.jsx#L268-L287)
- UI state and rendering: [src/App.jsx:292-416](file://src/App.jsx#L292-L416)

**Section sources**
- [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- [src/App.jsx:128-148](file://src/App.jsx#L128-L148)
- [src/App.jsx:182-217](file://src/App.jsx#L182-L217)
- [src/App.jsx:219-266](file://src/App.jsx#L219-L266)
- [src/App.jsx:87-125](file://src/App.jsx#L87-L125)
- [src/App.jsx:292-416](file://src/App.jsx#L292-L416)

## Architecture Overview
RTC1 uses a signaling server to coordinate WebRTC setup between two peers. After joining a room, peers exchange SDP offers/answers and ICE candidates via Socket.IO. Once connected, media streams are exchanged directly (P2P), and chat messages travel over an RTCDataChannel.

```mermaid
sequenceDiagram
participant L as "Local Peer (Browser A)"
participant S as "Signaling Server (server.js)"
participant R as "Remote Peer (Browser B)"
L->>S : "join-room(roomId)"
S-->>R : "peer-joined(socketId)"
R->>S : "join-room(roomId)"
S-->>L : "peer-joined(socketId)"
Note over L,R : "Both peers now know each other's socket IDs"
alt "Caller (Local)"
L->>L : "createPeerConnection()"
L->>L : "createOffer()"
L->>S : "offer({to : remoteId, offer})"
S-->>R : "offer({from : localId, offer})"
R->>R : "createPeerConnection(from)"
R->>R : "setRemoteDescription(offer)"
R->>R : "createAnswer()"
R->>R : "setLocalDescription(answer)"
R->>S : "answer({to : localId, answer})"
S-->>L : "answer({answer})"
L->>L : "setRemoteDescription(answer)"
else "Callee (Remote)"
R->>R : "createPeerConnection(from)"
R->>R : "setRemoteDescription(offer)"
R->>R : "createAnswer()"
R->>R : "setLocalDescription(answer)"
R->>S : "answer({to : localId, answer})"
S-->>L : "answer({answer})"
L->>L : "setRemoteDescription(answer)"
end
loop "ICE Candidate Exchange"
L->>S : "ice-candidate({to : remoteId, candidate})"
S-->>R : "ice-candidate({from : localId, candidate})"
R->>R : "addIceCandidate(candidate)"
R->>S : "ice-candidate({to : localId, candidate})"
S-->>L : "ice-candidate({from : remoteId, candidate})"
L->>L : "addIceCandidate(candidate)"
end
Note over L,R : "ontrack : attach remote stream to remote video"
Note over L,R : "ondatachannel + onmessage : chat via RTCDataChannel"
```

**Diagram sources**
- [src/App.jsx:128-148](file://src/App.jsx#L128-L148)
- [src/App.jsx:150-156](file://src/App.jsx#L150-L156)
- [server.js:22-52](file://server.js#L22-L52)

## Detailed Component Analysis

### WebRTC Peer Connection Lifecycle
- Creation: A new RTCPeerConnection is created with STUN ICE servers and stored in a ref for later use.
- Offer/Answer: The caller emits an offer; the callee responds with an answer. Both sides set local and remote descriptions.
- ICE Candidates: Each side emits candidates via signaling; the other adds them to the peer connection.
- Track Handling: Remote media streams are attached to the remote video element when ontrack fires.
- Data Channel: The caller creates a data channel; the callee receives it. Messages are parsed and dispatched to UI state.

Implementation highlights:
- Peer connection creation and event wiring: [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- ICE candidate emission and reception: [src/App.jsx:61-66](file://src/App.jsx#L61-L66), [src/App.jsx:150-156](file://src/App.jsx#L150-L156)
- Offer/answer flow: [src/App.jsx:128-148](file://src/App.jsx#L128-L148)
- Track attachment and screen detection: [src/App.jsx:68-79](file://src/App.jsx#L68-L79)
- Data channel setup: [src/App.jsx:87-97](file://src/App.jsx#L87-L97), [src/App.jsx:111-125](file://src/App.jsx#L111-L125)

```mermaid
flowchart TD
Start(["Create RTCPeerConnection"]) --> OfferAnswer["Caller: createOffer()<br/>Callee: createAnswer()"]
OfferAnswer --> SetLocal["Set local description"]
SetLocal --> ExchangeSDP["Exchange SDP via signaling"]
ExchangeSDP --> SetRemote["Set remote description"]
SetRemote --> ICEStart["Collect ICE candidates"]
ICEStart --> ICEEmit["Emit candidates via signaling"]
ICEEmit --> ICEAdd["Add received candidates"]
ICEAdd --> Connected{"Connection established?"}
Connected --> |Yes| Tracks["ontrack: attach remote stream"]
Connected --> |No| ICEStart
Tracks --> DataChannel["Create or receive DataChannel"]
DataChannel --> Chat["Parse messages and update UI"]
```

**Diagram sources**
- [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- [src/App.jsx:128-148](file://src/App.jsx#L128-L148)
- [src/App.jsx:150-156](file://src/App.jsx#L150-L156)
- [src/App.jsx:68-79](file://src/App.jsx#L68-L79)
- [src/App.jsx:87-125](file://src/App.jsx#L87-L125)

**Section sources**
- [src/App.jsx:54-109](file://src/App.jsx#L54-L109)
- [src/App.jsx:128-148](file://src/App.jsx#L128-L148)
- [src/App.jsx:150-156](file://src/App.jsx#L150-L156)
- [src/App.jsx:68-79](file://src/App.jsx#L68-L79)
- [src/App.jsx:87-125](file://src/App.jsx#L87-L125)

### Media Stream Handling and Controls
- Media acquisition: getUserMedia is called once the user joins a room; the resulting stream is stored and attached to the local video element.
- Track toggling: Audio/video tracks are enabled/disabled to mute/unmute mic/camera.
- Screen sharing: getDisplayMedia is used to capture the screen; replaceTrack swaps the video sender’s track between camera and screen. When the screen track ends, the UI reverts to camera and notifies the peer.

Implementation highlights:
- Join room and acquire media: [src/App.jsx:182-199](file://src/App.jsx#L182-L199)
- Toggle mic/cam: [src/App.jsx:201-217](file://src/App.jsx#L201-L217)
- Screen share toggle: [src/App.jsx:219-266](file://src/App.jsx#L219-L266)
- Local preview attachment: [src/App.jsx:34-38](file://src/App.jsx#L34-L38)

```mermaid
flowchart TD
Join(["Join Room"]) --> GetUserMedia["navigator.mediaDevices.getUserMedia({video:true,audio:true})"]
GetUserMedia --> StoreStream["Store local stream in ref"]
StoreStream --> AttachPreview["Attach to local video element"]
ToggleMic["Toggle Mic"] --> ToggleTrack["Enable/disable audio track"]
ToggleCam["Toggle Cam"] --> ToggleTrack
ShareScreen["Share Screen"] --> GetDisplayMedia["navigator.mediaDevices.getDisplayMedia({video:true})"]
GetDisplayMedia --> ReplaceSender["Find video sender and replaceTrack()"]
ReplaceSender --> UpdateUI["Update UI and notify peer"]
ScreenEnded["Screen track ended"] --> Revert["Replace with camera track and stop screen stream"]
```

**Diagram sources**
- [src/App.jsx:182-199](file://src/App.jsx#L182-L199)
- [src/App.jsx:201-217](file://src/App.jsx#L201-L217)
- [src/App.jsx:219-266](file://src/App.jsx#L219-L266)

**Section sources**
- [src/App.jsx:182-199](file://src/App.jsx#L182-L199)
- [src/App.jsx:201-217](file://src/App.jsx#L201-L217)
- [src/App.jsx:219-266](file://src/App.jsx#L219-L266)
- [src/App.jsx:34-38](file://src/App.jsx#L34-L38)

### Real-Time Chat via RTCDataChannel
- Data channel creation: The caller creates a data channel named “chat”; the callee receives it via ondatachannel.
- Message handling: Incoming messages are parsed; chat messages update the UI state; screen status messages update remote sharing state.
- Sending messages: sendChat composes a JSON payload and sends it if the data channel is open.

Implementation highlights:
- Data channel setup: [src/App.jsx:87-97](file://src/App.jsx#L87-L97), [src/App.jsx:111-125](file://src/App.jsx#L111-L125)
- Sending chat: [src/App.jsx:268-287](file://src/App.jsx#L268-L287)
- UI rendering: [src/App.jsx:377-413](file://src/App.jsx#L377-L413)

```mermaid
sequenceDiagram
participant UI as "Chat UI"
participant DC as "RTCDataChannel"
participant Peer as "Remote Peer"
UI->>DC : "send(JSON.stringify({type : 'chat', text}))" (when open)
DC-->>Peer : "Deliver message"
Peer->>Peer : "onmessage parse"
Peer->>Peer : "Update remote messages state"
Peer-->>UI : "Render remote message"
```

**Diagram sources**
- [src/App.jsx:87-97](file://src/App.jsx#L87-L97)
- [src/App.jsx:111-125](file://src/App.jsx#L111-L125)
- [src/App.jsx:268-287](file://src/App.jsx#L268-L287)

**Section sources**
- [src/App.jsx:87-97](file://src/App.jsx#L87-L97)
- [src/App.jsx:111-125](file://src/App.jsx#L111-L125)
- [src/App.jsx:268-287](file://src/App.jsx#L268-L287)
- [src/App.jsx:377-413](file://src/App.jsx#L377-L413)

### UI Components and WebRTC API Mapping
- Lobby view: Collects room ID and triggers joinRoom, which acquires media and signals the server.
- Conference view: Displays local and remote videos, media controls, and chat panel.
- Controls: Mic/cam toggles, screen share, and chat toggle are bound to WebRTC operations and UI state.
- Layout: When screen sharing is active, the layout switches to a main video plus picture-in-picture for the other participant.

Implementation highlights:
- Lobby and join: [src/App.jsx:292-310](file://src/App.jsx#L292-L310), [src/App.jsx:182-199](file://src/App.jsx#L182-L199)
- Conference view and controls: [src/App.jsx:312-416](file://src/App.jsx#L312-L416)
- Layout modes: [src/App.jsx:289-291](file://src/App.jsx#L289-L291), [src/App.jsx:316-375](file://src/App.jsx#L316-L375)
- CSS layout and theming: [src/App.css:113-196](file://src/App.css#L113-L196), [src/App.css:266-408](file://src/App.css#L266-L408)

```mermaid
graph TB
UI_Lobby["Lobby UI<br/>joinRoom()"] --> Media["getUserMedia()"]
Media --> Signaling["Socket.IO join-room"]
Signaling --> PC["RTCPeerConnection"]
PC --> Tracks["ontrack -> remote video"]
PC --> DC["RTCDataChannel"]
UI_Conf["Conference UI<br/>controls + chat"] --> PC
UI_Conf --> DC
```

**Diagram sources**
- [src/App.jsx:292-310](file://src/App.jsx#L292-L310)
- [src/App.jsx:182-199](file://src/App.jsx#L182-L199)
- [src/App.jsx:312-416](file://src/App.jsx#L312-L416)
- [src/App.jsx:68-79](file://src/App.jsx#L68-L79)
- [src/App.jsx:87-97](file://src/App.jsx#L87-L97)

**Section sources**
- [src/App.jsx:292-310](file://src/App.jsx#L292-L310)
- [src/App.jsx:182-199](file://src/App.jsx#L182-L199)
- [src/App.jsx:312-416](file://src/App.jsx#L312-L416)
- [src/App.jsx:68-79](file://src/App.jsx#L68-L79)
- [src/App.jsx:87-97](file://src/App.jsx#L87-L97)
- [src/App.css:113-196](file://src/App.css#L113-L196)
- [src/App.css:266-408](file://src/App.css#L266-L408)

## Dependency Analysis
- Frontend dependencies: React, Socket.IO client, and Vite for development.
- Backend dependencies: Express, Socket.IO server, and ngrok for tunneling.
- Build and dev server: Vite proxies Socket.IO to the signaling server.

```mermaid
graph LR
Pkg["package.json"] --> FE_Deps["Frontend deps:<br/>react, react-dom, socket.io-client"]
Pkg --> BE_Deps["Backend deps:<br/>express, socket.io, dotenv, ngrok"]
FE_Deps --> FE_Build["Vite dev server"]
BE_Deps --> BE_Server["server.js"]
FE_Build --> Proxy["vite.config.js<br/>proxy '/socket.io' to :3000"]
Proxy --> BE_Server
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [server.js:12-14](file://server.js#L12-L14)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [server.js:12-14](file://server.js#L12-L14)

## Performance Considerations
- Bandwidth and CPU: Screen sharing increases bandwidth and CPU usage. Prefer lower resolution/screen areas when possible.
- ICE connectivity: STUN reduces NAT traversal overhead; ensure reliable network conditions for smooth ICE exchange.
- Data channel reliability: RTCDataChannel is unordered and unreliable by default. For production, consider adding sequencing and acknowledgments if strict ordering is required.
- Cleanup: The component closes the peer connection and stops media tracks on unmount to prevent resource leaks.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Camera/mic not working: Ensure HTTPS (use Ngrok) and grant browser permissions.
- Peer cannot connect: Verify both peers use the same room ID and the signaling server is reachable.
- Black/no video: Some browsers block getUserMedia on HTTP; use HTTPS via Ngrok or localhost.
- Chat not sending: Data channel requires an active peer connection; wait for both peers to join.
- Room full: Rooms support up to two participants.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [server.js:27-30](file://server.js#L27-L30)

## Conclusion
RTC1 demonstrates a clean, minimal implementation of real-time communication using WebRTC and Socket.IO. The React frontend orchestrates media acquisition, peer connection setup, screen sharing, and chat, while the backend handles signaling. The codebase provides clear patterns for managing peer connections, ICE candidates, media tracks, and data channels, along with robust UI state management and responsive layouts.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Configuration Options and Environment
- ICE servers: STUN server configured globally for peer connections.
- Room capacity: Enforced by the signaling server to support up to two participants.
- Ngrok tunnel: Automatically spawned by the backend to expose the dev server securely.

**Section sources**
- [src/App.jsx:5](file://src/App.jsx#L5)
- [server.js:16-30](file://server.js#L16-L30)
- [server.js:69-99](file://server.js#L69-L99)

### User Interaction Patterns
- Joining a room: Enter room ID and click Join; camera/mic permissions are requested.
- Media controls: Toggle mic/cam independently; screen share button is enabled only when connected.
- Chat: Toggle chat panel, type messages, and press Enter to send; messages appear in the panel.

**Section sources**
- [src/App.jsx:292-310](file://src/App.jsx#L292-L310)
- [src/App.jsx:340-374](file://src/App.jsx#L340-L374)
- [src/App.jsx:377-413](file://src/App.jsx#L377-L413)