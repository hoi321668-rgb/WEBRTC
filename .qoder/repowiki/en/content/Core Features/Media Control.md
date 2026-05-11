# Media Control

<cite>
**Referenced Files in This Document**
- [App.jsx](file://src/App.jsx)
- [App.css](file://src/App.css)
- [main.jsx](file://src/main.jsx)
- [index.html](file://index.html)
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

## Introduction
This document explains the media control features of RTC1, focusing on:
- Audio/video toggle using MediaStreamTrack enable/disable
- Independent control of microphone and camera tracks
- Track enable/disable state management and UI synchronization
- Media device management for camera/mic and screen sharing
- Integration with WebRTC peer connections and track replacement
- UI controls, visual feedback, and styling for different control modes
- Cleanup of media resources and handling of device changes
- Browser compatibility, permissions, and troubleshooting

## Project Structure
The media control logic is implemented in a single React component with associated styles and minimal server/signaling wiring. The UI is built with a glassmorphic control bar and responsive video areas.

```mermaid
graph TB
A["index.html<br/>Root container"] --> B["main.jsx<br/>React root"]
B --> C["App.jsx<br/>Conference UI + Media Control"]
C --> D["App.css<br/>Controls + Layout"]
C -.-> E["server.js<br/>Signaling (Socket.IO)"]
C -.-> F["vite.config.js<br/>Dev server + proxy"]
```

**Diagram sources**
- [index.html:1-16](file://index.html#L1-L16)
- [main.jsx:1-10](file://src/main.jsx#L1-L10)
- [App.jsx:1-417](file://src/App.jsx#L1-L417)
- [App.css:1-408](file://src/App.css#L1-L408)
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

**Section sources**
- [index.html:1-16](file://index.html#L1-L16)
- [main.jsx:1-10](file://src/main.jsx#L1-L10)
- [App.jsx:1-417](file://src/App.jsx#L1-L417)
- [App.css:1-408](file://src/App.css#L1-L408)
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

## Core Components
- Media state and refs: microphone/camera on/off, sharing state, local and screen streams, peer connection, data channel, and video refs.
- Media acquisition: camera/mic via getUserMedia, screen via getDisplayMedia.
- Track manipulation: toggling audio/video tracks via enabled property, replacing video tracks for screen sharing.
- UI controls: microphone, camera, screen share, and chat toggle buttons with visual feedback.
- Peer connection lifecycle: ICE candidates, offers/answers, ontrack handling, and connection state updates.
- Cleanup: stopping tracks and closing peer connections on unmount.

**Section sources**
- [App.jsx:10-52](file://src/App.jsx#L10-L52)
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [App.jsx:201-217](file://src/App.jsx#L201-L217)
- [App.jsx:219-266](file://src/App.jsx#L219-L266)
- [App.jsx:54-109](file://src/App.jsx#L54-L109)
- [App.jsx:127-180](file://src/App.jsx#L127-L180)

## Architecture Overview
The media control integrates with WebRTC and Socket.IO signaling. The UI triggers media operations that update MediaStreamTrack states and replace tracks in the peer connection. Remote peer’s screen sharing is detected via track metadata.

```mermaid
sequenceDiagram
participant U as "User"
participant UI as "Controls Bar"
participant APP as "App.jsx"
participant PC as "RTCPeerConnection"
participant SD as "Screen Stream"
participant LS as "Local Stream"
participant REM as "Remote Peer"
U->>UI : Click "Screen Share"
UI->>APP : toggleShareScreen()
alt Stopping share
APP->>PC : find video sender
APP->>PC : replaceTrack(camera track)
APP->>SD : stop tracks
APP->>LS : restore preview
else Starting share
APP->>SD : getDisplayMedia()
APP->>PC : find video sender
APP->>PC : replaceTrack(screen track)
APP->>LS : show screen in preview
SD-->>APP : onended -> toggleShareScreen()
end
APP->>REM : send screen-status via DataChannel
```

**Diagram sources**
- [App.jsx:219-266](file://src/App.jsx#L219-L266)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

**Section sources**
- [App.jsx:219-266](file://src/App.jsx#L219-L266)
- [App.jsx:68-79](file://src/App.jsx#L68-L79)

## Detailed Component Analysis

### Media Acquisition and Initial Setup
- Acquire camera and microphone via getUserMedia when joining a room.
- Store the resulting MediaStream in a ref for later track manipulation.
- Attach the local stream to the local video element once the conference view is mounted.

Key behaviors:
- Error handling for getUserMedia failures (e.g., blocked permissions).
- Stream stored in a ref for global access across toggles and screen share.

**Section sources**
- [App.jsx:183-199](file://src/App.jsx#L183-L199)
- [App.jsx:33-38](file://src/App.jsx#L33-L38)

### Microphone Toggle
- Locate the audio track from the local stream.
- Toggle the track.enabled property.
- Update UI state to reflect active/inactive.

Implementation highlights:
- Uses track.enabled to mute/unmute without removing the track.
- Synchronizes UI class and icon with micOn state.

**Section sources**
- [App.jsx:201-208](file://src/App.jsx#L201-L208)

### Camera Toggle
- Locate the video track from the local stream.
- Toggle the track.enabled property.
- Update UI state to reflect active/inactive.

Implementation highlights:
- Independent control from microphone toggle.
- Visual feedback via control button styling.

**Section sources**
- [App.jsx:210-217](file://src/App.jsx#L210-L217)

### Screen Sharing
- Start screen sharing via getDisplayMedia and store the screen stream.
- Replace the existing video sender’s track with the screen track.
- Update UI to show the screen in the local preview.
- When the screen track ends (browser UI), automatically stop sharing and restore camera.
- Notify the remote peer about screen sharing status via DataChannel.

Track replacement:
- Find the video sender from the peer connection and call replaceTrack.
- Restore camera preview after stopping.

**Section sources**
- [App.jsx:219-266](file://src/App.jsx#L219-L266)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

### Remote Screen Detection
- When receiving remote tracks, inspect the first video track.
- Detect screen sharing by checking the track label or contentHint.
- Update remoteSharing state accordingly.

**Section sources**
- [App.jsx:68-79](file://src/App.jsx#L68-L79)

### Media Device Management
- Camera/mic: acquired via getUserMedia during room join.
- Screen: acquired via getDisplayMedia when starting screen share.
- No explicit device enumeration or device change notifications are implemented in the current code.

Note: If future enhancements are needed, consider adding:
- navigator.mediaDevices.enumerateDevices() to list devices.
- navigator.mediaDevices.ondevicechange to listen for device availability changes.
- Device selection UI to switch cameras/microphones dynamically.

**Section sources**
- [App.jsx:185-189](file://src/App.jsx#L185-L189)
- [App.jsx:238-241](file://src/App.jsx#L238-L241)

### UI Controls and Visual Feedback
- Microphone button: toggles micOn state and applies off/active classes.
- Camera button: toggles camOn state and applies off/active classes.
- Screen share button: toggles sharing state, applies active class, and disables when peer is not connected.
- Chat button: toggles chat panel visibility.

Styling:
- ctrl-btn base styles with hover and disabled states.
- off class indicates muted/disabled state.
- active class indicates currently active control (e.g., screen sharing).
- Disabled state prevents interaction when peer is not connected.

**Section sources**
- [App.jsx:340-374](file://src/App.jsx#L340-L374)
- [App.css:215-265](file://src/App.css#L215-L265)

### Integration with WebRTC Peer Connections
- Create RTCPeerConnection with STUN server.
- Add local tracks to the peer connection when establishing the session.
- Handle ICE candidates via signaling.
- Handle ontrack to attach remote streams to the remote video element.
- Detect remote screen sharing via track metadata.
- Manage connection state changes to update peerConnected.

Track replacement:
- Replace video sender’s track when switching between camera and screen share.

**Section sources**
- [App.jsx:54-109](file://src/App.jsx#L54-L109)
- [App.jsx:127-180](file://src/App.jsx#L127-L180)
- [App.jsx:223-229](file://src/App.jsx#L223-L229)

### Cleanup of Media Resources
- On component unmount, close the peer connection and stop all tracks from local and screen streams.
- Ensures no resource leaks and prevents background audio/video usage.

**Section sources**
- [App.jsx:45-52](file://src/App.jsx#L45-L52)

## Dependency Analysis
- React and Socket.IO client are used for UI and signaling.
- Vite dev server proxies Socket.IO traffic to the signaling server.
- Express server provides signaling endpoints and manages rooms.

```mermaid
graph LR
FE["App.jsx"] -- "Socket.IO" --> SIG["server.js"]
FE -- "getUserMedia/getDisplayMedia" --> BROWS["Browser Media APIs"]
FE -- "RTCPeerConnection" --> WEBRTC["WebRTC Stack"]
FE -- "CSS" --> UI["App.css"]
```

**Diagram sources**
- [App.jsx:1-417](file://src/App.jsx#L1-L417)
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [package.json:12-26](file://package.json#L12-L26)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [server.js:1-106](file://server.js#L1-L106)

## Performance Considerations
- Track enable/disable avoids reacquiring media streams, reducing latency and power consumption.
- Replacing tracks preserves the peer connection and avoids renegotiation overhead.
- Using muted=true on local video avoids unnecessary rendering when previewing locally.
- Avoid frequent reinitialization of streams; reuse refs for local and screen streams.

## Troubleshooting Guide
Common issues and resolutions:
- Cannot access camera/mic:
  - Ensure HTTPS or localhost; some browsers block getUserMedia on HTTP.
  - Verify permissions are granted when prompted.
  - Check browser console for errors.
- Peer cannot connect:
  - Confirm both users use the exact same Room ID.
  - Ensure the signaling server is running and Ngrok tunnel is active.
- Video black/no stream:
  - Some browsers block camera/mic on HTTP; use HTTPS via Ngrok or localhost.
- Chat messages not sending:
  - DataChannel requires an active peer connection; wait until both users join.
- “Room is full” error:
  - Rooms support up to two users; ask the other user to leave first.
- Track state inconsistencies:
  - Ensure UI state (micOn/camOn) reflects the actual track.enabled state.
  - If toggles appear out of sync, verify the track reference is still valid and not replaced by screen sharing.
- Device availability problems:
  - The current implementation does not listen for device changes; if devices become unavailable, rejoin the room to reacquire streams.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)
- [App.jsx:195-198](file://src/App.jsx#L195-L198)

## Conclusion
RTC1 implements robust media control using MediaStreamTrack enable/disable for independent microphone and camera toggling, and track replacement for screen sharing. The UI provides clear visual feedback through button styling and icons, while the peer connection maintains a stable WebRTC session. Cleanup routines prevent resource leaks. For advanced scenarios, consider adding device enumeration and device change listeners to improve device management and resilience.