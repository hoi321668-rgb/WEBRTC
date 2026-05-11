/**
 * Room & Peer Management
 *
 * Each Room wraps a mediasoup Router and manages all connected peers,
 * their transports, producers, consumers, and data channels.
 */
const config = require('./config');

// ────────────────────────────────────────────────────────
// Peer – represents a single participant inside a Room
// ────────────────────────────────────────────────────────
class Peer {
  constructor(socketId, displayName) {
    this.socketId = socketId;
    this.displayName = displayName;

    /** @type {import('mediasoup').types.WebRtcTransport | null} */
    this.sendTransport = null;
    /** @type {import('mediasoup').types.WebRtcTransport | null} */
    this.recvTransport = null;

    /** @type {Map<string, import('mediasoup').types.Producer>} */
    this.producers = new Map();
    /** @type {Map<string, import('mediasoup').types.Consumer>} */
    this.consumers = new Map();
    /** @type {Map<string, import('mediasoup').types.DataProducer>} */
    this.dataProducers = new Map();
    /** @type {Map<string, import('mediasoup').types.DataConsumer>} */
    this.dataConsumers = new Map();
  }

  /** Release all mediasoup resources owned by this peer. */
  close() {
    this.consumers.forEach((c) => c.close());
    this.producers.forEach((p) => p.close());
    this.dataConsumers.forEach((dc) => dc.close());
    this.dataProducers.forEach((dp) => dp.close());
    if (this.recvTransport) this.recvTransport.close();
    if (this.sendTransport) this.sendTransport.close();
  }
}

// ────────────────────────────────────────────────────────
// Room – a conference room backed by a mediasoup Router
// ────────────────────────────────────────────────────────
class Room {
  /**
   * @param {string} roomId
   * @param {import('mediasoup').types.Router} router
   */
  constructor(roomId, router) {
    this.roomId = roomId;
    this.router = router;
    /** @type {Map<string, Peer>} socketId -> Peer */
    this.peers = new Map();
  }

  // ── Peer lifecycle ───────────────────────────────────

  addPeer(socketId, displayName) {
    const peer = new Peer(socketId, displayName);
    this.peers.set(socketId, peer);
    return peer;
  }

  getPeer(socketId) {
    return this.peers.get(socketId);
  }

  /**
   * Remove a peer, close all its resources, and return info about
   * the producers that were destroyed (so we can notify others).
   */
  removePeer(socketId) {
    const peer = this.peers.get(socketId);
    if (!peer) return null;

    const closedProducerIds = [...peer.producers.keys()];
    const closedDataProducerIds = [...peer.dataProducers.keys()];

    peer.close();
    this.peers.delete(socketId);

    return { peer, closedProducerIds, closedDataProducerIds };
  }

  get isEmpty() {
    return this.peers.size === 0;
  }

  getRouterRtpCapabilities() {
    return this.router.rtpCapabilities;
  }

  /**
   * Return a snapshot of existing peers and their producers
   * so a newly-joined client can consume them.
   */
  getExistingPeers(excludeSocketId) {
    const result = [];
    for (const [sid, peer] of this.peers) {
      if (sid === excludeSocketId) continue;
      const producers = [];
      for (const [pid, producer] of peer.producers) {
        producers.push({
          producerId: pid,
          kind: producer.kind,
          appData: producer.appData,
        });
      }
      const dataProducers = [];
      for (const [dpid] of peer.dataProducers) {
        dataProducers.push({ dataProducerId: dpid });
      }
      result.push({
        socketId: sid,
        displayName: peer.displayName,
        producers,
        dataProducers,
      });
    }
    return result;
  }

  // ── Transport ────────────────────────────────────────

  /**
   * Create a WebRTC transport for a peer.
   * @param {'send'|'recv'} direction
   */
  async createTransport(socketId, direction) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');

    const transport = await this.router.createWebRtcTransport(
      config.webRtcTransport
    );

    // Store transport on the peer
    if (direction === 'send') {
      peer.sendTransport = transport;
    } else {
      peer.recvTransport = transport;
    }

    // Auto-close on DTLS failure
    transport.on('dtlsstatechange', (state) => {
      if (state === 'failed' || state === 'closed') {
        console.warn(
          `[Room ${this.roomId}] Transport ${transport.id} dtls ${state}`
        );
        transport.close();
      }
    });

