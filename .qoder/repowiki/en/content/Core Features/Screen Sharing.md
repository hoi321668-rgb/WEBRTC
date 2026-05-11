# Screen Sharing

<cite>
**Referenced Files in This Document**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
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
This document explains the screen sharing functionality implemented in RTC1, focusing on:
- Using the getDisplayMedia API to capture the screen
- Replacing the active video track with RTCPeerConnection.getSenders() and replaceTrack
- Dynamic media switching between camera and screen tracks
- Screen sharing state management and UI indicators
- Peer notification via RTCDataChannel
- Detection of screen sharing for both local and remote peers
- Browser-specific considerations and user gesture requirements
- Troubleshooting common issues

## Project Structure
The screen sharing feature is implemented in the React application’s main component and styled with CSS. The signaling server manages peer connections and does not interfere with media tracks.

```mermaid
graph TB
subgraph "Browser A (Local)"
A_UI["App.jsx<br/>UI + WebRTC logic"]
A_CSS["App.css<br/>Layout + Theming"]
end
subgraph "Browser B (Remote)"
B_UI["App.jsx<br/>UI + WebRTC logic"]
B_CSS["App.css<br/>Layout + Theming"]
end
Signaling["server.js<br/>Socket.IO signaling"]
A_UI --> |"Socket.IO"| Signaling
B_UI --> |"Socket.IO"| Signaling
A_UI --> |"RTCPeerConnection"| B_UI
B_UI --> |"RTCPeerConnection"| A_UI
A_UI -.->|"RTCDataChannel"| B_UI
```

