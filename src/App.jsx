import { useState, useRef, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import './App.css';

const ICE_SERVERS = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

// Connect to the same origin (works with Ngrok proxy)
const socket = io('/', { path: '/socket.io' });

export default function App() {
  // ── State ──
  const [roomId, setRoomId] = useState('');
  const [meetingName, setMeetingName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [joined, setJoined] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [msgInput, setMsgInput] = useState('');
  const [peerConnected, setPeerConnected] = useState(false);
  const [remoteSharing, setRemoteSharing] = useState(false);
  const [remoteDisplayName, setRemoteDisplayName] = useState('');

  // ── Refs ──
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteIdRef = useRef(null);
  const chatEndRef = useRef(null);
  const displayNameRef = useRef(displayName);

  useEffect(() => {
    displayNameRef.current = displayName;
  }, [displayName]);

  // Attach local stream to video element once conference view is mounted
  useEffect(() => {
    if (joined && localStreamRef.current && localVideoRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [joined]);

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Cleanup on unmount ──
  useEffect(() => {
    return () => {
      pcRef.current?.close();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // ── Create RTCPeerConnection ──
  const createPeerConnection = useCallback(
    (remoteId) => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;
      remoteIdRef.current = remoteId;

      // Send ICE candidates via signaling
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit('ice-candidate', { to: remoteId, candidate: e.candidate });
        }
      };

      // Receive remote tracks
      pc.ontrack = (e) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = e.streams[0];
        }
        // Detect if remote is sharing screen (screen tracks have specific labels/contentHint)
        const videoTrack = e.streams[0]?.getVideoTracks()[0];
        if (videoTrack) {
          setRemoteSharing(videoTrack.label.toLowerCase().includes('screen') ||
            videoTrack.contentHint === 'detail');
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setPeerConnected(true);
        if (['disconnected', 'failed', 'closed'].includes(pc.connectionState))
          setPeerConnected(false);
      };

      // ── RTCDataChannel (Chat) ──
      // Caller creates the data channel
      const dc = pc.createDataChannel('chat');
      setupDataChannel(dc);
      dcRef.current = dc;

      // Callee receives the data channel
      pc.ondatachannel = (e) => {
        setupDataChannel(e.channel);
        dcRef.current = e.channel;
      };

      // Add local tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      return pc;
    },
    []
  );

  const setupDataChannel = (dc) => {
    dc.onopen = () => {
      // Gửi tên của mình cho peer ngay khi kết nối DataChannel thành công
      dc.send(JSON.stringify({ type: 'name', name: displayNameRef.current }));
    };

    dc.onmessage = (e) => {
      let data;
      try {
        data = JSON.parse(e.data);
      } catch {
        data = { type: 'chat', text: e.data };
      }
      if (data.type === 'chat') {
        setMessages((prev) => [...prev, { from: 'remote', text: data.text }]);
      } else if (data.type === 'screen-status') {
        setRemoteSharing(data.sharing);
      } else if (data.type === 'name') {
        setRemoteDisplayName(data.name);
      }
    };
  };

  // ── Socket events ──
  useEffect(() => {
    socket.on('peer-joined', async (peerId) => {
      // I'm the caller – create offer
      const pc = createPeerConnection(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('offer', { to: peerId, offer });
    });

    socket.on('offer', async ({ from, offer }) => {
      // I'm the callee – create answer
      const pc = createPeerConnection(from);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { to: from, answer });
    });

    socket.on('answer', async ({ answer }) => {
      await pcRef.current?.setRemoteDescription(new RTCSessionDescription(answer));
    });

    socket.on('ice-candidate', async ({ candidate }) => {
      try {
        await pcRef.current?.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('ICE error', err);
      }
    });

    socket.on('peer-left', () => {
      // The other peer left — clean up the connection but STAY in the room
      pcRef.current?.close();
      pcRef.current = null;
      dcRef.current = null;
      setPeerConnected(false);
      setRemoteSharing(false);
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      setRemoteDisplayName('');

      // If we were screen-sharing, stop it since there's no peer
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
        setSharing(false);
        // Restore local preview to camera
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      }

      // Reset chat state
      setMessages([]);
      setMsgInput('');

      // NOTE: We do NOT set joined(false) — the user stays in the room
      // waiting for a new peer to join.
    });

    socket.on('room-full', () => {
      // We failed to join — stop any media we started and go back to lobby
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      alert('Room is full (max 2 participants).');
      setJoined(false);
    });

    return () => {
      socket.off('peer-joined');
      socket.off('offer');
      socket.off('answer');
      socket.off('ice-candidate');
      socket.off('peer-left');
      socket.off('room-full');
    };
  }, [createPeerConnection]);

  // ── Join room ──
  const joinRoom = async () => {
    if (!roomId.trim()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      localStreamRef.current = stream;
      // Emit join before setJoined so the peer connection setup happens
      // after React has rendered the conference view
      socket.emit('join-room', roomId.trim());
      setJoined(true);
    } catch (err) {
      console.error('getUserMedia error:', err);
      alert('Cannot access camera/mic: ' + err.message);
    }
  };

  // ── Toggle Mic ──
  const toggleMic = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setMicOn(audioTrack.enabled);
    }
  };

  // ── Toggle Cam ──
  const toggleCam = () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setCamOn(videoTrack.enabled);
    }
  };

  // ── Leave Room (End Call button) ──
  const leaveRoom = () => {
    // 1. Close peer connection
    pcRef.current?.close();
    pcRef.current = null;
    dcRef.current = null;

    // 2. Stop ALL media tracks (camera, microphone, screen share)
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }

    // 3. Clear video element srcObjects
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;

    // 4. Tell the server we are leaving (server will notify the other peer)
    socket.emit('leave-room');

    // 5. Reset all state back to lobby defaults
    setJoined(false);
    setPeerConnected(false);
    setRemoteSharing(false);
    setMicOn(true);
    setCamOn(true);
    setSharing(false);
    setChatOpen(false);
    setMessages([]);
    setMsgInput('');
    setRoomId('');
    setMeetingName('');
    setDisplayName('');
    setRemoteDisplayName('');
  };

  // ── Share Screen ──
  const toggleShareScreen = async () => {
    if (sharing) {
      // Stop sharing – replace screen track with camera track
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = pcRef.current
        ?.getSenders()
        .find((s) => s.track?.kind === 'video');
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack);
      }
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setSharing(false);
      // Notify peer
      sendDataMessage({ type: 'screen-status', sharing: false });
      // Restore local preview to camera
      if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
        });
        screenStreamRef.current = screenStream;
        const screenTrack = screenStream.getVideoTracks()[0];

        const sender = pcRef.current
          ?.getSenders()
          .find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack);
        }
        setSharing(true);
        // Notify peer
        sendDataMessage({ type: 'screen-status', sharing: true });

        // Show screen share in local preview
        if (localVideoRef.current) localVideoRef.current.srcObject = screenStream;

        // When user stops sharing from browser UI
        screenTrack.onended = () => {
          toggleShareScreen();
        };
      } catch (err) {
        console.error('Screen share error:', err);
      }
    }
  };

  // ── Send chat message via DataChannel ──
  const sendDataMessage = (data) => {
    if (dcRef.current?.readyState === 'open') {
      dcRef.current.send(JSON.stringify(data));
    }
  };

  const sendChat = () => {
    if (!msgInput.trim()) return;
    sendDataMessage({ type: 'chat', text: msgInput.trim() });
    setMessages((prev) => [...prev, { from: 'me', text: msgInput.trim() }]);
    setMsgInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
  };

  // ── Determine layout mode ──
  const screenShareActive = sharing || remoteSharing;
  // ── Lobby ──
  if (!joined) {
    return (
      <div className="lobby">
        <div className="lobby-card">
          <h1>Phòng họp trực tuyến</h1>
          <p>Nhập thông tin để tạo hoặc tham gia phòng họp.</p>
          <input
            type="text"
            placeholder="Mã phòng (Room ID)"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && joinRoom()}
          />

          <input
            type="text"
            placeholder="Tên của bạn"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && joinRoom()}
          />
          <button onClick={joinRoom}>Vào phòng họp</button>
        </div>
      </div>
    );
  }

  // ── Conference View ──
  return (
    <div className={`conference ${chatOpen ? 'chat-open' : ''}`}>
      {/* Room Header */}
      <div className="room-header">
        <span className="room-title">{meetingName || 'The Meeting'}</span>
        <span className="room-id">ID: {roomId}</span>
      </div>

      {/* Video Area */}
      <div className={`video-area ${screenShareActive ? 'screen-share-mode' : ''}`}>
        {/* When screen sharing, the sharer's video is main */}
        <div className={`video-card ${screenShareActive && sharing ? 'main-video' : ''} ${screenShareActive && remoteSharing ? 'pip-video' : ''}`}>
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
          />
          <span className="video-label">{displayName || 'You'} {sharing ? '(Screen)' : ''}</span>
        </div>

        <div className={`video-card ${screenShareActive && remoteSharing ? 'main-video' : ''} ${screenShareActive && sharing ? 'pip-video' : ''}`}>
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
          />
          <span className="video-label">
            {peerConnected ? `${remoteDisplayName || 'Peer'} ${remoteSharing ? '(Screen)' : ''}` : 'Waiting for peer...'}
          </span>
        </div>

        {/* Controls bar */}
        <div className="controls">
          <button
            className={`ctrl-btn ${!micOn ? 'off' : ''}`}
            onClick={toggleMic}
            title={micOn ? 'Mute Mic' : 'Unmute Mic'}
          >
            {micOn ? '🎙️' : '🔇'}
            <span>Mic</span>
          </button>
          <button
            className={`ctrl-btn ${!camOn ? 'off' : ''}`}
            onClick={toggleCam}
            title={camOn ? 'Turn Off Cam' : 'Turn On Cam'}
          >
            {camOn ? '📹' : '🚫'}
            <span>Cam</span>
          </button>
          <button
            className={`ctrl-btn ${sharing ? 'active' : ''}`}
            onClick={toggleShareScreen}
            title={sharing ? 'Stop Sharing' : 'Share Screen'}
            disabled={!peerConnected}
          >
            🖥️
            <span>Screen</span>
          </button>
          <button
            className={`ctrl-btn ${chatOpen ? 'active' : ''}`}
            onClick={() => setChatOpen(!chatOpen)}
            title="Toggle Chat"
          >
            💬
            <span>Chat</span>
          </button>
          <button
            className="ctrl-btn end-call-btn"
            onClick={leaveRoom}
            title="Rời phòng"
          >
            📞
            <span>End</span>
          </button>
        </div>
      </div>

      {/* Chat Panel */}
      {chatOpen && (
        <div className="chat-panel">
          <div className="chat-header">
            <span>Chat</span>
            <button className="chat-close" onClick={() => setChatOpen(false)}>✕</button>
          </div>
          <div className="chat-messages">
            {messages.length === 0 && (
              <div className="chat-empty">
                {peerConnected
                  ? 'No messages yet. Say hi!'
                  : 'Chat available when peer connects.'}
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`chat-msg ${msg.from}`}>
                <span className="chat-msg-text">{msg.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <div className="chat-input-area">
            <input
              type="text"
              placeholder={peerConnected ? 'Type a message...' : 'Waiting for peer...'}
              value={msgInput}
              onChange={(e) => setMsgInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={!peerConnected}
            />
            <button onClick={sendChat} disabled={!peerConnected}>
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
