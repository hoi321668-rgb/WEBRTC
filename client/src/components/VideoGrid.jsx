import { useEffect, useRef } from 'react';

/**
 * VideoGrid – renders either a Meet-style split layout when someone is sharing
 * the screen, or a centered gallery grid when nobody is sharing.
 */
export default function VideoGrid({
  localStream,
  localScreenStream,
  displayName,
  isCamOn,
  peers,
}) {
  const peerEntries = Object.entries(peers);
  const localCameraTile = {
    key: 'local-camera',
    stream: localStream,
    displayName: `${displayName} (You)`,
    showVideo: isCamOn,
    muted: true,
    tileClassName: 'local',
    videoClassName: '',
  };

  const peerCameraTiles = [];
  const peerScreenTiles = [];
  const peerAudioTiles = [];

  for (const [peerId, peer] of peerEntries) {
    const { cameraTrack, screenTrack, audioTrack } = getRemotePeerMedia(peer);

    if (audioTrack) {
      peerAudioTiles.push({
        key: `${peerId}-audio`,
        track: audioTrack.track,
      });
    }

    // Always push camera tile, even if track is not yet available (network delay)
    // showVideo will be false until track arrives, displaying placeholder avatar
    peerCameraTiles.push({
      key: `${peerId}-camera`,
      kind: 'video',
      track: cameraTrack ? cameraTrack.track : null,
      displayName: peer.displayName,
      showVideo: !!cameraTrack,
      tileClassName: '',
      videoClassName: '',
    });

    if (screenTrack) {
      peerScreenTiles.push({
        key: `${peerId}-screen`,
        track: screenTrack.track,
        displayName: `${peer.displayName} (Screen)`,
        showVideo: true,
        tileClassName: 'screen-share',
        videoClassName: 'screen-share-video',
      });
    }
  }

  const primaryScreenTile = localScreenStream
    ? {
        key: 'local-screen',
        stream: localScreenStream,
        displayName: `${displayName} (You - Screen)`,
        showVideo: true,
        muted: true,
        tileClassName: 'screen-share',
        videoClassName: 'screen-share-video',
      }
    : peerScreenTiles[0] || null;

  const sidebarTiles = [localCameraTile, ...peerCameraTiles];
  const hasScreenShare = !!primaryScreenTile;

  if (hasScreenShare) {
    return (
      <div className="video-grid meet-layout">
        {peerAudioTiles.map((tile) => (
          <RemoteAudio key={tile.key} track={tile.track} />
        ))}

        <section className="video-stage">
          <VideoTile
            stream={primaryScreenTile.stream}
            track={primaryScreenTile.track}
            displayName={primaryScreenTile.displayName}
            muted={primaryScreenTile.muted}
            showVideo={primaryScreenTile.showVideo}
            isLocal
            tileClassName={primaryScreenTile.tileClassName}
            videoClassName={primaryScreenTile.videoClassName}
          />
        </section>

        <aside className="video-sidebar" aria-label="Camera tiles">
          {sidebarTiles.map((tile) => (
            <VideoTile
              key={tile.key}
              stream={tile.stream}
              track={tile.track}
              displayName={tile.displayName}
              muted={tile.muted || false}
              showVideo={tile.showVideo}
              tileClassName={tile.tileClassName}
              videoClassName={tile.videoClassName}
            />
          ))}
        </aside>
      </div>
    );
  }

  const galleryTiles = [
    localCameraTile,
    ...peerCameraTiles,
  ];

  const totalTiles = galleryTiles.length;
  let gridCols = 1;
  if (totalTiles === 2) gridCols = 2;
  else if (totalTiles <= 4) gridCols = 2;
  else if (totalTiles <= 9) gridCols = 3;
  else gridCols = 4;

  return (
    <div
      className="video-grid gallery-layout"
      style={{ '--grid-cols': gridCols }}
    >
      {peerAudioTiles.map((tile) => (
        <RemoteAudio key={tile.key} track={tile.track} />
      ))}

      {galleryTiles.map((tile) => (
        <VideoTile
          key={tile.key}
          stream={tile.stream}
          track={tile.track}
          displayName={tile.displayName}
          muted={tile.muted}
          showVideo={tile.showVideo}
          isLocal={tile.tileClassName === 'local'}
          tileClassName={tile.tileClassName}
          videoClassName={tile.videoClassName}
        />
      ))}
    </div>
  );
}

/**
 * A single video tile that displays a MediaStream.
 */
function VideoTile({
  stream,
  track,
  displayName,
  muted,
  showVideo,
  isLocal,
  tileClassName = '',
  videoClassName = '',
}) {
  const tileRef = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    if (!videoRef.current) return;

    const mediaStream = stream || (track ? new MediaStream([track]) : null);
    videoRef.current.srcObject = showVideo && mediaStream ? mediaStream : null;

    return () => {
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [stream, track, showVideo]);

  async function handleFullscreen() {
    const container = tileRef.current;
    const videoElement = videoRef.current;
    if (!container && !videoElement) return;

    const target = container || videoElement;

    try {
      if (target.requestFullscreen) {
        await target.requestFullscreen();
        return;
      }

      if (target.webkitRequestFullscreen) {
        target.webkitRequestFullscreen();
        return;
      }

      if (target.mozRequestFullScreen) {
        target.mozRequestFullScreen();
        return;
      }

      if (target.msRequestFullscreen) {
        target.msRequestFullscreen();
        return;
      }

      if (videoElement?.webkitEnterFullscreen) {
        videoElement.webkitEnterFullscreen();
      }
    } catch (error) {
      console.error('[VideoTile] Fullscreen failed:', error);
    }
  }

  const shouldShowPlaceholder = !showVideo || (!stream && !track);

  return (
    <div ref={tileRef} className={`video-tile ${isLocal ? 'local' : ''} ${tileClassName}`.trim()}>
      <button
        type="button"
        className="video-fullscreen-button"
        onClick={handleFullscreen}
        title="Fullscreen"
        aria-label="Fullscreen"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 3H5a2 2 0 0 0-2 2v3" />
          <path d="M16 3h3a2 2 0 0 1 2 2v3" />
          <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
          <path d="M3 16v3a2 2 0 0 0 2 2h3" />
        </svg>
      </button>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`${shouldShowPlaceholder ? 'hidden-video' : ''} ${videoClassName}`.trim()}
      />
      {shouldShowPlaceholder && (
        <div className="video-placeholder">
          <div className="avatar">{displayName?.charAt(0)?.toUpperCase()}</div>
        </div>
      )}
      <div className="video-label">{displayName}</div>
    </div>
  );
}

function RemoteAudio({ track }) {
  const audioRef = useRef(null);

  useEffect(() => {
    if (!audioRef.current) return;

    audioRef.current.srcObject = track ? new MediaStream([track]) : null;

    return () => {
      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay />;
}

/**
 * Extracts remote media tracks from a peer state entry.
 */
function getRemotePeerMedia(peer) {
  const tracks = Object.values(peer.tracks);
  const audioTrack = tracks.find((t) => t.kind === 'audio');
  const cameraTrack = tracks.find((t) => t.kind === 'video' && !t.appData?.share);
  const screenTrack = tracks.find((t) => t.kind === 'video' && t.appData?.share);

  return { audioTrack, cameraTrack, screenTrack };
}