**Diagram sources**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
- [server.js](file://server.js)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
- [GUIDE.md](file://GUIDE.md)

## Core Components
- Screen sharing state: managed by a boolean flag and reflected in UI controls and layout classes.
- Local media streams: camera audio/video and screen capture streams are stored separately.
- Peer connection: created with STUN and ICE candidates exchanged via signaling.
- Data channel: used to notify peers about screen sharing state changes.
- UI indicators: labels and layout classes reflect whether either participant is sharing.

Key implementation references:
- Screen sharing state and toggle: [src/App.jsx](file://src/App.jsx)
- Local and screen streams storage: [src/App.jsx](file://src/App.jsx)
- Peer connection creation and ICE handling: [src/App.jsx](file://src/App.jsx)
- Data channel setup and message handling: [src/App.jsx](file://src/App.jsx)
- Remote peer screen sharing detection: [src/App.jsx](file://src/App.jsx)
- UI layout and active indicators: [src/App.jsx](file://src/App.jsx), [src/App.css](file://src/App.css)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)

## Architecture Overview
Screen sharing follows a standard WebRTC flow with signaling for negotiation and media replacement during runtime.

```mermaid
sequenceDiagram
participant User as "User"
participant UI as "App.jsx"
participant Media as "getDisplayMedia"
participant PC as "RTCPeerConnection"
participant DC as "RTCDataChannel"
participant Peer as "Remote App.jsx"
User->>UI : "Click Screen Share"
alt "Stopping sharing"
UI->>PC : "getSenders() + replaceTrack(camera video)"
UI->>Media : "stop screen tracks"
UI->>DC : "send {type : 'screen-status', sharing : false}"
UI-->>User : "UI reflects camera"
else "Starting sharing"
UI->>Media : "getDisplayMedia({video : true})"
Media-->>UI : "screenStream"
UI->>PC : "getSenders() + replaceTrack(screen video)"
UI->>DC : "send {type : 'screen-status', sharing : true}"
UI-->>User : "UI shows screen preview"
Note over Media,UI : "onended listener triggers stop"
end
Peer-->>DC : "receives screen-status"
Peer->>Peer : "setRemoteSharing(state)"
Peer-->>Peer : "UI updates remote label and layout"
```

**Diagram sources**
- [src/App.jsx](file://src/App.jsx)

## Detailed Component Analysis

### Screen Capture with getDisplayMedia
- Purpose: Capture the screen or a tab for sharing.
- Activation: Triggered by the user clicking the “Screen” control.
- Behavior:
  - On start: Calls getDisplayMedia with video constraints, stores the resulting stream, and replaces the active video sender’s track.
  - On end: Stops the screen tracks, restores the camera track, and notifies the peer.
- User gesture requirement: getDisplayMedia must be triggered by a user gesture (e.g., button click). The implementation ensures the call occurs in response to a click handler.

Implementation references:
- Toggle function and getDisplayMedia usage: [src/App.jsx](file://src/App.jsx)
- User gesture requirement and error handling: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)

### Track Replacement with RTCPeerConnection.getSenders() and replaceTrack
- Purpose: Dynamically switch the active video track without renegotiation.
- Mechanism:
  - Locate the video sender via pc.getSenders().
  - Replace the sender’s track with the new video track (camera or screen).
  - Update local preview to reflect the new track immediately.
- Failure handling:
  - If no video sender exists, the replacement is skipped.
  - Errors are caught and logged; the UI remains consistent.

Implementation references:
- Sender lookup and replaceTrack: [src/App.jsx](file://src/App.jsx)
- Local preview update after replacement: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)

### Dynamic Media Switching Between Camera and Screen Tracks
- State management:
  - Local state flag indicates whether screen sharing is active.
  - UI toggles the “Screen” button and applies layout classes for screen share mode.
- Switching logic:
  - When stopping: restore camera video track and stop screen tracks.
  - When starting: switch to screen track and show it in the local preview.
- Remote detection:
  - The remote peer’s screen sharing is inferred from the remote video track’s label or contentHint.

Implementation references:
- State flags and UI classes: [src/App.jsx](file://src/App.jsx), [src/App.css](file://src/App.css)
- Remote detection logic: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)

### Screen Sharing State Management and UI Indicators
- Local state:
  - sharing: reflects whether the local participant is currently sharing.
  - remoteSharing: reflects whether the remote participant is sharing.
- UI indicators:
  - Button class “active” highlights the “Screen” control when sharing.
  - Labels include "(Screen)" suffix for local and remote videos when applicable.
  - Layout classes adjust the main and picture-in-picture video areas during screen share.
- Layout logic:
  - screenShareActive determines the presence of screen-share-mode and main/pip classes.

Implementation references:
- State flags and derived layout: [src/App.jsx](file://src/App.jsx)
- UI labels and classes: [src/App.jsx](file://src/App.jsx)
- CSS layout classes: [src/App.css](file://src/App.css)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)

### Peer Notification System Using RTCDataChannel
- Purpose: Inform the remote peer about screen sharing state changes.
- Mechanism:
  - When starting or stopping screen sharing, send a JSON message with type "screen-status" and the boolean sharing state.
  - The remote peer parses incoming messages and updates its remoteSharing state accordingly.
- Reliability:
  - Messages are sent only when the data channel is open.
  - The remote peer’s UI reacts to the received state.

Implementation references:
- Sending notifications: [src/App.jsx](file://src/App.jsx)
- Receiving and applying state: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)

### Screen Sharing Detection for Local and Remote Peers
- Local detection:
  - When starting screen sharing, the local video element is set to the screen stream for immediate preview.
  - When stopping, it reverts to the camera stream.
- Remote detection:
  - The remote peer detects screen sharing by inspecting the remote video track’s label and contentHint.
  - If the label contains “screen” or contentHint equals “detail”, remoteSharing is set to true.

Implementation references:
- Local preview update: [src/App.jsx](file://src/App.jsx)
- Remote detection logic: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)

### Browser-Specific Considerations and User Gesture Requirements
- User gesture requirement:
  - getDisplayMedia must be invoked from a user gesture (e.g., a click). The implementation fulfills this by binding the call to a button handler.
- HTTPS and permissions:
  - getUserMedia and getDisplayMedia require secure contexts. The project runs via HTTPS through Ngrok in development, which satisfies this requirement.
- Tab/window selection:
  - The browser’s native picker allows selecting a tab or window. The implementation captures whatever the user selects.
- Track lifecycle:
  - Screen tracks emit an “ended” event when the user cancels or closes the picker. The implementation listens for this event and automatically stops sharing.

Implementation references:
- User gesture and error handling: [src/App.jsx](file://src/App.jsx)
- HTTPS context via Ngrok: [GUIDE.md](file://GUIDE.md)
- Track ended behavior: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [GUIDE.md](file://GUIDE.md)

### Concrete Examples

- Example: Screen sharing activation
  - Steps: Click the “Screen” control → getDisplayMedia → replaceTrack → notify peer → update UI.
  - References: [src/App.jsx](file://src/App.jsx)

- Example: Track replacement logic
  - Steps: Get video sender → replaceTrack(newTrack) → update local preview.
  - References: [src/App.jsx](file://src/App.jsx)

- Example: Cleanup procedures
  - Steps: Stop screen tracks → clear screen stream reference → reset sharing state → revert local preview to camera.
  - References: [src/App.jsx](file://src/App.jsx)

- Example: Remote peer detection
  - Steps: Inspect remote video track label and contentHint → set remoteSharing accordingly.
  - References: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)

## Dependency Analysis
- Application dependencies:
  - React state and refs manage UI and media state.
  - Socket.IO handles signaling; it does not mediate media tracks.
  - RTCDataChannel carries real-time messages between peers.
- External services:
  - STUN server enables NAT traversal.
  - Ngrok provides HTTPS for development.

```mermaid
graph LR
UI["App.jsx"] --> |"getUserMedia/getDisplayMedia"| Media["Browser Media API"]
UI --> |"createOffer/createAnswer/addIceCandidate"| Signaling["server.js"]
UI --> |"createDataChannel/ondatachannel"| DC["RTCDataChannel"]
UI --> |"getSenders/replaceTrack"| PC["RTCPeerConnection"]
Signaling --> |"join-room/offer/answer/ice-candidate"| UI
```

**Diagram sources**
- [src/App.jsx](file://src/App.jsx)
- [server.js](file://server.js)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [server.js](file://server.js)

## Performance Considerations
- Track replacement avoids renegotiation, minimizing latency and preserving connection state.
- Screen capture can be CPU/GPU intensive; prefer lower resolutions or disable unnecessary effects.
- Ensure the data channel is open before sending notifications to avoid dropped messages.
- Clean up screen tracks promptly to release resources.

## Troubleshooting Guide
Common issues and resolutions:
- Permission denied for camera/mic or screen:
  - Ensure HTTPS context (Ngrok in development) and grant permissions when prompted.
  - Reference: [GUIDE.md](file://GUIDE.md)
- Screen sharing fails to start:
  - Verify the “Screen” button is enabled (peer connected) and the click originates from a user gesture.
  - Reference: [src/App.jsx](file://src/App.jsx)
- Track replacement fails:
  - Confirm a video sender exists; otherwise, the peer may not have a video track yet.
  - Reference: [src/App.jsx](file://src/App.jsx)
- Remote peer not reflecting screen sharing:
  - Ensure the remote peer’s ontrack handler evaluates the video track label or contentHint.
  - Reference: [src/App.jsx](file://src/App.jsx)
- Data channel messages not received:
  - Check that the data channel is open before sending and that the remote peer parses messages correctly.
  - Reference: [src/App.jsx](file://src/App.jsx)
- Cleanup not applied:
  - Ensure screen tracks are stopped and the screen stream reference cleared when stopping sharing.
  - Reference: [src/App.jsx](file://src/App.jsx)

**Section sources**
- [src/App.jsx](file://src/App.jsx)
- [GUIDE.md](file://GUIDE.md)

## Conclusion
RTC1 implements robust screen sharing using modern WebRTC APIs:
- getDisplayMedia captures the screen with user gesture requirements.
- RTCPeerConnection.getSenders() and replaceTrack enable seamless track replacement.
- RTCDataChannel informs peers about sharing state changes.
- Remote detection relies on video track label analysis and contentHint evaluation.
- The UI provides clear indicators for local and remote sharing, with responsive layout adjustments.