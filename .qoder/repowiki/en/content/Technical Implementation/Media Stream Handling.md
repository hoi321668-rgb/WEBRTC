# Media Stream Handling

<cite>
**Referenced Files in This Document**
- [App.jsx](file://src/App.jsx)
- [main.jsx](file://src/main.jsx)
- [index.html](file://index.html)
- [App.css](file://src/App.css)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
- [package.json](file://package.json)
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
This document explains RTC1’s media stream handling implementation with a focus on:
- Camera and microphone access via getUserMedia
- Permission handling and error management
- Media stream lifecycle, track manipulation, and dynamic track replacement for screen sharing
- Independent mic/cam toggle and track enabling/disabling
- Screen capture using getDisplayMedia, screen sharing activation/deactivation, and track replacement
- Attaching streams to video elements, managing local and remote streams, and preview functionality
- Media quality considerations, bandwidth management, and performance optimization for real-time media streaming

## Project Structure
The media stack is implemented in a React front-end with a signaling server and optional Ngrok tunnel for remote access. The UI renders two video elements (local and remote), controls for toggling mic/cam/screen, and a chat panel over an RTCDataChannel.

```mermaid
graph TB
subgraph "Browser A (Local)"
A_main["main.jsx"]
A_app["App.jsx"]
A_css["App.css"]
A_index["index.html"]
end
subgraph "Signaling Server"
S_server["server.js"]
end
subgraph "Browser B (Remote)"
B_main["main.jsx"]
B_app["App.jsx"]
B_css["App.css"]
B_index["index.html"]
end
A_main --> A_app
A_app --> S_server
B_main --> B_app
B_app --> S_server
A_app --> A_css
B_app --> B_css
A_index --> A_main
B_index --> B_main
```

**Diagram sources**
- [main.jsx](file://src/main.jsx)
- [App.jsx](file://src/App.jsx)
- [App.css](file://src/App.css)
- [index.html](file://index.html)
- [server.js](file://server.js)

**Section sources**
- [main.jsx:1-10](file://src/main.jsx#L1-L10)
- [index.html:1-16](file://index.html#L1-L16)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:1-28](file://package.json#L1-L28)
- [GUIDE.md:1-124](file://GUIDE.md#L1-L124)

## Core Components
- Media acquisition and initialization:
  - getUserMedia for camera and microphone
  - Initial stream assignment to local video preview
- Media lifecycle and cleanup:
  - Stream and track lifecycle management
  - Cleanup on component unmount
- Track manipulation:
  - Enabling/disabling audio/video tracks
  - Dynamic track replacement for screen sharing
- Screen sharing:
  - getDisplayMedia for screen capture
  - Replace video sender track with screen track
  - Automatic restoration when screen sharing ends
- Remote stream handling:
  - Receiving remote tracks via ontrack
  - Detecting screen sharing via track label/contentHint
- Data channel chat:
  - Sending screen sharing status via RTCDataChannel

**Section sources**
- [App.jsx:182-199](file://src/App.jsx#L182-L199)
- [App.jsx:34-52](file://src/App.jsx#L34-L52)
- [App.jsx:201-217](file://src/App.jsx#L201-L217)
- [App.jsx:219-266](file://src/App.jsx#L219-L266)
- [App.jsx:68-79](file://src/App.jsx#L68-L79)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

## Architecture Overview
The media pipeline integrates with WebRTC and Socket.IO signaling. The signaling server relays SDP offers/answers and ICE candidates; the media pipeline manages getUserMedia, getDisplayMedia, and track replacement.

```mermaid
sequenceDiagram
participant UI as "UI (App.jsx)"
participant MD as "MediaDevices API"
participant PC as "RTCPeerConnection"
participant DC as "RTCDataChannel"
participant SIG as "Socket.IO Server"
UI->>MD : "getUserMedia({video : true,audio : true})"
MD-->>UI : "Local MediaStream"
UI->>PC : "addTrack(track, localStream)"
UI->>SIG : "join-room(roomId)"
SIG-->>UI : "peer-joined(remoteId)"
UI->>PC : "createOffer()"
UI->>SIG : "offer({to, offer})"
SIG-->>UI : "offer(from, offer)"
UI->>PC : "setRemoteDescription(offer)"
UI->>PC : "createAnswer()"
UI->>SIG : "answer({to, answer})"
SIG-->>UI : "answer(answer)"
UI->>PC : "setLocalDescription(answer)"
loop ICE negotiation
PC-->>SIG : "ice-candidate"
SIG-->>UI : "ice-candidate"
UI->>PC : "addIceCandidate"
end
PC-->>UI : "ontrack(streams[0])"
UI->>UI : "remoteVideoRef.srcObject = stream"
UI->>DC : "createDataChannel('chat')"
UI->>SIG : "offer/answer exchange"
UI->>DC : "send(JSON.stringify({type : 'screen-status', sharing}))"
UI->>MD : "getDisplayMedia({video : true})"
MD-->>UI : "Screen MediaStream"
UI->>PC : "sender.replaceTrack(screenTrack)"
UI->>UI : "localVideoRef.srcObject = screenStream"
```

**Diagram sources**
- [App.jsx:182-199](file://src/App.jsx#L182-L199)
- [App.jsx:128-180](file://src/App.jsx#L128-L180)
- [App.jsx:219-266](file://src/App.jsx#L219-L266)
- [server.js:22-52](file://server.js#L22-L52)

## Detailed Component Analysis

### Media Acquisition and Initialization
- getUserMedia is invoked with video and audio constraints to initialize the local MediaStream.
- On success, the stream is stored in a ref and attached to the local video element.
- On failure, the error is logged and a user-visible alert is shown.

Implementation highlights:
- Stream creation and assignment to local preview
- Error handling for permission denials or unavailable devices

**Section sources**
- [App.jsx:182-199](file://src/App.jsx#L182-L199)
- [App.jsx:34-38](file://src/App.jsx#L34-L38)

### Media Lifecycle and Cleanup
- On component unmount, the PeerConnection is closed and all tracks are stopped to release hardware resources.
- Local and screen streams’ tracks are explicitly stopped to prevent resource leaks.

Best practices:
- Always stop tracks when done
- Close PeerConnections on teardown

**Section sources**
- [App.jsx:45-52](file://src/App.jsx#L45-L52)

### Independent Mic/Cam Toggle and Track Enabling/Disabling
- Audio and video tracks are toggled by setting track.enabled to the opposite state.
- UI state reflects the current mic/cam status.

Operational flow:
- Retrieve the audio/video track from the local stream
- Flip enabled flag and update UI state

**Section sources**
- [App.jsx:201-217](file://src/App.jsx#L201-L217)

### Screen Capture and Dynamic Track Replacement
- Screen sharing is initiated via getDisplayMedia with video constraints.
- The video sender’s track is replaced with the screen track using replaceTrack.
- Local preview switches to the screen stream while sharing.
- When the screen track ends (browser UI), the handler restores the camera track and cleans up the screen stream.

Key steps:
- Acquire screen stream
- Find the video sender and replace its track
- Update sharing state and notify peer via data channel
- Restore camera preview and stop screen tracks on end

**Section sources**
- [App.jsx:219-266](file://src/App.jsx#L219-L266)

### Remote Stream Management and Screen Sharing Detection
- Remote tracks are received via ontrack; the first stream is attached to the remote video element.
- Screen sharing detection is performed by checking the remote video track’s label or contentHint.

UI behavior:
- When remote is sharing, the remote video card becomes the main video and the local video becomes picture-in-picture.

**Section sources**
- [App.jsx:68-79](file://src/App.jsx#L68-L79)
- [App.jsx:328-337](file://src/App.jsx#L328-L337)

### Media Device Switching
- The current implementation does not enumerate or switch devices dynamically.
- To support device switching, you would typically:
  - Enumerate devices via enumerateDevices
  - Store device IDs per kind (audioinput, videoinput)
  - Recreate streams with new deviceId constraints
  - Replace tracks on the fly using replaceTrack

Note: This is a conceptual enhancement and not present in the current codebase.

[No sources needed since this section provides conceptual guidance]

### Media Stream Attachment and Preview
- Local preview is attached to the local video element via srcObject.
- Remote preview is attached to the remote video element upon receiving remote tracks.
- During screen sharing, the local preview switches to the screen stream.

**Section sources**
- [App.jsx:34-38](file://src/App.jsx#L34-L38)
- [App.jsx:70-71](file://src/App.jsx#L70-L71)
- [App.jsx:255-256](file://src/App.jsx#L255-L256)

### Data Channel for Screen Sharing Status
- A data channel is created for chat and used to signal screen sharing status to the peer.
- Messages include a type field and sharing boolean.

**Section sources**
- [App.jsx:87-97](file://src/App.jsx#L87-L97)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)
- [App.jsx:233-234](file://src/App.jsx#L233-L234)
- [App.jsx:252-253](file://src/App.jsx#L252-L253)

### UI and Layout for Media Streams
- The layout adapts when screen sharing is active:
  - Main video shows the sharer’s feed (local if sharing, remote if peer sharing)
  - Picture-in-Picture shows the other party’s feed
- CSS classes manage aspect ratios, positioning, and glassmorphism controls.

**Section sources**
- [App.jsx:290-291](file://src/App.jsx#L290-L291)
- [App.jsx:316-337](file://src/App.jsx#L316-L337)
- [App.css:165-191](file://src/App.css#L165-L191)

## Dependency Analysis
- Frontend dependencies:
  - React and DOM APIs for UI and video elements
  - Socket.IO client for signaling
  - WebRTC APIs for media and peer-to-peer communication
- Backend dependencies:
  - Express and Socket.IO for signaling
  - Ngrok for tunneling (development)

```mermaid
graph LR
A["App.jsx"] --> B["Socket.IO Client"]
A --> C["WebRTC APIs"]
D["server.js"] --> E["Express"]
D --> F["Socket.IO Server"]
G["vite.config.js"] --> H["Vite Dev Server"]
H --> B
H --> F
```

**Diagram sources**
- [App.jsx:1-10](file://src/App.jsx#L1-L10)
- [server.js:1-14](file://server.js#L1-L14)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:12-26](file://package.json#L12-L26)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:1-14](file://server.js#L1-L14)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

## Performance Considerations
- Bandwidth and CPU:
  - Prefer replaceTrack over replacing the entire stream to minimize disruption.
  - Avoid frequent re-creation of streams; reuse existing streams when possible.
- Quality and constraints:
  - Consider adding constraints for resolution/fps/frameRate to balance quality and bandwidth.
  - Use adaptive bitrate strategies at the codec level (not implemented here).
- Resource management:
  - Stop tracks promptly on unmount and when switching modes.
  - Avoid unnecessary rendering updates by memoizing callbacks and refs.
- Network:
  - STUN is configured for NAT traversal; ICE candidates are exchanged via signaling.
  - Keep PeerConnection alive during active sessions to reduce renegotiation overhead.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Camera/mic not working:
  - Ensure HTTPS (Ngrok provides this) and allow permissions.
  - Check browser console for getUserMedia errors.
- Peer cannot connect:
  - Verify both parties use the same Room ID and Ngrok tunnel is active.
- Black/no video:
  - Some browsers block getUserMedia on HTTP; use HTTPS or localhost.
- Chat not sending:
  - DataChannel requires an active peer connection; wait until both join.
- “Room is full” error:
  - Rooms support up to two participants.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [App.jsx:195-198](file://src/App.jsx#L195-L198)
- [server.js:27-30](file://server.js#L27-L30)

## Conclusion
RTC1 implements a robust media pipeline using getUserMedia and getDisplayMedia, with dynamic track replacement for screen sharing and independent mic/cam toggles. The UI integrates seamlessly with WebRTC and Socket.IO signaling, providing a responsive 1-on-1 video experience with a clean fallback to camera when screen sharing ends. For production, consider adding device enumeration, adaptive constraints, and explicit bandwidth controls to further optimize quality and performance.

## Appendices

### Code Example Paths
- Media device enumeration (conceptual):
  - [enumerateDevices:1-10](file://src/App.jsx#L1-L10)
- Constraint handling (conceptual):
  - [getUserMedia constraints:186-189](file://src/App.jsx#L186-L189)
  - [getDisplayMedia constraints:239-241](file://src/App.jsx#L239-L241)
- Stream manipulation patterns (conceptual):
  - [replaceTrack usage:249-249](file://src/App.jsx#L249-L249)
  - [track.enabled toggling:205-215](file://src/App.jsx#L205-L215)

[No sources needed since this section lists conceptual paths]