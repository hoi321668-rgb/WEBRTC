# Getting Started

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
2. [Prerequisites](#prerequisites)
3. [Installation](#installation)
4. [Initial Setup](#initial-setup)
5. [Development Environment](#development-environment)
6. [Production Environment](#production-environment)
7. [Socket.IO Server Configuration](#socketio-server-configuration)
8. [Ngrok Tunneling](#ngrok-tunneling)
9. [Local Development Server](#local-development-server)
10. [Common Configuration Options](#common-configuration-options)
11. [Environment Variables](#environment-variables)
12. [Practical Examples](#practical-examples)
13. [Troubleshooting Guide](#troubleshooting-guide)
14. [Conclusion](#conclusion)

## Introduction
RTC1 is a peer-to-peer video conferencing application built with modern web technologies. It combines a React frontend with a Node.js signaling server using Socket.IO for real-time communication coordination, while WebRTC handles the actual media streaming between peers. The application supports 1-on-1 video calls with screen sharing and real-time chat via RTCDataChannel.

The system architecture separates concerns between signaling (via Socket.IO) and media transport (via WebRTC), enabling secure peer-to-peer connections with STUN server traversal for NAT traversal.

## Prerequisites
Before installing RTC1, ensure your environment meets the following requirements:

- **Node.js**: Version 16 or higher is required for optimal compatibility with the project dependencies and modern JavaScript features used throughout the codebase.
- **Browser Compatibility**: Modern browsers with WebRTC support are required. Chrome, Firefox, Safari, and Edge are fully supported. HTTPS is mandatory for camera/microphone access in production scenarios.
- **Network Configuration**: Outbound HTTPS access is required for Ngrok tunneling. The application uses ports 3000 (signaling server) and 5173 (Vite dev server) by default.
- **Operating System**: Windows, macOS, or Linux with a recent browser and stable internet connection.

**Section sources**
- [package.json:12-26](file://package.json#L12-L26)
- [server.js:65-68](file://server.js#L65-L68)
- [vite.config.js:6-17](file://vite.config.js#L6-L17)

## Installation
Follow these step-by-step instructions to install RTC1:

1. **Clone or Download the Repository**
   - Obtain the project files from the repository location
   - Navigate to the project directory in your terminal

2. **Install Dependencies**
   ```bash
   npm install
   ```
   This command installs both production and development dependencies as defined in the package manifest.

3. **Verify Installation**
   - Check that the `node_modules` directory is created
   - Confirm all required packages are present in `package.json`

**Section sources**
- [package.json:6-11](file://package.json#L6-L11)
- [GUIDE.md:38-43](file://GUIDE.md#L38-L43)

## Initial Setup
After installation, configure the basic environment for development:

1. **Start the Development Servers**
   - Terminal 1: Start the signaling server
     ```bash
     node server.js
     ```
   - Terminal 2: Start the Vite development server
     ```bash
     npm run dev
     ```
   - Or use the convenience script to run both concurrently
     ```bash
     npm start
     ```

2. **Access the Application Locally**
   - Open your browser to `http://localhost:5173`
   - The React application should load with the lobby interface

3. **Configure Ngrok Tunnel**
   - Install Ngrok globally if not already installed
   - Create an authtoken for persistent tunneling
   - Start the tunnel pointing to port 5173

**Section sources**
- [GUIDE.md:45-65](file://GUIDE.md#L45-L65)
- [server.js:69-98](file://server.js#L69-L98)

## Development Environment
The development environment consists of two primary components working in tandem:

### Frontend Development Server
- **Port**: 5173
- **Framework**: Vite with React
- **Features**: Hot module replacement, proxy configuration for Socket.IO, and development optimizations

### Backend Signaling Server
- **Port**: 3000
- **Framework**: Express.js with Socket.IO
- **Features**: Room management, peer signaling, and automatic Ngrok tunnel creation

### Proxy Configuration
The Vite development server includes a proxy configuration that routes Socket.IO traffic to the signaling server:

```javascript
proxy: {
  '/socket.io': {
    target: 'http://localhost:3000',
    ws: true,
    changeOrigin: true,
  },
},
```

**Section sources**
- [vite.config.js:6-17](file://vite.config.js#L6-L17)
- [server.js:12-14](file://server.js#L12-L14)

## Production Environment
For production deployment, consider the following configuration:

### Build Process
1. **Create Production Build**
   ```bash
   npm run build
   ```
   This generates optimized static assets in the `dist` directory.

2. **Serve Static Assets**
   - Deploy the `dist` folder to your preferred hosting platform
   - Configure your web server to serve static files from the `dist` directory

3. **Deploy Signaling Server**
   - Run the Node.js server separately
   - Configure environment variables for production deployment
   - Set up reverse proxy if needed

### Security Considerations
- **CORS Configuration**: The development server allows all origins for testing, but restrict CORS in production
- **HTTPS Requirement**: Essential for camera/microphone access in browsers
- **Token Management**: Use environment variables for sensitive configuration

**Section sources**
- [package.json:8](file://package.json#L8)
- [server.js:12-14](file://server.js#L12-L14)

## Socket.IO Server Configuration
The Socket.IO server handles real-time signaling between peers:

### Server Initialization
The server creates an HTTP server and initializes Socket.IO with CORS configuration:

```javascript
const io = new Server(httpServer, {
  cors: { origin: '*' },
});
```

### Room Management
Rooms are tracked using a Map structure with room IDs as keys and sets of socket IDs as values. Each room supports a maximum of 2 participants for 1-on-1 calls.

### Event Handling
The server manages several key events:
- `join-room`: Validates room capacity and notifies other participants
- `offer`: Handles WebRTC offer exchange between peers
- `answer`: Manages WebRTC answer exchange
- `ice-candidate`: Processes ICE candidate signaling
- `disconnect`: Cleans up room membership on peer disconnect

### Connection Lifecycle
```mermaid
sequenceDiagram
participant Client as "Client"
participant Server as "Socket.IO Server"
participant Room as "Room Manager"
Client->>Server : join-room(roomId)
Server->>Room : Check capacity (<=2)
Room-->>Server : Room available?
alt Room available
Server->>Client : Acknowledge join
Server->>Room : Add socket to room
Server->>OtherPeers : peer-joined(socketId)
else Room full
Server->>Client : room-full
end
```

**Diagram sources**
- [server.js:19-63](file://server.js#L19-L63)

**Section sources**
- [server.js:12-14](file://server.js#L12-L14)
- [server.js:16-63](file://server.js#L16-L63)

## Ngrok Tunneling
Ngrok provides secure HTTPS tunnels for exposing the local development server to remote clients:

### Automatic Tunnel Creation
The server automatically spawns an Ngrok process when started:

```mermaid
flowchart TD
Start([Server Start]) --> Spawn["Spawn Ngrok Process"]
Spawn --> Configure["Configure Authtoken<br/>and Port 5173"]
Configure --> Monitor["Monitor Process Output"]
Monitor --> Extract["Extract Tunnel URL"]
Extract --> Log["Log Public URL"]
Log --> Ready["Ready for Remote Access"]
Monitor --> Error["Handle Errors"]
Error --> LogError["Log Error Messages"]
```

**Diagram sources**
- [server.js:69-98](file://server.js#L69-L98)

### Manual Tunnel Setup
For manual control, use the following commands:
```bash
ngrok config add-authtoken YOUR_TOKEN
ngrok http 5173
```

### Tunnel Configuration
- **Target Port**: 5173 (Vite dev server)
- **Authtoken**: Configured via environment variable
- **Logging**: Verbose logging to stdout for monitoring

**Section sources**
- [server.js:69-98](file://server.js#L69-L98)
- [GUIDE.md:67-86](file://GUIDE.md#L67-L86)

## Local Development Server
The local development server provides a seamless development experience:

### Vite Configuration
The development server runs on port 5173 with the following key features:
- **Hot Reload**: Automatic page refresh on code changes
- **Proxy**: Routes Socket.IO requests to the signaling server
- **Allowed Hosts**: Enables Ngrok host header support

### React Application Bootstrap
The React application is bootstrapped through the main entry point:

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant Vite as "Vite Dev Server"
participant React as "React App"
participant Socket as "Socket.IO Client"
Browser->>Vite : Load index.html
Vite->>Browser : Serve React bundle
Browser->>React : Execute main.jsx
React->>Socket : Connect to signaling server
Socket-->>React : Connection established
```

**Diagram sources**
- [index.html:13](file://index.html#L13)
- [src/main.jsx:5-9](file://src/main.jsx#L5-L9)
- [src/App.jsx:8](file://src/App.jsx#L8)

**Section sources**
- [vite.config.js:6-17](file://vite.config.js#L6-L17)
- [index.html:13](file://index.html#L13)
- [src/main.jsx:5-9](file://src/main.jsx#L5-L9)

## Common Configuration Options
Several configuration options can be adjusted for different deployment scenarios:

### Port Configuration
- **Signaling Server Port**: 3000 (hardcoded in server.js)
- **Development Server Port**: 5173 (configured in vite.config.js)

### CORS Settings
The development server uses permissive CORS settings suitable for local development. For production, tighten CORS policies to specific origins.

### Proxy Settings
The Vite proxy configuration ensures Socket.IO requests are properly routed to the signaling server during development.

### Room Capacity
Rooms are limited to 2 participants for 1-on-1 video calls. This constraint is enforced in the server logic.

**Section sources**
- [server.js:65-68](file://server.js#L65-L68)
- [vite.config.js:6-17](file://vite.config.js#L6-L17)
- [server.js:27-30](file://server.js#L27-L30)

## Environment Variables
The application uses environment variables for configuration:

### Required Variables
- **NGROK_AUTHTOKEN**: Authentication token for Ngrok tunneling
  - Location: `.env` file in project root
  - Usage: Passed to Ngrok process during startup

### Variable Usage Pattern
Environment variables are loaded using dotenv at server startup:

```mermaid
flowchart LR
EnvFile[".env file"] --> Dotenv["dotenv.load"]
Dotenv --> ProcessEnv["process.env"]
ProcessEnv --> Ngrok["Ngrok Process"]
```

**Diagram sources**
- [server.js:1](file://server.js#L1)
- [server.js:72-76](file://server.js#L72-L76)

**Section sources**
- [server.js:1](file://server.js#L1)
- [server.js:72-76](file://server.js#L72-L76)

## Practical Examples
Here are practical examples for common setup scenarios:

### Starting the Application Locally
1. **Single Terminal Approach**
   ```bash
   # Terminal 1
   node server.js
   
   # Terminal 2  
   npm run dev
   ```

2. **Concurrent Startup**
   ```bash
   npm start
   ```

### Accessing the Interface
1. **Local Access**: Open `http://localhost:5173` in your browser
2. **Remote Access**: Use the Ngrok URL provided in the server logs
3. **Room Creation**: Enter a room ID (e.g., "my-room") and click "Join Room"

### Verifying Installation
1. **Server Logs**: Look for "Signaling server running on http://localhost:3000"
2. **Tunnel Status**: Verify Ngrok shows a public HTTPS URL
3. **Browser Permissions**: Allow camera/microphone access when prompted
4. **Connection Test**: Join the same room from two different browsers/devices

### Testing the Complete Workflow
1. **Machine A (Local)**: Access `http://localhost:5173`, join room, see self-view
2. **Machine B (Remote)**: Access Ngrok URL, join same room, see peer connection
3. **Expected Outcome**: Both users see each other's video in a 50-50 split view

**Section sources**
- [GUIDE.md:88-114](file://GUIDE.md#L88-L114)

## Troubleshooting Guide
Common issues and their solutions:

### Camera/Microphone Issues
- **Problem**: Cannot access camera/microphone
- **Solution**: Ensure HTTPS is used (Ngrok provides this) and grant browser permissions

### Connection Problems
- **Problem**: Peer cannot connect or "Room is full" error
- **Solution**: Verify both parties use the exact same room ID and ensure room capacity is respected

### Video Quality Issues
- **Problem**: Black screen or no video feed
- **Solution**: Check browser permissions, ensure HTTPS, and verify STUN server connectivity

### Chat Functionality
- **Problem**: Chat messages not sending
- **Solution**: DataChannel requires an active peer connection; wait for both users to join

### Development Server Issues
- **Problem**: Port conflicts or proxy errors
- **Solution**: Check that ports 3000 and 5173 are available, verify proxy configuration

### Ngrok Tunneling
- **Problem**: Tunnel fails to establish
- **Solution**: Verify authtoken configuration and network connectivity

**Section sources**
- [GUIDE.md:115-124](file://GUIDE.md#L115-L124)

## Conclusion
RTC1 provides a comprehensive peer-to-peer video conferencing solution with clear separation between signaling and media transport. The modular architecture, combining React for the frontend with Node.js and Socket.IO for signaling, creates a scalable foundation for real-time communication applications.

Key advantages of this setup include:
- **Secure Peer-to-Peer**: Media streams bypass the server, reducing bandwidth costs
- **Real-Time Features**: Socket.IO enables efficient signaling coordination
- **Cross-Platform**: Works across modern browsers and operating systems
- **Easy Deployment**: Clear separation of concerns simplifies production deployment

For production environments, focus on tightening security configurations, implementing proper HTTPS, and setting up reliable infrastructure for both the signaling server and media routing.