    return {
      id: transport.id,
      iceParameters: transport.iceParameters,
      iceCandidates: transport.iceCandidates,
      dtlsParameters: transport.dtlsParameters,
      sctpParameters: transport.sctpParameters,
    };
  }

  async connectTransport(socketId, transportId, dtlsParameters) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');

    const transport = this._findTransport(peer, transportId);
    await transport.connect({ dtlsParameters });
  }

  // ── Produce / Consume (audio & video) ────────────────

  async produce(socketId, transportId, kind, rtpParameters, appData = {}) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');

    const transport = this._findTransport(peer, transportId);
    const producer = await transport.produce({ kind, rtpParameters, appData });

    peer.producers.set(producer.id, producer);

    // Clean up when the transport closes
    producer.on('transportclose', () => {
      peer.producers.delete(producer.id);
    });

    return producer;
  }

  async consume(socketId, producerId, rtpCapabilities) {
    // Verify the router can deliver this producer to the consumer
    console.log(`[consume] producerId=${producerId}, consumer rtpCapabilities:`, JSON.stringify(rtpCapabilities, null, 2));
    
    const producer = Array.from(this.peers.values())
      .flatMap(p => Array.from(p.producers.values()))
      .find(p => p.id === producerId);
    
    if (producer) {
      console.log(`[consume] producer codec info:`, {
        kind: producer.kind,
        rtpParameters: JSON.stringify(producer.rtpParameters, null, 2),
      });
    }
    
    if (!this.router.canConsume({ producerId, rtpCapabilities })) {
      console.error(`[consume] canConsume returned false for producerId=${producerId}`);
      throw new Error('Cannot consume – incompatible RTP capabilities');
    }

    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');
    if (!peer.recvTransport) throw new Error('Recv transport not created yet');

    const consumer = await peer.recvTransport.consume({
      producerId,
      rtpCapabilities,
      paused: true, // Start paused; client resumes after setup
    });

    peer.consumers.set(consumer.id, consumer);

    consumer.on('transportclose', () => {
      peer.consumers.delete(consumer.id);
    });
    consumer.on('producerclose', () => {
      peer.consumers.delete(consumer.id);
    });

    return {
      id: consumer.id,
      producerId: consumer.producerId,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters,
      appData: consumer.appData,
    };
  }

  async resumeConsumer(socketId, consumerId) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');

    const consumer = peer.consumers.get(consumerId);
    if (!consumer) throw new Error('Consumer not found');

    await consumer.resume();
  }

  closeProducer(socketId, producerId) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');

    const producer = peer.producers.get(producerId);
    if (!producer) throw new Error('Producer not found');

    producer.close();
    peer.producers.delete(producerId);
  }

  // ── DataChannel (SCTP) – used for chat ───────────────

  async produceData(socketId, transportId, sctpStreamParameters, label, protocol, appData = {}) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');

    const transport = this._findTransport(peer, transportId);
    const dataProducer = await transport.produceData({
      sctpStreamParameters,
      label,
      protocol,
      appData,
    });

    peer.dataProducers.set(dataProducer.id, dataProducer);

    dataProducer.on('transportclose', () => {
      peer.dataProducers.delete(dataProducer.id);
    });

    return dataProducer;
  }

  async consumeData(socketId, dataProducerId) {
    const peer = this.peers.get(socketId);
    if (!peer) throw new Error('Peer not found');
    if (!peer.recvTransport) throw new Error('Recv transport not created yet');

    const dataConsumer = await peer.recvTransport.consumeData({
      dataProducerId,
    });

    peer.dataConsumers.set(dataConsumer.id, dataConsumer);

    dataConsumer.on('transportclose', () => {
      peer.dataConsumers.delete(dataConsumer.id);
    });

    return {
      id: dataConsumer.id,
      dataProducerId: dataConsumer.dataProducerId,
      sctpStreamParameters: dataConsumer.sctpStreamParameters,
      label: dataConsumer.label,
      protocol: dataConsumer.protocol,
    };
  }

  // ── Helpers ──────────────────────────────────────────

  _findTransport(peer, transportId) {
    if (peer.sendTransport && peer.sendTransport.id === transportId) {
      return peer.sendTransport;
    }
    if (peer.recvTransport && peer.recvTransport.id === transportId) {
      return peer.recvTransport;
    }
    throw new Error(`Transport ${transportId} not found for peer ${peer.socketId}`);
  }

  close() {
    this.peers.forEach((peer) => peer.close());
    this.peers.clear();
    this.router.close();
  }
}

module.exports = Room;
