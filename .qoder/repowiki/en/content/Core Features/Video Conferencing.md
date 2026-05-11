# Video Conferencing

<cite>
**Referenced Files in This Document**
- [App.jsx](file://src/App.jsx)
- [main.jsx](file://src/main.jsx)
- [index.html](file://index.html)
- [package.json](file://package.json)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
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
This document explains the peer-to-peer video conferencing feature built with WebRTC and Socket.IO. It covers the complete peer connection lifecycle (offer/answer exchange, ICE candidate negotiation, connection state management), media stream handling (camera/microphone and screen sharing), and the UI components for video display, participant labels, and connection status. It also documents the lobby-to-conference view transition, room joining logic, and peer detection mechanisms. Implementation challenges such as permissions, browser compatibility, and connection troubleshooting are addressed with practical guidance.

## Project Structure
The application is a React SPA with a signaling server powered by Express and Socket.IO. The frontend uses WebRTC APIs to establish a peer-to-peer connection and renders local and remote video streams. A development proxy forwards WebSocket signaling traffic to the backend server.

```mermaid
graph TB
subgraph "Browser A"
A_Lobby["Lobby View<br/>Enter Room ID"]
A_Conf["Conference View<br/>Local/Remote Video"]
A_UI["Controls: Mic/Cam/Screen/Chat"]
end
subgraph "Browser B"
B_Lobby["Lobby View<br/>Enter Room ID"]
B_Conf["Conference View<br/>Local/Remote Video"]
B_UI["Controls: Mic/Cam/Screen/Chat"]
end
subgraph "Signaling Server"
S_IO["Socket.IO Server"]
S_Rooms["Rooms Registry<br/>Max 2 participants"]
end
subgraph "Development Proxy"
Vite["Vite Dev Server (:5173)"]
Proxy["Proxy /socket.io → http://localhost:3000"]
end
A_Lobby --> A_Conf
B_Lobby --> B_Conf
A_Conf --> A_UI
B_Conf --> B_UI
A_Conf --> S_IO
B_Conf --> S_IO
S_IO --> S_Rooms
Vite --> Proxy
Proxy --> S_IO
```

**Diagram sources**
- [server.js:19-63](file://server.js#L19-L63)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)
- [App.jsx:128-180](file://src/App.jsx#L128-L180)

**Section sources**
- [GUIDE.md:3-37](file://GUIDE.md#L3-L37)
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [server.js:1-106](file://server.js#L1-L106)

## Core Components
- Lobby view: Collects Room ID and triggers room join flow.
- Conference view: Renders local and remote video, controls, and chat panel.
- RTCPeerConnection: Manages offer/answer exchange, ICE candidates, and connection state.
- Media streams: getUserMedia for camera/mic, getDisplayMedia for screen sharing.
- RTCDataChannel: Real-time chat between peers without server relay.
- Signaling server: Room management and message routing for SDP and ICE.

Key implementation references:
- Room joining and media initialization: [App.jsx:183-199](file://src/App.jsx#L183-L199)
- Peer connection creation and event handlers: [App.jsx:55-109](file://src/App.jsx#L55-L109)
- Offer/answer lifecycle: [App.jsx:128-148](file://src/App.jsx#L128-L148)
- ICE candidate handling: [App.jsx:150-156](file://src/App.jsx#L150-L156)
- Data channel setup and chat: [App.jsx:111-125](file://src/App.jsx#L111-L125)
- Screen sharing: [App.jsx:220-266](file://src/App.jsx#L220-L266)
- UI layout and controls: [App.jsx:312-415](file://src/App.jsx#L312-L415)

**Section sources**
- [App.jsx:10-52](file://src/App.jsx#L10-L52)
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [App.jsx:55-109](file://src/App.jsx#L55-L109)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)
- [App.jsx:220-266](file://src/App.jsx#L220-L266)
- [App.jsx:312-415](file://src/App.jsx#L312-L415)

## Architecture Overview
The system separates signaling from media transport:
- Signaling: Socket.IO emits room join, offer, answer, and ICE candidate messages.
- Media transport: WebRTC establishes a direct P2P connection via STUN.

```mermaid
sequenceDiagram
participant A as "Browser A"
participant S as "Signaling Server"
participant B as "Browser B"
A->>S : "join-room(RoomId)"
B->>S : "join-room(RoomId)"
S-->>A : "peer-joined(B's socket id)"
A->>A : "createPeerConnection(remoteId)"
A->>A : "createOffer()"
A->>S : "offer({to : B, offer})"
S-->>B : "offer({from : A, offer})"
B->>B : "createPeerConnection(from)"
B->>B : "setRemoteDescription(offer)"
B->>B : "createAnswer()"
B->>B : "setLocalDescription(answer)"
B->>S : "answer({to : A, answer})"
S-->>A : "answer({answer})"
A->>A : "setRemoteDescription(answer)"
loop ICE Negotiation
A->>S : "ice-candidate({to : B, candidate})"
S-->>B : "ice-candidate({candidate})"
B->>B : "addIceCandidate(candidate)"
B->>S : "ice-candidate({to : A, candidate})"
S-->>A : "ice-candidate({candidate})"
A->>A : "addIceCandidate(candidate)"
end
```

**Diagram sources**
- [server.js:22-52](file://server.js#L22-L52)
- [App.jsx:128-156](file://src/App.jsx#L128-L156)

## Detailed Component Analysis

### WebRTC Peer Connection Lifecycle
This section explains the offer/answer exchange, ICE negotiation, and connection state management.

- Offer/Answer Exchange
  - Caller (peer-joined) creates offer and sends it via signaling.
  - Callee (offer) creates answer and sends it via signaling.
  - Both sides set local/remote descriptions.

- ICE Candidate Negotiation
  - Local candidates are emitted to the remote peer via signaling.
  - Remote candidates are added locally to the peer connection.

- Connection State Management
  - Tracks connected/disconnected/failed/closed states.
  - Updates UI and resets state on peer-left.

Implementation references:
- Offer/answer lifecycle: [App.jsx:128-148](file://src/App.jsx#L128-L148)
- ICE candidate handling: [App.jsx:150-156](file://src/App.jsx#L150-L156)
- Connection state updates: [App.jsx:81-85](file://src/App.jsx#L81-L85)

```mermaid
flowchart TD
Start(["Peer Joined"]) --> CreatePC["Create RTCPeerConnection<br/>with STUN server"]
CreatePC --> Caller{"Caller?"}
Caller --> |Yes| Offer["createOffer()"]
Offer --> SetLocalOffer["setLocalDescription(offer)"]
SetLocalOffer --> EmitOffer["emit 'offer' to peer"]
EmitOffer --> AwaitAnswer["await 'answer'"]
AwaitAnswer --> SetRemoteAnswer["setRemoteDescription(answer)"]
Caller --> |No| AwaitOffer["await 'offer'"]
AwaitOffer --> SetRemoteOffer["setRemoteDescription(offer)"]
SetRemoteOffer --> Answer["createAnswer()"]
Answer --> SetLocalAnswer["setLocalDescription(answer)"]
SetLocalAnswer --> EmitAnswer["emit 'answer' to peer"]
EmitOffer --> ICELoop["ICE Candidate Loop"]
EmitAnswer --> ICELoop
AwaitAnswer --> ICELoop
SetRemoteAnswer --> ICELoop
ICELoop --> AddCandidate["addIceCandidate(candidate)"]
AddCandidate --> Connected{"connectionState == 'connected'?"}
Connected --> |Yes| UI["Enable controls and show remote video"]
Connected --> |No| ICELoop
```

**Diagram sources**
- [App.jsx:55-109](file://src/App.jsx#L55-L109)
- [App.jsx:128-156](file://src/App.jsx#L128-L156)
- [App.jsx:81-85](file://src/App.jsx#L81-L85)

**Section sources**
- [App.jsx:55-109](file://src/App.jsx#L55-L109)
- [App.jsx:128-156](file://src/App.jsx#L128-L156)
- [App.jsx:81-85](file://src/App.jsx#L81-L85)

### RTCPeerConnection Setup and STUN Configuration
- STUN server configured globally for NAT traversal.
- Data channels created for chat; both caller and callee handle ondatachannel.
- Local tracks are added to the peer connection upon creation.

Implementation references:
- STUN configuration: [App.jsx:5](file://src/App.jsx#L5)
- Data channel setup: [App.jsx:87-97](file://src/App.jsx#L87-L97)
- Local tracks addition: [App.jsx:99-104](file://src/App.jsx#L99-L104)

**Section sources**
- [App.jsx:5](file://src/App.jsx#L5)
- [App.jsx:87-97](file://src/App.jsx#L87-L97)
- [App.jsx:99-104](file://src/App.jsx#L99-L104)

### Media Stream Handling and Track Management
- getUserMedia initializes local camera/mic stream and attaches to local video element.
- getDisplayMedia captures screen; replaces video sender track and updates local preview.
- Track enable/disable toggles mic/cam status.
- Remote tracks are attached to remote video element on ontrack.

Implementation references:
- getUserMedia and local preview: [App.jsx:183-199](file://src/App.jsx#L183-L199), [App.jsx:34-38](file://src/App.jsx#L34-L38)
- Toggle mic/cam: [App.jsx:202-217](file://src/App.jsx#L202-L217)
- Screen sharing: [App.jsx:220-266](file://src/App.jsx#L220-L266)
- Remote track handling: [App.jsx:69-79](file://src/App.jsx#L69-L79)

```mermaid
sequenceDiagram
participant UI as "UI Controls"
participant Media as "Media Devices"
participant PC as "RTCPeerConnection"
participant DC as "RTCDataChannel"
UI->>Media : "getUserMedia({video : true,audio : true})"
Media-->>UI : "Local MediaStream"
UI->>UI : "localVideoRef.srcObject = stream"
UI->>PC : "addTrack(track, stream)"
UI->>Media : "getDisplayMedia({video : true})"
Media-->>UI : "Screen MediaStream"
UI->>PC : "replaceTrack(screenTrack)"
UI->>UI : "localVideoRef.srcObject = screenStream"
UI->>DC : "send({type : 'chat',text}) or {type : 'screen-status'}"
```

**Diagram sources**
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [App.jsx:220-266](file://src/App.jsx#L220-L266)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

**Section sources**
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [App.jsx:202-217](file://src/App.jsx#L202-L217)
- [App.jsx:220-266](file://src/App.jsx#L220-L266)
- [App.jsx:69-79](file://src/App.jsx#L69-L79)

### Lobby-to-Conference View Transition and Room Joining
- Lobby collects Room ID and triggers join-room signaling.
- After successful join, local stream is captured and the conference view is shown.
- Room limit enforced by the server (max 2).

Implementation references:
- Join room and media capture: [App.jsx:183-199](file://src/App.jsx#L183-L199)
- Room full handling: [App.jsx:167-170](file://src/App.jsx#L167-L170)
- Server room registry: [server.js:22-40](file://server.js#L22-L40)

**Section sources**
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [App.jsx:167-170](file://src/App.jsx#L167-L170)
- [server.js:22-40](file://server.js#L22-L40)

### Peer Detection Mechanisms
- Peer detection via socket events and connection state.
- Remote sharing detected by inspecting video track label/contentHint.
- UI labels reflect connection status and sharing state.

Implementation references:
- Peer joined/left events: [App.jsx:128-165](file://src/App.jsx#L128-L165)
- Remote sharing detection: [App.jsx:73-78](file://src/App.jsx#L73-L78)
- Connection state change: [App.jsx:81-85](file://src/App.jsx#L81-L85)

**Section sources**
- [App.jsx:128-165](file://src/App.jsx#L128-L165)
- [App.jsx:73-78](file://src/App.jsx#L73-L78)
- [App.jsx:81-85](file://src/App.jsx#L81-L85)

### UI Components for Video Display, Labels, and Status Indicators
- Video cards with labels for “You” and “Peer”, with dynamic sharing indicators.
- Controls bar with mute/unmute, turn off/on camera, screen share, and chat toggle.
- Chat panel with message history and input area, disabled until peer connects.
- Responsive layout switches to screen-share mode when either participant shares.

Implementation references:
- Video area and labels: [App.jsx:316-337](file://src/App.jsx#L316-L337)
- Controls and buttons: [App.jsx:340-374](file://src/App.jsx#L340-L374)
- Chat panel: [App.jsx:377-413](file://src/App.jsx#L377-L413)
- Layout modes: [App.jsx:290](file://src/App.jsx#L290), [App.css:165-191](file://src/App.css#L165-L191)

**Section sources**
- [App.jsx:316-337](file://src/App.jsx#L316-L337)
- [App.jsx:340-374](file://src/App.jsx#L340-L374)
- [App.jsx:377-413](file://src/App.jsx#L377-L413)
- [App.jsx:290](file://src/App.jsx#L290)
- [App.css:165-191](file://src/App.css#L165-L191)

## Dependency Analysis
- Frontend dependencies: React, Socket.IO client, and browser WebRTC APIs.
- Backend dependencies: Express, Socket.IO server, and optional Ngrok tunneling.
- Development tooling: Vite with proxy for signaling WebSocket.

```mermaid
graph LR
React["React App<br/>src/App.jsx"] --> SocketIO_Client["socket.io-client"]
React --> WebRTC["WebRTC APIs<br/>RTCPeerConnection, MediaStream"]
React --> CSS["src/App.css"]
SocketIO_Client --> Signaling["server.js"]
Signaling --> Express["Express Server"]
Signaling --> SocketIO_Server["Socket.IO Server"]
Vite["Vite Dev Server (:5173)"] --> Proxy["/socket.io → http://localhost:3000"]
Proxy --> Signaling
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:10-14](file://server.js#L10-L14)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:10-14](file://server.js#L10-L14)
- [vite.config.js:10-16](file://vite.config.js#L10-L16)

## Performance Considerations
- Minimize unnecessary re-renders by memoizing peer connection creation and data channel setup.
- Close peer connections and stop media tracks on unmount to free resources.
- Prefer replacing sender tracks for screen sharing instead of renegotiating to reduce overhead.
- Use efficient CSS transitions and avoid heavy animations during layout shifts.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Camera/mic not working: Ensure HTTPS (Ngrok provides this) and grant permissions.
- Peer cannot connect: Verify both peers use the same Room ID and Ngrok is running.
- Black/no video: Some browsers block getUserMedia on HTTP; use HTTPS or localhost.
- Chat not sending: DataChannel requires an active peer connection; wait for both to join.
- Room full: The room supports two participants; ask the other to leave.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [App.jsx:167-170](file://src/App.jsx#L167-L170)

## Conclusion
The video conferencing feature implements a robust peer-to-peer WebRTC session with signaling via Socket.IO. It demonstrates a complete lifecycle from room join to media streaming, ICE negotiation, and real-time chat over a data channel. The UI provides intuitive controls and responsive layouts for both standard and screen-sharing modes. Following the troubleshooting steps ensures reliable operation across devices and networks.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### A. Room Joining Flow
- User enters Room ID in lobby.
- Join-room event sent to server; server enforces capacity.
- On peer-joined, caller creates offer; callee creates answer.
- ICE candidates exchanged until connectionState is connected.

**Section sources**
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [server.js:22-40](file://server.js#L22-L40)
- [App.jsx:128-156](file://src/App.jsx#L128-L156)

### B. UI Layout Modes
- Standard: Two equal-sized videos.
- Screen share: Sharer’s video main; peer’s video in picture-in-picture.
- Chat open: Reduces video area width to accommodate chat panel.

**Section sources**
- [App.jsx:316-337](file://src/App.jsx#L316-L337)
- [App.jsx:377-413](file://src/App.jsx#L377-L413)
- [App.css:165-191](file://src/App.css#L165-L191)