# Real-time Chat

<cite>
**Referenced Files in This Document**
- [App.jsx](file://src/App.jsx)
- [App.css](file://src/App.css)
- [server.js](file://server.js)
- [main.jsx](file://src/main.jsx)
- [index.html](file://index.html)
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
This document explains the real-time chat functionality built on top of WebRTC’s RTCDataChannel. It covers how the chat channel is created, how messages are serialized and transmitted, bidirectional chat communication, the chat panel UI, message history management, automatic scrolling, and integration with peer connection state. It also documents the chat protocol with type-based routing, screen sharing status notifications, fallback handling for non-JSON data, visibility controls, input validation, keyboard shortcuts, accessibility considerations, and delivery guarantees.

## Project Structure
The application is a React client with a signaling server powered by Socket.IO. The chat feature is implemented inside the main application component and relies on WebRTC for media and data transport.

```mermaid
graph TB
subgraph "Client (React)"
A["App.jsx<br/>UI + PeerConnection + DataChannel"]
B["App.css<br/>Styling"]
C["main.jsx<br/>Entry"]
D["index.html<br/>DOM Root"]
end
subgraph "Signaling Server"
S["server.js<br/>Socket.IO Signaling"]
end
D --> C --> A
A --> S
A --> A
A -.-> B
```

**Diagram sources**
- [App.jsx:10-416](file://src/App.jsx#L10-L416)
- [App.css:1-408](file://src/App.css#L1-L408)
- [main.jsx:1-10](file://src/main.jsx#L1-L10)
- [index.html:1-16](file://index.html#L1-L16)
- [server.js:19-63](file://server.js#L19-L63)

**Section sources**
- [App.jsx:10-416](file://src/App.jsx#L10-L416)
- [server.js:19-63](file://server.js#L19-L63)
- [package.json:1-28](file://package.json#L1-L28)

## Core Components
- RTCDataChannel chat channel: Created during peer connection setup and used for bidirectional messaging.
- Message serialization: JSON formatting for structured messages; fallback for non-JSON payloads.
- Chat panel UI: Collapsible panel with message history, input field, and send button.
- Message history management: Immutable updates to messages array; automatic scroll to latest.
- Protocol: Type-based routing with “chat” and “screen-status” messages.
- Delivery guarantees: Best-effort delivery via unreliable RTCDataChannel; no explicit acks or retries.

**Section sources**
- [App.jsx:87-125](file://src/App.jsx#L87-L125)
- [App.jsx:268-287](file://src/App.jsx#L268-L287)
- [App.jsx:377-414](file://src/App.jsx#L377-L414)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

## Architecture Overview
The chat relies on a signaling server to exchange SDP offers/answers and ICE candidates, while the actual chat messages traverse the RTCDataChannel.

```mermaid
sequenceDiagram
participant L as "Local App (App.jsx)"
participant Sign as "Signaling Server (server.js)"
participant R as "Remote App (App.jsx)"
L->>Sign : "join-room(roomId)"
Sign-->>R : "peer-joined(socketId)"
R->>Sign : "offer(to, offer)"
Sign-->>L : "offer(from, offer)"
L->>L : "createPeerConnection(remoteId)"
L->>L : "createDataChannel('chat')"
L->>R : "answer(to, answer)"
Sign-->>R : "answer(from, answer)"
R->>R : "createPeerConnection(remoteId)"
R->>R : "ondatachannel -> setupDataChannel"
Note over L,R : "Peer connected and DC ready"
L->>R : "JSON {type : 'chat', text : ...}"
R->>R : "onmessage -> parse JSON"
R-->>L : "JSON {type : 'screen-status', sharing : true/false}"
L->>L : "onmessage -> update remoteSharing"
```

**Diagram sources**
- [App.jsx:128-180](file://src/App.jsx#L128-L180)
- [App.jsx:54-109](file://src/App.jsx#L54-L109)
- [App.jsx:87-125](file://src/App.jsx#L87-L125)
- [server.js:22-62](file://server.js#L22-L62)

## Detailed Component Analysis

### RTCDataChannel Creation and Setup
- The caller creates the data channel named “chat” immediately after establishing the peer connection.
- The callee receives the channel via the ondatachannel event and sets up the same handler.
- The data channel is stored in a ref for later use.

```mermaid
flowchart TD
Start(["createPeerConnection(remoteId)"]) --> Caller{"Caller?"}
Caller --> |Yes| CreateDC["pc.createDataChannel('chat')"]
Caller --> |No| WaitDC["pc.ondatachannel"]
CreateDC --> Setup["setupDataChannel(dc)"]
WaitDC --> Setup
Setup --> Ready["dc.onmessage configured"]
Ready --> End(["Ready to send/receive"])
```

**Diagram sources**
- [App.jsx:54-109](file://src/App.jsx#L54-L109)
- [App.jsx:87-125](file://src/App.jsx#L87-L125)

**Section sources**
- [App.jsx:54-109](file://src/App.jsx#L54-L109)
- [App.jsx:87-125](file://src/App.jsx#L87-L125)

### Message Serialization and Protocol
- Messages are sent as JSON strings containing a type field and payload.
- Supported types:
  - chat: carries text payload.
  - screen-status: carries a boolean sharing flag.
- Fallback handling:
  - If incoming data is not valid JSON, it is treated as a plain chat message with type “chat”.

```mermaid
flowchart TD
In(["onmessage(e)"]) --> TryParse["Try JSON.parse(e.data)"]
TryParse --> |Success| Route{"data.type"}
TryParse --> |Failure| Fallback["Fallback: {type:'chat', text:e.data}"]
Route --> |chat| AddChat["Add to messages as remote"]
Route --> |screen-status| UpdateShare["Set remoteSharing"]
Fallback --> AddChat
AddChat --> Out(["Render chat panel"])
UpdateShare --> Out
```

**Diagram sources**
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

**Section sources**
- [App.jsx:111-125](file://src/App.jsx#L111-L125)

### Sending Messages via sendDataMessage
- The function checks the data channel readiness and sends a JSON-serialized message.
- Example invocations:
  - Sending a chat message: [sendChat:275-280](file://src/App.jsx#L275-L280) calls [sendDataMessage:268-273](file://src/App.jsx#L268-L273) with {type: 'chat', text: ...}.
  - Sending screen status: [toggleShareScreen:219-266](file://src/App.jsx#L219-L266) calls [sendDataMessage:268-273](file://src/App.jsx#L268-L273) with {type: 'screen-status', sharing: true/false}.

```mermaid
sequenceDiagram
participant UI as "Chat Input"
participant App as "App.jsx"
participant DC as "RTCDataChannel"
UI->>App : "sendChat()"
App->>App : "sendDataMessage({type : 'chat', text})"
App->>DC : "send(JSON.stringify(data))"
DC-->>RemoteApp : "JSON {type : 'chat', text}"
```

**Diagram sources**
- [App.jsx:268-287](file://src/App.jsx#L268-L287)

**Section sources**
- [App.jsx:268-287](file://src/App.jsx#L268-L287)

### Receiving Messages and Chat State Synchronization
- Incoming messages are parsed; unknown types fall back to chat.
- Chat messages update the local message history.
- Screen status messages update the remote sharing state, influencing UI layout and labels.

```mermaid
flowchart TD
Receive(["onmessage"]) --> Parse["JSON.parse or fallback"]
Parse --> Type{"type"}
Type --> |chat| Append["Append to messages"]
Type --> |screen-status| Sync["Set remoteSharing"]
Append --> Render["Auto-scroll + re-render"]
Sync --> Layout["Update labels and layouts"]
```

**Diagram sources**
- [App.jsx:111-125](file://src/App.jsx#L111-L125)
- [App.jsx:312-375](file://src/App.jsx#L312-L375)

**Section sources**
- [App.jsx:111-125](file://src/App.jsx#L111-L125)
- [App.jsx:312-375](file://src/App.jsx#L312-L375)

### Chat Panel UI, History, and Auto-scroll
- Visibility controlled by a boolean state; toggled via a control button.
- Message history is an array of objects with from and text fields.
- Auto-scroll behavior ensures the latest message is always visible.

```mermaid
flowchart TD
Open["Toggle chatOpen"] --> Panel{"chatOpen?"}
Panel --> |true| Show["Render chat-panel"]
Panel --> |false| Hide["Do not render"]
Show --> History["Map messages to DOM"]
History --> Scroll["useEffect -> scrollIntoView"]
Scroll --> View["Latest message visible"]
```

**Diagram sources**
- [App.jsx:377-414](file://src/App.jsx#L377-L414)
- [App.jsx:40-43](file://src/App.jsx#L40-L43)

**Section sources**
- [App.jsx:377-414](file://src/App.jsx#L377-L414)
- [App.jsx:40-43](file://src/App.jsx#L40-L43)
- [App.css:266-408](file://src/App.css#L266-L408)

### Input Validation, Keyboard Shortcuts, and Accessibility
- Input validation: Prevents sending empty messages.
- Keyboard shortcut: Enter key submits the message; Shift+Enter is allowed for multi-line editing.
- Accessibility considerations:
  - Buttons have titles and aria roles via class names and labels.
  - Disabled states for inputs and buttons reflect peer connection state.
  - Focus styles and hover states improve usability.

**Section sources**
- [App.jsx:275-287](file://src/App.jsx#L275-L287)
- [App.jsx:399-411](file://src/App.jsx#L399-L411)
- [App.css:215-265](file://src/App.css#L215-L265)

### Integration with Peer Connection State
- Peer connection state changes update a boolean flag used to enable/disable chat controls.
- When a peer leaves, the peer connection and data channel are cleaned up, and UI resets.

```mermaid
sequenceDiagram
participant PC as "RTCPeerConnection"
participant App as "App.jsx"
participant Sign as "Signaling Server"
PC-->>App : "onconnectionstatechange"
App->>App : "setPeerConnected(state === 'connected')"
Sign-->>App : "peer-left"
App->>App : "close pc, reset dc, clear streams"
```

**Diagram sources**
- [App.jsx:81-85](file://src/App.jsx#L81-L85)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

**Section sources**
- [App.jsx:81-85](file://src/App.jsx#L81-L85)
- [App.jsx:158-165](file://src/App.jsx#L158-L165)

## Dependency Analysis
- Client-side dependencies:
  - React for UI and state management.
  - socket.io-client for signaling.
  - WebRTC APIs for media and data channels.
- Server-side dependencies:
  - Express and Socket.IO for signaling.
  - Ngrok integration for public URLs.

```mermaid
graph LR
React["React (UI)"] --> Signaling["Socket.IO Client"]
Signaling --> Server["Socket.IO Server"]
React --> WebRTC["WebRTC APIs"]
WebRTC --> DataCh["RTCDataChannel"]
DataCh --> React
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:12-14](file://server.js#L12-L14)
- [App.jsx:1-3](file://src/App.jsx#L1-L3)

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:12-14](file://server.js#L12-L14)
- [App.jsx:1-3](file://src/App.jsx#L1-L3)

## Performance Considerations
- RTCDataChannel is best-effort and unordered; there are no built-in acknowledgments or retries.
- Message throughput depends on network conditions; large payloads increase latency risk.
- Rendering many messages is lightweight due to immutable updates and efficient DOM diffing.
- Auto-scroll triggers on every message; consider debouncing if performance becomes a concern.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Data channel not open:
  - Ensure the peer connection is established and the data channel is created before sending.
  - Verify the ready state before invoking the send function.
- Non-JSON messages:
  - The receiver falls back to treating the payload as a chat message; confirm sender is sending JSON.
- No messages received:
  - Confirm both sides are on the same room and the signaling server is reachable.
  - Check peer connection state and that ondatachannel is firing.
- Screen status not updating:
  - Verify the sender emits screen-status messages and the receiver parses them.
- UI not reflecting peer state:
  - Ensure onconnectionstatechange is updating the connected flag and controls are disabled/enabled accordingly.

**Section sources**
- [App.jsx:268-273](file://src/App.jsx#L268-L273)
- [App.jsx:111-125](file://src/App.jsx#L111-L125)
- [App.jsx:81-85](file://src/App.jsx#L81-L85)

## Conclusion
The chat feature leverages RTCDataChannel for low-latency, bidirectional messaging with a simple JSON-based protocol. It integrates tightly with the peer connection lifecycle, provides a clean UI with auto-scrolling message history, and handles edge cases gracefully. While delivery guarantees are not provided by the underlying channel, the design supports reliable user experience through immediate feedback and clear state indicators.