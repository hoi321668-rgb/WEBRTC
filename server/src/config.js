/**
 * mediasoup & Server Configuration
 *
 * This file centralizes all configuration for the mediasoup SFU
 * and the HTTP/signaling server.
 */
const os = require('os');

/**
 * Detect the first non-internal IPv4 address on this machine.
 * Used as the announcedIp for mediasoup WebRTC transports so that
 * remote clients on the same network can reach the SFU.
 */
function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

module.exports = {
  // ── HTTP Server ──────────────────────────────────────
  port: parseInt(process.env.PORT, 10) || 3000,

  // ── mediasoup Worker ─────────────────────────────────
  worker: {
    rtcMinPort: 40000,
    rtcMaxPort: 49999,
    logLevel: 'warn',
    logTags: ['info', 'ice', 'dtls', 'rtp', 'srtp', 'rtcp'],
  },

  // ── mediasoup Router (media codecs) ──────────────────
  router: {
    mediaCodecs: [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
      {
        kind: 'video',
        mimeType: 'video/VP8',
        clockRate: 90000,
        parameters: {
          'x-google-start-bitrate': 1000,
        },
      },
    ],
  },

  // ── WebRTC Transport ─────────────────────────────────
  webRtcTransport: {
    listenIps: [
      {
        ip: '0.0.0.0',
        announcedIp: process.env.ANNOUNCED_IP || getLocalIp(),
      },
    ],
    enableUdp: true,
    enableTcp: true,
    preferUdp: false, // ⚠️ Prefer TCP fallback when UDP fails (NAT traversal)
    maxIncomingBitrate: 1_500_000,
    initialAvailableOutgoingBitrate: 1_000_000,
    // Enable SCTP for DataChannel (used for in-room chat)
    enableSctp: true,
    numSctpStreams: { OS: 1024, MIS: 1024 },
  },
};
