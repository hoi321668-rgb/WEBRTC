# Architecture Overview

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [server.js](file://server.js)
- [vite.config.js](file://vite.config.js)
- [src/main.jsx](file://src/main.jsx)
- [src/App.jsx](file://src/App.jsx)
- [src/App.css](file://src/App.css)
- [index.html](file://index.html)
- [GUIDE.md](file://GUIDE.md)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [System Architecture](#system-architecture)
3. [Technology Stack](#technology-stack)
4. [Component Interactions](#component-interactions)
5. [Data Flow Analysis](#data-flow-analysis)
6. [Infrastructure and Deployment](#infrastructure-and-deployment)
7. [Scalability Considerations](#scalability-considerations)
8. [Security Considerations](#security-considerations)
9. [NAT Traversal and Connectivity](#nat-traversal-and-connectivity)
10. [Development Workflow](#development-workflow)
11. [Troubleshooting Guide](#troubleshooting-guide)
12. [Conclusion](#conclusion)

## Introduction

RTC1 is a real-time video conferencing application built with modern web technologies, designed to establish peer-to-peer (P2P) connections between two participants. The system leverages WebRTC for media streaming and real-time communication, Socket.IO for signaling coordination, and Ngrok for development tunneling. This architecture enables secure, low-latency communication while maintaining simplicity in deployment and operation.

The application follows a distributed architecture pattern where signaling and media flows operate independently, allowing for efficient resource utilization and scalable deployment across various network environments.

## System Architecture

The RTC1 system employs a hybrid architecture combining client-side WebRTC peer connections with server-mediated signaling. The architecture consists of three primary layers:

```mermaid
graph TB
subgraph "Client Layer"
A[Browser A - Local Participant]
B[Browser B - Remote Participant]
A --> C[React Application]
B --> D[React Application]
end
subgraph "Signaling Layer"
E[Express Server]
F[Socket.IO Server]
G[Room Management]
end
subgraph "Media Layer"
H[WebRTC Peer A]
I[WebRTC Peer B]
J[STUN/TURN Servers]
end
subgraph "Development Infrastructure"
K[Vite Dev Server]
L[Ngrok Tunnel]
M[Proxy Configuration]
end
C --> E
D --> E
E --> F
F --> G
G --> H
G --> I
H --> J
I --> J
K --> L
L --> E
M --> E
```

**Diagram sources**
- [server.js:12-14](file://server.js#L12-L14)
- [vite.config.js:6-17](file://vite.config.js#L6-L17)
- [src/App.jsx:55-109](file://src/App.jsx#L55-L109)

The architecture implements a 1-on-1 video conferencing model with the following key characteristics:

- **Peer-to-Peer Media Streaming**: Direct browser-to-browser media transmission
- **Server-Mediated Signaling**: Temporary coordination through Socket.IO
- **Independent Data Channels**: Separate signaling and media pathways
- **Dynamic Room Management**: Flexible participant pairing system

## Technology Stack

The RTC1 system utilizes a modern JavaScript/Node.js technology stack optimized for real-time communication:

### Core Dependencies

```mermaid
graph LR
subgraph "Frontend Runtime"
A[React 18.3.1]
B[Socket.IO Client 4.8.1]
C[Socket.IO Server 4.8.1]
end
subgraph "Backend Runtime"
D[Express 4.21.2]
E[Socket.IO Server]
F[CORS 2.8.5]
end
subgraph "Development Tools"
G[Vite 6.0.0]
H[@vitejs/plugin-react]
I[Concurrently 9.1.2]
end
subgraph "Infrastructure"
J[Ngrok 5.0.0-beta.2]
K[Dotenv 17.4.2]
end
A --> B
D --> C
D --> F
G --> H
I --> G
J --> K
```

**Diagram sources**
- [package.json:12-26](file://package.json#L12-L26)

### Development Environment

| Component | Version | Purpose |
|-----------|---------|---------|
| **React** | ^18.3.1 | Frontend framework for UI rendering |
| **Vite** | ^6.0.0 | Fast build tool and dev server |
| **Express** | ^4.21.2 | HTTP server framework |
| **Socket.IO** | ^4.8.1 | Real-time bidirectional event-based communication |
| **Ngrok** | ^5.0.0-beta.2 | Secure tunneling for development |

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)

## Component Interactions

The RTC1 system orchestrates complex interactions between signaling, media, and UI components. The following sequence diagrams illustrate the key operational flows:

### Signaling Protocol Flow

```mermaid
sequenceDiagram
participant ClientA as Browser A
participant Server as Signaling Server
participant ClientB as Browser B
ClientA->>Server : join-room(roomId)
Server->>ClientB : peer-joined(socketId)
ClientB->>Server : join-room(roomId)
Server->>ClientA : peer-joined(socketId)
Note over ClientA,ClientB : Both clients now have peer socket IDs
ClientA->>Server : offer({to : peerId, offer})
Server->>ClientB : offer({from : clientId, offer})
ClientB->>Server : answer({to : clientId, answer})
Server->>ClientA : answer({from : peerId, answer})
loop ICE Candidate Exchange
ClientA->>Server : ice-candidate({to : peerId, candidate})
Server->>ClientB : ice-candidate({from : clientId, candidate})
ClientB->>Server : ice-candidate({to : clientId, candidate})
Server->>ClientA : ice-candidate({from : peerId, candidate})
end
```

**Diagram sources**
- [server.js:22-52](file://server.js#L22-L52)
- [src/App.jsx:128-180](file://src/App.jsx#L128-L180)

### WebRTC Connection Establishment

```mermaid
sequenceDiagram
participant BrowserA as Browser A
participant STUN as STUN Server
participant TURN as TURN Server
participant BrowserB as Browser B
BrowserA->>BrowserA : Create RTCPeerConnection
BrowserA->>STUN : STUN Binding Request
STUN-->>BrowserA : Public IP/Port Discovery
BrowserA->>BrowserB : Offer SDP via Socket.IO
BrowserB->>BrowserB : Create RTCPeerConnection
BrowserB->>BrowserB : Process Offer SDP
BrowserB->>BrowserB : Create Answer SDP
BrowserB->>BrowserA : Answer SDP via Socket.IO
BrowserA->>BrowserA : Process Answer SDP
loop ICE Candidate Collection
BrowserA->>BrowserA : Collect Local Candidates
BrowserA->>BrowserB : ICE Candidate via Socket.IO
BrowserB->>BrowserB : Add Remote Candidate
BrowserB->>BrowserB : Collect Local Candidates
BrowserB->>BrowserA : ICE Candidate via Socket.IO
BrowserA->>BrowserA : Add Remote Candidate
end
BrowserA->>BrowserB : Media Stream (Video/Audio)
BrowserB->>BrowserA : Media Stream (Video/Audio)
```

**Diagram sources**
- [src/App.jsx:55-109](file://src/App.jsx#L55-L109)
- [src/App.jsx:128-180](file://src/App.jsx#L128-L180)

### Data Channel Communication Flow

```mermaid
sequenceDiagram
participant BrowserA as Browser A
participant DataChannel as RTCDataChannel
participant BrowserB as Browser B
BrowserA->>BrowserB : Create DataChannel (Caller)
BrowserB->>BrowserA : Receive DataChannel (Callee)
loop Chat Messages
BrowserA->>DataChannel : Send JSON Message
DataChannel->>BrowserB : Deliver Message
BrowserB->>BrowserB : Parse JSON Message
BrowserB->>BrowserA : Acknowledge Receipt
end
Note over BrowserA,BrowserB : Messages are P2P, no server relay
```

**Diagram sources**
- [src/App.jsx:87-125](file://src/App.jsx#L87-L125)

**Section sources**
- [server.js:19-63](file://server.js#L19-L63)
- [src/App.jsx:128-180](file://src/App.jsx#L128-L180)

## Data Flow Analysis

The RTC1 system implements distinct data pathways for signaling, media streaming, and chat communication:

### Signaling Data Flow

| Data Type | Direction | Transport | Protocol | Security |
|-----------|-----------|-----------|----------|----------|
| Room Join | Client → Server | WebSocket | Socket.IO | HTTPS/TLS |
| Session Offer | Client A → Client B | WebSocket | Socket.IO | Encrypted |
| Session Answer | Client B → Client A | WebSocket | Socket.IO | Encrypted |
| ICE Candidates | Bidirectional | WebSocket | Socket.IO | Encrypted |
| Room Events | Server → Clients | Broadcast | Socket.IO | Encrypted |

### Media Stream Flow

```mermaid
flowchart TD
A[Camera/Microphone] --> B[getUserMedia]
B --> C[Local Media Stream]
C --> D[RTCPeerConnection]
D --> E[STUN/TURN Servers]
E --> F[Remote Peer]
F --> G[Remote Media Stream]
G --> H[Remote Video Element]
I[Screen Capture] --> J[getDisplayMedia]
J --> K[Screen Media Stream]
K --> L[Replace Track]
L --> M[Media Stream Update]
M --> N[Remote Peer Receives]
```

**Diagram sources**
- [src/App.jsx:183-199](file://src/App.jsx#L183-L199)
- [src/App.jsx:219-266](file://src/App.jsx#L219-L266)

### Chat Data Flow

| Message Type | Origin | Transport | Delivery | Storage |
|--------------|--------|-----------|----------|---------|
| Text Messages | RTCDataChannel | WebSocket | P2P | Local Memory |
| Screen Status | RTCDataChannel | WebSocket | P2P | Local State |
| Connection Status | Socket.IO | WebSocket | Server Broadcast | Client State |

**Section sources**
- [src/App.jsx:268-287](file://src/App.jsx#L268-L287)
- [src/App.jsx:111-125](file://src/App.jsx#L111-L125)

## Infrastructure and Deployment

The RTC1 system supports flexible deployment configurations ranging from local development to production environments:

### Development Environment

```mermaid
graph LR
subgraph "Local Development"
A[Vite Dev Server :5173]
B[Express Server :3000]
C[Ngrok Tunnel]
D[Browser Clients]
end
subgraph "Network Configuration"
E[HTTPS/TLS]
F[WebSocket Proxy]
G[STUN/TURN Servers]
end
A --> F
F --> B
C --> A
D --> C
B --> G
```

**Diagram sources**
- [vite.config.js:6-17](file://vite.config.js#L6-L17)
- [server.js:65-105](file://server.js#L65-L105)

### Production Deployment Topology

| Component | Port | Protocol | Description |
|-----------|------|----------|-------------|
| **Signaling Server** | 3000 | HTTP/WS | Express + Socket.IO server |
| **Development Proxy** | 5173 | HTTP/WS | Vite dev server with proxy |
| **Ngrok Tunnel** | 443 | HTTPS | Secure tunnel for external access |
| **WebRTC Media** | Dynamic | UDP/TCP | STUN/TURN server ports |

### Containerization Considerations

```mermaid
graph TB
subgraph "Container Architecture"
A[Docker Image]
B[Node.js Runtime]
C[Express + Socket.IO]
D[Static Assets]
E[Ngrok Binary]
end
subgraph "Environment Variables"
F[NGROK_AUTHTOKEN]
G[PORT]
H[ORIGIN]
end
A --> B
B --> C
B --> D
B --> E
F --> E
G --> C
H --> C
```

**Section sources**
- [server.js:65-105](file://server.js#L65-L105)
- [vite.config.js:6-17](file://vite.config.js#L6-L17)

## Scalability Considerations

The RTC1 architecture implements several scalability strategies for handling increased load and participant growth:

### Current Limitations

- **Room Capacity**: Maximum 2 participants per room (hard-coded limit)
- **Memory Usage**: Each peer connection maintains separate media streams
- **Server Resources**: Single signaling server instance
- **Network Bandwidth**: Direct P2P media streaming reduces server bandwidth

### Scalability Strategies

```mermaid
graph LR
subgraph "Horizontal Scaling"
A[Multiple Signaling Instances]
B[Load Balancer]
C[Shared Redis Store]
end
subgraph "Vertical Scaling"
D[Connection Pool Management]
E[Media Server Aggregation]
F[TURN Server Cluster]
end
subgraph "Optimization Techniques"
G[Connection Reuse]
H[Media Compression]
I[Adaptive Bitrate]
end
A --> B
B --> C
D --> E
E --> F
G --> H
H --> I
```

### Performance Metrics

| Metric | Current Implementation | Scalable Target |
|--------|----------------------|-----------------|
| **Concurrent Rooms** | Limited by single server | Thousands via clustering |
| **Bandwidth Efficiency** | Direct P2P streaming | Optimized adaptive bitrate |
| **Latency** | ~100-300ms | <100ms with optimization |
| **Resource Utilization** | Per-peer memory allocation | Shared media processing |

## Security Considerations

The RTC1 system implements multiple security layers to protect user communications and privacy:

### Transport Security

```mermaid
graph TB
subgraph "Transport Layer Security"
A[HTTPS/TLS Encryption]
B[WebSocket Secure (WSS)]
C[Automatic Certificate Management]
end
subgraph "Authentication & Authorization"
D[Room-Based Access Control]
E[Participant Validation]
F[Session Management]
end
subgraph "Privacy Protection"
G[Media Privacy]
H[Data Channel Encryption]
I[No Server Recording]
end
A --> B
B --> C
D --> E
E --> F
G --> H
H --> I
```

### Security Features

| Aspect | Implementation | Security Benefit |
|--------|----------------|------------------|
| **Signaling Security** | Socket.IO with HTTPS | Prevents message interception |
| **Media Security** | Direct P2P streaming | No server-side media storage |
| **Room Security** | Room ID validation | Access control per room |
| **Data Channel** | WebSocket encryption | Secure chat communication |
| **STUN/TURN** | Configurable servers | Privacy-preserving NAT traversal |

### Vulnerability Mitigation

- **Cross-Site Scripting (XSS)**: React's built-in XSS protection
- **Cross-Site Request Forgery (CSRF)**: Socket.IO CORS configuration
- **Denial of Service**: Room capacity limits and connection cleanup
- **Media Privacy**: No server-side media processing or storage

**Section sources**
- [server.js:12-14](file://server.js#L12-L14)
- [src/App.jsx:5](file://src/App.jsx#L5)

## NAT Traversal and Connectivity

The RTC1 system implements robust NAT traversal mechanisms to enable successful peer connections across diverse network environments:

### STUN Server Configuration

```mermaid
graph LR
subgraph "NAT Types"
A[Full Cone NAT]
B[Restricted Cone NAT]
C[Port Restricted NAT]
D[Symmetric NAT]
end
subgraph "STUN Implementation"
E[Public IP Discovery]
F[Port Mapping Detection]
G[Connection State Tracking]
end
subgraph "Fallback Mechanisms"
H[TURN Server Relay]
I[Relay Candidate Selection]
J[Backup Connection Paths]
end
A --> E
B --> F
C --> G
D --> H
E --> I
F --> J
```

### ICE Candidate Gathering

The system implements comprehensive ICE candidate collection:

| Candidate Type | Purpose | Network Source |
|----------------|---------|----------------|
| **Host Candidate** | Local interface | Direct LAN |
| **Server Reflexive** | Public IP discovery | STUN server |
| **Peer Reflexive** | Remote public address | ICE exchange |
| **Relay Candidate** | TURN server relay | TURN server |

### Connectivity Optimization

```mermaid
flowchart TD
A[ICE Candidate Collection] --> B{Candidate Type}
B --> |Host| C[Direct Connection]
B --> |Server Reflexive| D[Public Connection]
B --> |Peer Reflexive| E[Optimal Path]
B --> |Relay| F[TURN Relay]
C --> G[Connection Established]
D --> G
E --> G
F --> H[Relay Connection]
H --> I[Monitor Quality]
I --> J{Quality OK?}
J --> |Yes| G
J --> |No| K[Try Alternative]
K --> B
```

**Section sources**
- [src/App.jsx:5](file://src/App.jsx#L5)
- [src/App.jsx:62-66](file://src/App.jsx#L62-L66)

## Development Workflow

The RTC1 system provides a streamlined development experience with integrated tooling and automation:

### Build Process

```mermaid
sequenceDiagram
participant Dev as Developer
participant Vite as Vite Dev Server
participant Express as Express Server
participant Ngrok as Ngrok Tunnel
Dev->>Vite : npm run dev
Dev->>Express : npm run server
Dev->>Ngrok : npm start (combined)
Vite->>Vite : Hot Reload
Express->>Express : Socket.IO Server
Ngrok->>Ngrok : Tunnel Creation
Note over Vite,Ngrok : Development Environment Ready
```

### Development Scripts

| Script | Command | Purpose |
|--------|---------|---------|
| **dev** | `vite` | Start Vite development server |
| **build** | `vite build` | Build production assets |
| **server** | `node server.js` | Start signaling server |
| **start** | `concurrently` | Run dev + server + ngrok |

### Environment Configuration

```mermaid
graph TB
subgraph "Environment Setup"
A[.env File]
B[NGROK_AUTHTOKEN]
C[PORT Configuration]
D[CORS Settings]
end
subgraph "Runtime Configuration"
E[Process Environment]
F[Command Line Args]
G[Default Values]
end
A --> B
B --> E
C --> F
D --> G
```

**Section sources**
- [package.json:6-11](file://package.json#L6-L11)
- [server.js:1-105](file://server.js#L1-L105)

## Troubleshooting Guide

Common issues and their solutions in the RTC1 system:

### Connection Issues

| Problem | Symptoms | Solution |
|---------|----------|----------|
| **Room Full Error** | "Room is full (max 2 participants)" | Ask other participant to leave room |
| **Peer Not Found** | No response to join-room | Verify same Room ID on both clients |
| **Connection Timeout** | Peer joins but no media | Check STUN server accessibility |
| **ICE Failure** | Connection fails during negotiation | Verify firewall/NAT settings |

### Media Issues

| Problem | Symptoms | Solution |
|---------|----------|----------|
| **Camera/Mic Access** | Permission denied | Check browser permissions and HTTPS |
| **Black Video Feed** | Video appears black | Verify camera/mic enabled state |
| **Audio Issues** | No audio or poor quality | Check microphone settings and volume |
| **Screen Sharing** | Cannot capture screen | Verify HTTPS and browser support |

### Network Issues

| Problem | Symptoms | Solution |
|---------|----------|----------|
| **Ngrok Connection** | Tunnel unavailable | Check authtoken and internet connectivity |
| **WebSocket Errors** | Signaling failures | Verify proxy configuration and ports |
| **STUN Server Issues** | NAT traversal problems | Check STUN server accessibility |
| **TURN Server Problems** | Connection fallback required | Configure TURN server credentials |

**Section sources**
- [src/App.jsx:167-170](file://src/App.jsx#L167-L170)
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)

## Conclusion

The RTC1 system demonstrates a well-architected real-time communication solution that effectively balances simplicity with functionality. The hybrid architecture leveraging WebRTC for media streaming and Socket.IO for signaling provides an optimal foundation for 1-on-1 video conferencing applications.

### Key Architectural Strengths

- **Efficient Media Delivery**: Direct P2P streaming minimizes server bandwidth requirements
- **Robust Signaling**: Socket.IO provides reliable session coordination
- **Flexible Deployment**: Supports both local development and production environments
- **Security Focus**: Comprehensive encryption and privacy protection measures
- **Scalable Design**: Foundation supports horizontal scaling and optimization

### Future Enhancement Opportunities

- **Multi-Room Support**: Extend room capacity beyond 2 participants
- **Advanced Media Processing**: Implement server-side media transcoding
- **Enhanced Reliability**: Add connection resilience and automatic reconnection
- **Quality Optimization**: Implement adaptive bitrate streaming
- **Monitoring & Analytics**: Add comprehensive system monitoring capabilities

The RTC1 architecture serves as an excellent foundation for building production-ready real-time communication applications while maintaining the flexibility to evolve with changing requirements and technological advances.