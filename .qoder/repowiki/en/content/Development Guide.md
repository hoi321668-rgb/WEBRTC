# Development Guide

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [vite.config.js](file://vite.config.js)
- [index.html](file://index.html)
- [src/main.jsx](file://src/main.jsx)
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
- [server.js](file://server.js)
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
8. [Testing Strategies](#testing-strategies)
9. [Debugging Techniques](#debugging-techniques)
10. [Coding Standards and Naming Conventions](#coding-standards-and-naming-conventions)
11. [Development Workflow](#development-workflow)
12. [Extending Functionality](#extending-functionality)
13. [Contribution Guidelines](#contribution-guidelines)
14. [Deployment Preparation](#deployment-preparation)
15. [Troubleshooting Guide](#troubleshooting-guide)
16. [Conclusion](#conclusion)

## Introduction
This guide provides a comprehensive development and contribution roadmap for the RTC1 project, a peer-to-peer video conferencing application built with React, WebRTC, and Socket.IO. It covers project structure, React component architecture, development workflow, testing, debugging, performance, and deployment preparation. The guide is designed for contributors with varying technical backgrounds.

## Project Structure
The project follows a minimal, layered structure:
- Root scripts and configuration define the development and build lifecycle.
- The frontend is a single-page React application served by Vite.
- The backend is a signaling server using Express and Socket.IO, with optional Ngrok tunneling for external access.

```mermaid
graph TB
A["package.json<br/>Scripts and dependencies"] --> B["Vite Dev Server<br/>vite.config.js"]
B --> C["index.html<br/>Entry HTML"]
C --> D["src/main.jsx<br/>React root"]
D --> E["src/App.jsx<br/>Main component"]
E --> F["src/App.css<br/>Styling"]
G["server.js<br/>Express + Socket.IO"] --> H["Ngrok Tunnel<br/>External access"]
B --> I["Proxy /socket.io<br/>to server.js"]
H --> B
```

**Diagram sources**
- [package.json:1-28](file://package.json#L1-L28)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [index.html:1-16](file://index.html#L1-L16)
- [src/main.jsx:1-10](file://src/main.jsx#L1-L10)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)
- [src/App.css:1-408](file://src/App.css#L1-L408)
- [server.js:1-106](file://server.js#L1-L106)

**Section sources**
- [package.json:1-28](file://package.json#L1-L28)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [index.html:1-16](file://index.html#L1-L16)
- [src/main.jsx:1-10](file://src/main.jsx#L1-L10)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)
- [src/App.css:1-408](file://src/App.css#L1-L408)
- [server.js:1-106](file://server.js#L1-L106)

## Core Components
- React entry and root: Initializes the React application and mounts the root component.
- Main App component: Implements WebRTC signaling, peer connection, media controls, screen sharing, and real-time chat via RTCDataChannel.
- Styling: Provides a glassmorphic UI theme and responsive layouts for lobby and conference views.
- Signaling server: Manages room membership, emits signaling messages, and cleans up on disconnect.
- Vite configuration: Enables React Fast Refresh, sets up a proxy for WebSocket traffic, and allows external hosts.

Key responsibilities:
- src/main.jsx: Mounts the React app to the DOM.
- src/App.jsx: Orchestrates WebRTC, Socket.IO, UI state, and user interactions.
- src/App.css: Defines layout, theming, and responsive behavior.
- server.js: Manages rooms, forwards signaling messages, and starts Ngrok tunnel.
- vite.config.js: Configures dev server, port, proxy, and allowed hosts.

**Section sources**
- [src/main.jsx:1-10](file://src/main.jsx#L1-L10)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)
- [src/App.css:1-408](file://src/App.css#L1-L408)
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

## Architecture Overview
The system consists of:
- Frontend: React SPA served by Vite with Hot Module Replacement (HMR).
- Signaling: Socket.IO server managing room joins and forwarding WebRTC offers/answers/ICE candidates.
- Media: WebRTC peer connections with STUN for NAT traversal.
- Real-time chat: RTCDataChannel for P2P messaging.
- Tunneling: Ngrok exposes the dev server to remote peers.

```mermaid
graph TB
subgraph "Local Machine"
A["Browser A<br/>React App (:5173)"]
B["Signaling Server (:3000)<br/>server.js"]
end
subgraph "Remote Machine"
C["Browser B<br/>React App (:5173)"]
end
D["Ngrok Tunnel<br/>https://xxxx-xxxx.ngrok-free.app"]
A --> D
C --> D
D --> B
A --> B
C --> B
A -. "WebRTC P2P" .-> C
```

**Diagram sources**
- [server.js:1-106](file://server.js#L1-L106)
- [vite.config.js:1-19](file://vite.config.js#L1-L19)
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)

## Detailed Component Analysis

### React Component Architecture
The main App component encapsulates:
- State management for room ID, media toggles, chat visibility, messages, and peer connection status.
- Refs for DOM nodes, media streams, peer connections, and data channels.
- Lifecycle hooks for mounting, cleanup, and chat scrolling.
- WebRTC orchestration: STUN configuration, peer connection creation, ICE candidate handling, track reception, and data channel setup.
- Socket.IO event handlers for joining, offer/answer exchange, ICE candidates, and peer leaving.
- UI rendering for lobby and conference views, including screen share mode and chat panel.

```mermaid
classDiagram
class App {
+state roomId
+state joined
+state micOn
+state camOn
+state sharing
+state chatOpen
+state messages
+state peerConnected
+state remoteSharing
+refs localVideoRef, remoteVideoRef, pcRef, dcRef, localStreamRef, screenStreamRef, remoteIdRef, chatEndRef
+useEffect(mount)
+useEffect(cleanup)
+createPeerConnection(remoteId)
+setupDataChannel(dc)
+joinRoom()
+toggleMic()
+toggleCam()
+toggleShareScreen()
+sendDataMessage(data)
+sendChat()
+handleKeyDown(e)
}
```

**Diagram sources**
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)

**Section sources**
- [src/App.jsx:1-417](file://src/App.jsx#L1-L417)

### Signaling Server Flow
The server manages rooms and forwards signaling messages:
- Tracks rooms with a Map of socket IDs.
- Limits rooms to two participants.
- Emits room events to peers upon join and disconnect.
- Forwards offers, answers, and ICE candidates to the intended recipient.

```mermaid
sequenceDiagram
participant S as "Signaling Server"
participant A as "Browser A"
participant B as "Browser B"
A->>S : "join-room(roomId)"
S-->>B : "peer-joined(socketIdA)"
A->>S : "offer(to : socketIdB, offer)"
S-->>B : "offer(from : socketIdA, offer)"
B->>S : "answer(to : socketIdA, answer)"
S-->>A : "answer(from : socketIdB, answer)"
A->>S : "ice-candidate(to : socketIdB, candidate)"
S-->>B : "ice-candidate(from : socketIdA, candidate)"
B->>S : "ice-candidate(to : socketIdA, candidate)"
S-->>A : "ice-candidate(from : socketIdB, candidate)"
```

**Diagram sources**
- [server.js:19-63](file://server.js#L19-L63)

**Section sources**
- [server.js:1-106](file://server.js#L1-L106)

### Build and Proxy Configuration
Vite configuration:
- Enables React plugin for JSX and HMR.
- Sets dev server port and allows external hosts.
- Proxies /socket.io WebSocket traffic to the signaling server on port 3000.

```mermaid
flowchart TD
Start(["Vite Dev Server"]) --> Port["Port 5173"]
Port --> Proxy["Proxy /socket.io to http://localhost:3000"]
Proxy --> WS["WebSocket /socket.io"]
WS --> Server["server.js (:3000)"]
Start --> App["Serve React App"]
```

**Diagram sources**
- [vite.config.js:4-18](file://vite.config.js#L4-L18)

**Section sources**
- [vite.config.js:1-19](file://vite.config.js#L1-L19)

### Ngrok Tunnel Setup
The server spawns Ngrok to expose the dev server:
- Uses authtoken from environment variables.
- Logs the public URL for sharing with peers.
- Cleans up on exit and SIGINT.

```mermaid
flowchart TD
Start(["server.js"]) --> Spawn["Spawn ngrok binary"]
Spawn --> Log["Log public URL"]
Log --> Run["Keep server running"]
Run --> Exit["Process exit/SIGINT"]
Exit --> Kill["Kill ngrok process"]
```

**Diagram sources**
- [server.js:65-105](file://server.js#L65-L105)

**Section sources**
- [server.js:1-106](file://server.js#L1-L106)

## Dependency Analysis
- Frontend dependencies: React, React DOM, Socket.IO client, and Vite with React plugin.
- Backend dependencies: Express, Socket.IO, Ngrok, and dotenv for environment variables.
- Scripts: dev (Vite), build (Vite), server (Node), start (concurrently runs server and dev).

```mermaid
graph LR
P["package.json"] --> R["React"]
P --> RD["React DOM"]
P --> SIO["Socket.IO Client"]
P --> V["Vite"]
P --> VR["@vitejs/plugin-react"]
P --> E["Express"]
P --> SIOS["Socket.IO Server"]
P --> N["Ngrok"]
P --> C["concurrently"]
P --> D["dotenv"]
```

**Diagram sources**
- [package.json:1-28](file://package.json#L1-L28)

**Section sources**
- [package.json:1-28](file://package.json#L1-L28)

## Performance Considerations
- Minimize re-renders: Use memoization and callbacks for expensive computations.
- Efficient state updates: Batch related state changes to reduce render cycles.
- Media optimization: Disable unused tracks and stop streams on cleanup.
- Network efficiency: Use STUN for NAT traversal and keep signaling minimal.
- Bundle size: Prefer tree-shaking and avoid unnecessary dependencies.
- CSS performance: Use hardware-accelerated properties and avoid heavy animations.

## Testing Strategies
- Unit testing: Use a testing framework to validate pure functions and hooks.
- Integration testing: Simulate WebRTC signaling and peer connection events.
- End-to-end testing: Automate multi-browser scenarios with a tunnel for remote peers.
- Visual regression: Compare UI snapshots across browsers and devices.
- Load testing: Verify signaling server under concurrent room joins.

## Debugging Techniques
- Console logging: Use structured logs for signaling events and ICE candidates.
- Browser DevTools: Inspect network tab for WebSocket traffic and media devices.
- WebRTC inspection: Monitor peer connection state and track stats.
- Socket.IO debugging: Enable verbose logging on the server and client.
- Environment isolation: Test with HTTPS (Ngrok) to avoid getUserMedia restrictions.

## Coding Standards and Naming Conventions
- File naming: Use kebab-case for HTML/CSS/JS files and PascalCase for React components.
- Variables: Use camelCase for state and refs; constants in UPPER_SNAKE_CASE.
- Functions: Use descriptive verbs for actions (e.g., toggleMic, joinRoom).
- Hooks: Prefix custom hooks with use (e.g., useMediaStream).
- CSS: Use BEM-like naming for blocks, elements, and modifiers.
- Imports: Group external, internal, and styles; order alphabetically within groups.

## Development Workflow
- Prerequisites: Node.js LTS and npm.
- Install dependencies: Run the installation script.
- Start development:
  - Terminal 1: Start the signaling server.
  - Terminal 2: Start the Vite dev server.
  - Or use the combined command to run both concurrently.
- Create a tunnel:
  - Configure Ngrok authtoken.
  - Start Ngrok pointing to Vite’s port 5173.
- Test locally and remotely:
  - Use the same Room ID on both machines.
  - Allow camera/mic permissions on HTTPS.
- Build for production:
  - Run the build script to generate optimized assets.

**Section sources**
- [GUIDE.md:38-87](file://GUIDE.md#L38-L87)
- [package.json:6-11](file://package.json#L6-L11)

## Extending Functionality
- Add new UI features:
  - Create new components and integrate into the main layout.
  - Manage state in App.jsx or extract to custom hooks.
- Enhance WebRTC capabilities:
  - Introduce data channels for file transfer or whiteboard.
  - Add recording or media filters.
- Improve signaling:
  - Extend room features (e.g., moderator roles, lobby queue).
  - Add presence indicators and typing notifications.
- Styling enhancements:
  - Introduce CSS custom properties for themes.
  - Add responsive breakpoints and animations.
- Security hardening:
  - Enforce room passwords and JWT tokens.
  - Sanitize chat messages and limit rate.

## Contribution Guidelines
- Branching: Use feature branches prefixed with feature/, fix/, or chore/.
- Commits: Write clear, concise commit messages with imperative mood.
- Pull Requests:
  - Reference related issues and summarize changes.
  - Include screenshots or videos for UI changes.
  - Ensure builds pass and tests are updated.
- Code Review:
  - Focus on correctness, readability, and performance.
  - Verify adherence to naming and styling conventions.
  - Confirm cross-browser compatibility and accessibility.

## Deployment Preparation
- Environment variables:
  - Set Ngrok authtoken for production tunnels.
  - Configure CORS policies for production domains.
- Production build:
  - Run the build script to generate static assets.
  - Serve assets via a CDN or static hosting provider.
- Scaling:
  - Use multiple signaling instances behind a load balancer.
  - Consider TURN servers for restricted networks.
- Monitoring:
  - Log errors and metrics on both frontend and backend.
  - Observe WebRTC statistics and connection quality.

## Troubleshooting Guide
Common issues and resolutions:
- Camera/mic not working: Ensure HTTPS (Ngrok) and allow permissions.
- Peer cannot connect: Verify identical Room ID and active tunnel.
- Black video: Some browsers block getUserMedia on HTTP; use HTTPS or localhost.
- Chat not sending: DataChannel requires an active peer connection; wait for both to join.
- Room full: Rooms support two users; ask the other to leave.

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)

## Conclusion
RTC1 demonstrates a clean separation of concerns between the React frontend, the signaling server, and WebRTC media. By following this guide, contributors can confidently develop, debug, and extend the application while maintaining performance and reliability. Adopt the recommended practices for testing, debugging, and deployment to ensure a smooth development lifecycle.