import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { Device } from 'mediasoup-client';
import VideoGrid from './VideoGrid';
import Controls from './Controls';
import Chat from './Chat';

/**
 * Room component – handles all mediasoup signaling, transport
 * creation, producing/consuming media, and DataChannel chat.
 */
export default function Room({ roomId, displayName, onLeave }) {
  // ── Local media state ──────────────────────────────
  const [localStream, setLocalStream] = useState(null);
  const [localScreenStream, setLocalScreenStream] = useState(null);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCamOn, setIsCamOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  // ── Remote peers state ─────────────────────────────
  // peers: { [peerId]: { displayName, tracks: { [consumerId]: { track, kind, appData } } } }
  const [peers, setPeers] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');

  // ── Refs (mediasoup objects don't trigger re-renders) ─
  const socketRef = useRef(null);
  const deviceRef = useRef(null);
  const sendTransportRef = useRef(null);
  const recvTransportRef = useRef(null);
  const audioProducerRef = useRef(null);
  const videoProducerRef = useRef(null);
  const screenProducerRef = useRef(null);
  const dataProducerRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const pendingProducersRef = useRef([]);

  // ── Socket.IO request/response helper ──────────────
  const socketRequest = useCallback((event, data = {}) => {
    return new Promise((resolve, reject) => {
      socketRef.current.emit(event, data, (response) => {
        if (response && response.error) {
          reject(new Error(response.error));
        } else {
          resolve(response);
        }
      });
    });
  }, []);

  // ── Consume a single producer from a remote peer ───
  const consumeProducer = useCallback(
    async (producerId, peerId, kind, appData) => {
      console.log(`[consumeProducer] Starting for ${producerId} from ${peerId}`);
      if (!recvTransportRef.current || !deviceRef.current) {
        console.warn(`[consumeProducer] recvTransport or device not ready`);
        return;
      }

      try {
        console.log(`[consumeProducer] Sending rtpCapabilities to server:`, deviceRef.current.rtpCapabilities);
        const consumerParams = await socketRequest('consume', {
          producerId,
          rtpCapabilities: deviceRef.current.rtpCapabilities,
        });

        const consumer = await recvTransportRef.current.consume({
          id: consumerParams.id,
          producerId: consumerParams.producerId,
          kind: consumerParams.kind,
          rtpParameters: consumerParams.rtpParameters,
        });

        // Resume the consumer (it was created paused on the server)
        await socketRequest('resumeConsumer', { consumerId: consumer.id });

        // Add this track to the peer's state
        console.log(`[consumeProducer] Adding track ${consumer.id} to peer ${peerId} (${kind})`);
        setPeers((prev) => {
          const peer = prev[peerId] || { displayName: '', tracks: {} };
          return {
            ...prev,
            [peerId]: {
              ...peer,
              tracks: {
                ...peer.tracks,
                [consumer.id]: {
                  track: consumer.track,
                  kind: consumer.kind,
                  appData: appData || {},
                },
              },
            },
          };
        });

        // Clean up when consumer closes
        consumer.on('trackended', () => {
          setPeers((prev) => {
            const peer = prev[peerId];
            if (!peer) return prev;
            const { [consumer.id]: _, ...rest } = peer.tracks;
            return { ...prev, [peerId]: { ...peer, tracks: rest } };
          });
        });
      } catch (err) {
        console.error(`[consumeProducer] Failed for ${producerId}:`, err);
      }
    },
    [socketRequest]
  );

  // ── Consume a DataProducer (chat channel) ──────────
  const consumeDataProducer = useCallback(
    async (dataProducerId, peerId) => {
      if (!recvTransportRef.current) return;

      try {
        const params = await socketRequest('consumeData', { dataProducerId });

        const dataConsumer = await recvTransportRef.current.consumeData({
          id: params.id,
          dataProducerId: params.dataProducerId,
          sctpStreamParameters: params.sctpStreamParameters,
          label: params.label,
          protocol: params.protocol,
        });

        // Receive chat messages via RTCDataChannel (SCTP through SFU)
        dataConsumer.on('message', (data) => {
          try {
            const msg = JSON.parse(data);
            setChatMessages((prev) => [...prev, msg]);
          } catch {
            // Ignore non-JSON messages
          }
        });
      } catch (err) {
        console.error(`[consumeDataProducer] Failed for ${dataProducerId}:`, err);
      }
    },
    [socketRequest]
  );

  // ── Main initialization effect ─────────────────────
  useEffect(() => {
    let isMounted = true;

    // Alert to confirm useEffect is running
    window.alert(`[Room] useEffect started! roomId=${roomId}, displayName=${displayName}`);

    async function init() {
      // 1. Connect to signaling server
      // Use window.location.origin to ensure correct URL (works with localhost AND Ngrok)
      const serverUrl = window.location.origin;
      console.log('[Room] Connecting to server:', serverUrl);
      window.alert(`[Room] Connecting to ${serverUrl}`);
      
      const socket = io(serverUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: 5,
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('[Room] Socket connected!');
        window.alert('[Room] Socket connected!');
        if (isMounted) setConnectionStatus('Connected. Joining room...');
      });

      socket.on('disconnect', () => {
        console.log('[Room] Socket disconnected');
        if (isMounted) setConnectionStatus('Disconnected. Reconnecting...');
      });

      socket.on('connect_error', (err) => {
        console.error('[Room] Socket connection error:', err);
        if (isMounted) setConnectionStatus(`Connection error: ${err.message}`);
      });

      socket.on('error', (err) => {
        console.error('[Room] Socket error:', err);
        if (isMounted) setConnectionStatus(`Socket error: ${err}`);
      });

      // Register newProducer & newDataProducer listeners EARLY to catch incoming streams
      // These may arrive before recvTransport is ready, so we buffer them
      socket.on('newProducer', ({ peerId, producerId, kind, appData }) => {
        console.log(`[Room] newProducer event: peerId=${peerId}, producerId=${producerId}, kind=${kind}, ready=${!!recvTransportRef.current}`);
        if (recvTransportRef.current && deviceRef.current) {
          console.log(`[Room] Consuming immediately (recvTransport ready)`);
          consumeProducer(producerId, peerId, kind, appData);
        } else {
          // Buffer this producer until recvTransport is ready
          console.log(`[Room] Buffering producer (recvTransport not ready)`);
          pendingProducersRef.current.push({ type: 'producer', producerId, peerId, kind, appData });
        }
      });

      socket.on('newDataProducer', ({ peerId, dataProducerId }) => {
        console.log(`[Room] newDataProducer event: peerId=${peerId}, dataProducerId=${dataProducerId}, ready=${!!recvTransportRef.current}`);
        if (recvTransportRef.current) {
          console.log(`[Room] Consuming data immediately (recvTransport ready)`);
          consumeDataProducer(dataProducerId, peerId);
        } else {
          // Buffer this data producer until recvTransport is ready
          console.log(`[Room] Buffering data producer (recvTransport not ready)`);
          pendingProducersRef.current.push({ type: 'dataProducer', dataProducerId, peerId });
        }
      });

      // Wait for socket connection
      await new Promise((resolve) => {
        if (socket.connected) return resolve();
        socket.on('connect', resolve);
      });

      // 2. Join the room and get router capabilities + existing peers
      const { routerRtpCapabilities, existingPeers } = await socketRequest(
        'joinRoom',
        { roomId, displayName }
      );
      if (!isMounted) return;
      
      // Validate routerRtpCapabilities
      if (!routerRtpCapabilities || !routerRtpCapabilities.codecs || routerRtpCapabilities.codecs.length === 0) {
        console.error('[Room] Invalid routerRtpCapabilities received:', routerRtpCapabilities);
        throw new Error('Server did not provide valid RTP capabilities');
      }
      
      setConnectionStatus('In room');

      // Initialize existing peer entries
      const initialPeers = {};
      for (const ep of existingPeers) {
        initialPeers[ep.socketId] = {
          displayName: ep.displayName,
          tracks: {},
        };
      }
      console.log('[Room] Initial peers:', existingPeers);
      setPeers(initialPeers);

      // 3. Load mediasoup Device with router's RTP capabilities
      const device = new Device();
      console.log('[Room] Server routerRtpCapabilities:', routerRtpCapabilities);
      
      // Ensure client supports all potential header extensions
      // This prevents "incompatible RTP capabilities" when consuming from peers with different extensions
      const enhancedRtpCapabilities = {
        ...routerRtpCapabilities,
        headerExtensions: [
          ...(routerRtpCapabilities.headerExtensions || []),
          // Add missing video extensions that producers might use
          {
            kind: 'video',
            uri: 'urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id',
            preferredId: 10,
            preferredEncrypt: false,
            direction: 'sendrecv',
          },
          {
            kind: 'video',
            uri: 'urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id',
            preferredId: 11,
            preferredEncrypt: false,
            direction: 'sendrecv',
          },
          {
            kind: 'video',
            uri: 'http://www.webrtc.org/experiments/rtp-hdrext/abs-capture-time',
            preferredId: 9,
            preferredEncrypt: false,
            direction: 'sendrecv',
          },
          // Add missing audio extensions that producers might use
          {
            kind: 'audio',
            uri: 'http://www.webrtc.org/experiments/rtp-hdrext/abs-capture-time',
            preferredId: 5,
            preferredEncrypt: false,
            direction: 'sendrecv',
          },
          {
            kind: 'audio',
            uri: 'urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id',
            preferredId: 10,
            preferredEncrypt: false,
            direction: 'sendrecv',
          },
          {
            kind: 'audio',
            uri: 'urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id',
            preferredId: 11,
            preferredEncrypt: false,
            direction: 'sendrecv',
          },
        ].reduce((acc, ext) => {
          // Deduplicate by uri
          if (!acc.find(e => e.uri === ext.uri)) {
            acc.push(ext);
          }
          return acc;
        }, []),
      };
      
      console.log('[Room] Enhanced rtpCapabilities with all extensions:', enhancedRtpCapabilities);
      
      try {
        await device.load({ routerRtpCapabilities: enhancedRtpCapabilities });
        console.log('[Room] Device loaded successfully');
        console.log('[Room] Device rtpCapabilities:', device.rtpCapabilities);
      } catch (err) {
        console.error('[Room] Device.load() failed:', err);
        throw err;
      }
      deviceRef.current = device;

      // iceServers config: Google STUN + Metered TURN (free tier)
      const iceServers = [
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
        {
          urls: ['turn:openrelay.metered.ca:80'],
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: ['turn:openrelay.metered.ca:443'],
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: ['turn:openrelay.metered.ca:80?transport=tcp'],
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: ['turn:openrelay.metered.ca:443?transport=tcp'],
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
      ];

      // 4. Create Send Transport (for producing our audio/video/screen/data)
      const sendParams = await socketRequest('createTransport', {
        direction: 'send',
      });
      const sendTransport = device.createSendTransport(sendParams, undefined, {
        iceServers,
      });
      sendTransportRef.current = sendTransport;

      // Handle the 'connect' event: forward DTLS params to server
      sendTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
        try {
          await socketRequest('connectTransport', {
            transportId: sendTransport.id,
            dtlsParameters,
          });
          callback();
        } catch (err) {
          errback(err);
        }
      });

      // Handle the 'produce' event: tell server to create a Producer
      sendTransport.on('produce', async ({ kind, rtpParameters, appData }, callback, errback) => {
        try {
          const { producerId } = await socketRequest('produce', {
            transportId: sendTransport.id,
            kind,
            rtpParameters,
            appData,
          });
          callback({ id: producerId });
        } catch (err) {
          errback(err);
        }
      });

      // Handle the 'producedata' event: tell server to create a DataProducer
      sendTransport.on('producedata', async ({ sctpStreamParameters, label, protocol, appData }, callback, errback) => {
        try {
          const { dataProducerId } = await socketRequest('produceData', {
            transportId: sendTransport.id,
            sctpStreamParameters,
            label,
            protocol,
            appData,
          });
          callback({ id: dataProducerId });
        } catch (err) {
          errback(err);
        }
      });

      // 5. Create Receive Transport (for consuming others' streams)
      const recvParams = await socketRequest('createTransport', {
        direction: 'recv',
      });
      const recvTransport = device.createRecvTransport(recvParams, undefined, {
        iceServers,
      });
      recvTransportRef.current = recvTransport;

      // Create a Promise that resolves when recvTransport connects (DTLS handshake complete)
      const recvTransportConnected = new Promise((resolve, reject) => {
        recvTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
          try {
            console.log('[Room] recvTransport connecting...');
            await socketRequest('connectTransport', {
              transportId: recvTransport.id,
              dtlsParameters,
            });
            callback();
            console.log('[Room] recvTransport connected!');
            resolve();
          } catch (err) {
            errback(err);
            reject(err);
          }
        });
      });

      // Process any producers that arrived before recvTransport was ready
      console.log(`[Room] Waiting for recvTransport to connect...`);
      await recvTransportConnected;
      console.log(`[Room] recvTransport connected, now processing ${pendingProducersRef.current.length} pending producers`);
      for (const pending of pendingProducersRef.current) {
        if (pending.type === 'producer') {
          console.log(`[Room] Processing pending producer: ${pending.producerId}`);
          await consumeProducer(pending.producerId, pending.peerId, pending.kind, pending.appData);
        } else if (pending.type === 'dataProducer') {
          console.log(`[Room] Processing pending data producer: ${pending.dataProducerId}`);
          await consumeDataProducer(pending.dataProducerId, pending.peerId);
        }
      }
      pendingProducersRef.current = [];

      // 6. Get local media and produce audio & video
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
        });
        localStreamRef.current = stream;
        if (isMounted) setLocalStream(stream);

        // Produce audio
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          audioProducerRef.current = await sendTransport.produce({
            track: audioTrack,
          });
        }

        // Produce video
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoProducerRef.current = await sendTransport.produce({
            track: videoTrack,
            appData: { share: false },
          });
        }
      } catch (err) {
        console.warn('[getUserMedia] Could not access camera/mic:', err.message);
        if (isMounted) {
          setIsMicOn(false);
          setIsCamOn(false);
        }
      }

      // 7. Create a DataProducer for chat (RTCDataChannel via SCTP)
      try {
        dataProducerRef.current = await sendTransport.produceData({
          label: 'chat',
          protocol: 'json',
          ordered: true,
        });
      } catch (err) {
        console.warn('[DataProducer] Could not create chat channel:', err.message);
      }

      // 8. Wait for recvTransport to be connected (DTLS handshake complete)
      console.log(`[Room] Waiting for recvTransport to connect...`);
      await recvTransportConnected;
      console.log(`[Room] recvTransport connected!`);

      // 9. Consume all existing producers and data producers
      console.log('[Room] Consuming existing producers from:', existingPeers);
      for (const ep of existingPeers) {
        for (const p of ep.producers) {
          console.log(`[Room] Consuming producer ${p.producerId} from peer ${ep.socketId}`);
          await consumeProducer(p.producerId, ep.socketId, p.kind, p.appData);
        }
        for (const dp of ep.dataProducers) {
          console.log(`[Room] Consuming data producer ${dp.dataProducerId} from peer ${ep.socketId}`);
          await consumeDataProducer(dp.dataProducerId, ep.socketId);
        }
      }

      // 10. Listen for other socket events (newProducer/newDataProducer already registered above)
      socket.on('newPeer', ({ peerId, displayName: name }) => {
        console.log(`[Room] newPeer event: peerId=${peerId}, displayName=${name}`);
        setPeers((prev) => ({
          ...prev,
          [peerId]: { displayName: name, tracks: {} },
        }));
      });

      socket.on('producerClosed', ({ peerId, producerId }) => {
        setPeers((prev) => {
          const peer = prev[peerId];
          if (!peer) return prev;
          // Remove any consumer whose source is this producer
          const newTracks = {};
          for (const [cid, t] of Object.entries(peer.tracks)) {
            newTracks[cid] = t; // We don't have producerId in track, so keep all
          }
          return prev;
        });
      });

      socket.on('peerClosed', ({ peerId }) => {
        setPeers((prev) => {
          const { [peerId]: _, ...rest } = prev;
          return rest;
        });
      });
    }

    init().catch((err) => {
      console.error('[Room init]', err);
      window.alert(`[Room init ERROR] ${err.message}\n${err.stack}`);
      setConnectionStatus(`Error: ${err.message}`);
    });

    // Cleanup on unmount
    return () => {
      isMounted = false;

      // Stop local media tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      // Close transports (this also closes all producers/consumers)
      if (sendTransportRef.current) sendTransportRef.current.close();
      if (recvTransportRef.current) recvTransportRef.current.close();

      // Disconnect socket
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [roomId, displayName, socketRequest, consumeProducer, consumeDataProducer]);

  // ── Media Controls ─────────────────────────────────

  function toggleMic() {
    const producer = audioProducerRef.current;
    if (!producer) return;

    if (isMicOn) {
      producer.pause();
    } else {
      producer.resume();
    }
    setIsMicOn(!isMicOn);
  }

  function toggleCamera() {
    const producer = videoProducerRef.current;
    if (!producer) return;

    if (isCamOn) {
      producer.pause();
    } else {
      producer.resume();
    }
    setIsCamOn(!isCamOn);
  }

  async function toggleScreenShare() {
    if (isScreenSharing) {
      // Stop screen sharing
      if (screenProducerRef.current) {
        await socketRequest('closeProducer', {
          producerId: screenProducerRef.current.id,
        }).catch(() => {});
        screenProducerRef.current.close();
        screenProducerRef.current = null;
      }
      if (screenStreamRef.current) {
        const [screenTrack] = screenStreamRef.current.getVideoTracks();
        if (screenTrack) {
          screenTrack.onended = null;
        }
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setLocalScreenStream(null);
      setIsScreenSharing(false);
    } else {
      // Start screen sharing via getDisplayMedia
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always' },
          audio: false,
        });
        screenStreamRef.current = screenStream;
        setLocalScreenStream(screenStream);

        const screenTrack = screenStream.getVideoTracks()[0];

        // Produce the screen share track through the SFU
        screenProducerRef.current = await sendTransportRef.current.produce({
          track: screenTrack,
          appData: { share: true }, // Mark as screen share
        });

        // Handle the user clicking the browser's "Stop Sharing" button
        screenTrack.onended = () => {
          toggleScreenShare(); // Recursively stop
        };

        setIsScreenSharing(true);
      } catch (err) {
        console.warn('[Screen Share]', err.message);
        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach((t) => t.stop());
          screenStreamRef.current = null;
        }
        setLocalScreenStream(null);
        setIsScreenSharing(false);
      }
    }
  }

  // ── Chat via RTCDataChannel ────────────────────────

  function sendChatMessage(text) {
    if (!dataProducerRef.current || !text.trim()) return;

    const msg = {
      sender: displayName,
      message: text.trim(),
      timestamp: Date.now(),
    };

    // Send through DataChannel (SCTP via SFU)
    dataProducerRef.current.send(JSON.stringify(msg));

    // Add to our own chat history
    setChatMessages((prev) => [...prev, { ...msg, self: true }]);
  }

  function handleLeave() {
    // Stop all media
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
    }
    if (sendTransportRef.current) sendTransportRef.current.close();
    if (recvTransportRef.current) recvTransportRef.current.close();
    if (socketRef.current) socketRef.current.disconnect();
    onLeave();
  }

  return (
    <div className={`room ${isChatOpen ? 'chat-open' : ''}`}>
      {/* Header */}
      <header className="room-header">
        <div className="room-info">
          <span className="room-id-badge">Room: {roomId}</span>
          <span className="connection-status">{connectionStatus}</span>
        </div>
        <div className="room-actions">
          <button
            className="btn btn-icon"
            onClick={() => setIsChatOpen(!isChatOpen)}
            title="Toggle chat"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            {chatMessages.length > 0 && (
              <span className="badge">{chatMessages.length}</span>
            )}
          </button>
        </div>
      </header>

      {/* Video Grid */}
      <main className="room-main">
        <VideoGrid
          localStream={localStream}
          localScreenStream={localScreenStream}
          displayName={displayName}
          isCamOn={isCamOn}
          peers={peers}
        />
      </main>

      {/* Chat Panel */}
      {isChatOpen && (
        <Chat messages={chatMessages} onSend={sendChatMessage} onClose={() => setIsChatOpen(false)} />
      )}

      {/* Bottom Controls */}
      <Controls
        isMicOn={isMicOn}
        isCamOn={isCamOn}
        isScreenSharing={isScreenSharing}
        onToggleMic={toggleMic}
        onToggleCamera={toggleCamera}
        onToggleScreenShare={toggleScreenShare}
        onLeave={handleLeave}
      />
    </div>
  );
}
