import { useEffect, useRef, useState } from 'react';
import { CALL_SIGNAL_CHANNEL } from '../context/AppContext';
import { CallSession } from '../types';
import { apiUrl, wsUrl } from '../utils/apiClient';
import { createAudioLevelMonitor } from '../utils/callAudio';

const RELAY_FRAME_VIDEO = 0x01;
const RELAY_FRAME_AUDIO = 0x02;

interface UseCallMediaOptions {
  activeCall: CallSession | null;
  currentUserId: string;
  onNotice?: (msg: string) => void;
}

export function useCallMedia({ activeCall, currentUserId, onNotice }: UseCallMediaOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [remoteCamOff, setRemoteCamOff] = useState(false);
  const [peerConnectionState, setPeerConnectionState] = useState<RTCPeerConnectionState>('new');
  const [relayActive, setRelayActive] = useState(false);
  const [hasRelayVideo, setHasRelayVideo] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState('');
  const [selectedVideoId, setSelectedVideoId] = useState('');

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const relayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasRelayVideoRef = useRef(hasRelayVideo);
  hasRelayVideoRef.current = hasRelayVideo;
  const monitorStopRef = useRef<(() => void) | null>(null);
  const syncLocalTracksRef = useRef<((stream: MediaStream | null, shouldNegotiate?: boolean) => Promise<void>) | null>(null);
  const negotiateRef = useRef<(() => Promise<void>) | null>(null);
  const emitMediaStateRef = useRef<((override?: { camOff?: boolean; micMuted?: boolean }) => void) | null>(null);
  const prevModeRef = useRef(activeCall?.mode);
  const camOffRef = useRef(camOff);
  const micMutedRef = useRef(micMuted);
  const speakerMutedRef = useRef(speakerMuted);
  camOffRef.current = camOff;
  micMutedRef.current = micMuted;
  speakerMutedRef.current = speakerMuted;

  const stopTracks = (stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore
      }
    });
  };

  const refreshDevices = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      const audios = list.filter((d) => d.kind === 'audioinput');
      const videos = list.filter((d) => d.kind === 'videoinput');
      setAudioDevices(audios);
      setVideoDevices(videos);
      if (audios[0] && !selectedAudioId) setSelectedAudioId(audios[0].deviceId);
      if (videos[0] && !selectedVideoId) setSelectedVideoId(videos[0].deviceId);
    } catch {
      // Ignore enumerate failures
    }
  };

  // Acquire local audio/video when call starts or is answered
  useEffect(() => {
    const callId = activeCall?.id;
    const status = activeCall?.status;
    const mode = activeCall?.mode;

    if (!callId || !status || status === 'ringing_in') {
      return;
    }

    let cancelled = false;
    prevModeRef.current = mode;
    setCamOff(mode !== 'video');
    setMicMuted(false);
    setSpeakerMuted(false);
    setRemoteCamOff(false);
    setMediaNotice(null);

    const initMedia = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamOff(true);
        setMediaNotice('Trình duyệt không hỗ trợ truy cập Micro/Camera.');
        return;
      }

      let stream: MediaStream | null = null;
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      const videoConstraints: MediaTrackConstraints | boolean =
        mode === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: videoConstraints,
        });
      } catch {
        if (mode === 'video') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
            if (!cancelled) {
              setCamOff(true);
              setMediaNotice('Không tìm thấy Camera trên thiết bị — chỉ dùng Micro (vẫn nhận Video từ đối phương).');
            }
          } catch {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints || true });
              if (!cancelled) {
                setMicMuted(true);
                setMediaNotice('Không tìm thấy Micro — chỉ truyền Camera (vẫn nghe được đối phương).');
              }
            } catch {
              if (!cancelled) {
                setCamOff(true);
                setMediaNotice('Không tìm thấy Micro/Camera hoặc chưa cấp quyền truy cập thiết bị.');
              }
            }
          }
        } else if (!cancelled) {
          setCamOff(true);
          setMediaNotice('Không tìm thấy Micro hoặc chưa cấp quyền truy cập thiết bị âm thanh.');
        }
      }

      if (cancelled) {
        stopTracks(stream);
        return;
      }

      if (stream) {
        const hasVideo = stream.getVideoTracks().length > 0;
        const hasAudio = stream.getAudioTracks().length > 0;
        setCamOff(!hasVideo || mode !== 'video');
        if (hasVideo && mode !== 'video') {
          stream.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        localStreamRef.current = stream;
        setLocalStream(stream);
        monitorStopRef.current?.();
        if (hasAudio) {
          monitorStopRef.current = createAudioLevelMonitor(stream, setMicLevel);
        }
        await syncLocalTracksRef.current?.(stream, true);
        emitMediaStateRef.current?.({ camOff: !hasVideo || mode !== 'video' });
      }
      refreshDevices();
    };

    initMedia();

    return () => {
      cancelled = true;
      monitorStopRef.current?.();
      monitorStopRef.current = null;
      stopTracks(localStreamRef.current);
      localStreamRef.current = null;
      setLocalStream(null);
      stopTracks(screenStreamRef.current);
      screenStreamRef.current = null;
      setScreenStream(null);
      setMicLevel(0);
    };
  }, [activeCall?.id, activeCall?.status === 'ringing_in']);

  // Acquire camera only when user upgrades Audio -> Video mid-call (without simulated camera)
  useEffect(() => {
    const prevMode = prevModeRef.current;
    prevModeRef.current = activeCall?.mode;
    if (!activeCall || activeCall.status === 'ringing_in') return;
    if (prevMode !== 'audio' || activeCall.mode !== 'video') return;

    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (videoTracks.length > 0) {
      videoTracks.forEach((t) => {
        t.enabled = true;
      });
      setCamOff(false);
      emitMediaStateRef.current?.({ camOff: false });
      return;
    }

    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true })
        .then(async (camStream) => {
          const camTrack = camStream.getVideoTracks()[0];
          if (!camTrack) return;
          if (localStreamRef.current) {
            localStreamRef.current.addTrack(camTrack);
            const updated = new MediaStream(localStreamRef.current.getTracks());
            setLocalStream(updated);
            await syncLocalTracksRef.current?.(updated, true);
          } else {
            localStreamRef.current = camStream;
            setLocalStream(camStream);
            await syncLocalTracksRef.current?.(camStream, true);
          }
          setCamOff(false);
          emitMediaStateRef.current?.({ camOff: false });
        })
        .catch(() => {
          setCamOff(true);
          setMediaNotice('Không tìm thấy Camera trên thiết bị — chỉ dùng Micro (vẫn nhận Video từ đối phương).');
        });
    }
  }, [activeCall?.mode]);

  // Cross-tab & SSE WebRTC PeerConnection when connected (isRealPeer)
  useEffect(() => {
    if (!activeCall || !activeCall.isRealPeer || activeCall.status !== 'connected') {
      return;
    }
    if (typeof RTCPeerConnection === 'undefined') {
      return;
    }

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ],
      iceCandidatePoolSize: 4,
    });
    pcRef.current = pc;
    setPeerConnectionState(pc.connectionState);
    let iceRestartAttempted = false;
    let relayGraceTimer: number | null = null;
    const activateRelay = () => {
      setRelayActive(true);
    };

    pc.onconnectionstatechange = () => {
      setPeerConnectionState(pc.connectionState);
      if (
        pc.connectionState === 'connected' &&
        (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed')
      ) {
        if (relayGraceTimer !== null) {
          window.clearTimeout(relayGraceTimer);
          relayGraceTimer = null;
        }
        setRelayActive(false);
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        if (pc.connectionState === 'failed' && !iceRestartAttempted && typeof pc.restartIce === 'function') {
          iceRestartAttempted = true;
          try {
            pc.restartIce();
          } catch {
            // Ignore ICE restart error
          }
        }
        activateRelay();
        emitSignal({ type: 'webrtc-relay-request' });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        if (!iceRestartAttempted && typeof pc.restartIce === 'function') {
          iceRestartAttempted = true;
          try {
            pc.restartIce();
          } catch {
            // Ignore
          }
        }
        activateRelay();
        emitSignal({ type: 'webrtc-relay-request' });
      }
    };

    // Start low-latency WebSocket Relay if P2P cannot traverse NAT/4G within 2s (yields if P2P finishes)
    relayGraceTimer = window.setTimeout(() => {
      if (pc.signalingState !== 'closed' && pc.connectionState !== 'connected') {
        activateRelay();
        emitSignal({ type: 'webrtc-relay-request' });
      }
    }, 2000);

    const inbound = new MediaStream();
    const publishRemoteStream = () => {
      const liveTracks = inbound.getTracks().filter((t) => t.readyState !== 'ended');
      setRemoteStream(liveTracks.length > 0 ? new MediaStream(liveTracks) : null);
    };

    pc.ontrack = (evt) => {
      const tracks = evt.streams[0] ? evt.streams[0].getTracks() : evt.track ? [evt.track] : [];
      tracks.forEach((tr) => {
        if (!inbound.getTracks().some((existing) => existing.id === tr.id)) {
          inbound.addTrack(tr);
        }
        tr.onunmute = () => publishRemoteStream();
        tr.onmute = () => publishRemoteStream();
        tr.onended = () => publishRemoteStream();
      });
      publishRemoteStream();
    };

    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CALL_SIGNAL_CHANNEL) : null;
    const callId = activeCall.id;
    const isCaller = activeCall.callerId === currentUserId;
    const polite = !isCaller;
    const targetIds = activeCall.participantIds.filter((id) => id !== currentUserId);
    let signalSeq = 0;
    const seenSigIds = new Set<string>();
    const pendingCandidates: RTCIceCandidateInit[] = [];
    let makingOffer = false;
    let ignoreOffer = false;
    let isSettingRemoteAnswerPending = false;

    const emitSignal = (payload: Record<string, unknown>) => {
      const sigId = `${currentUserId}-${Date.now()}-${++signalSeq}`;
      const msg = { ...payload, sigId, callId, from: currentUserId, targetUserIds: targetIds };
      try {
        bc?.postMessage(msg);
      } catch {
        // Ignore BroadcastChannel errors
      }
      fetch(apiUrl('/api/calls/signal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg),
      }).catch(() => {});
    };

    const emitMediaState = (override?: { camOff?: boolean; micMuted?: boolean }) => {
      emitSignal({
        type: 'webrtc-media-state',
        camOff: override?.camOff ?? camOffRef.current,
        micMuted: override?.micMuted ?? micMutedRef.current,
      });
    };
    emitMediaStateRef.current = emitMediaState;

    const syncLocalTracks = async (stream: MediaStream | null, shouldNegotiate = true) => {
      if (!stream || pc.signalingState === 'closed') return;
      let needsNegotiate = false;

      for (const track of stream.getTracks()) {
        const transceivers = pc.getTransceivers();
        if (transceivers.some((t) => t.sender.track === track)) continue;

        const reusable = transceivers.find(
          (t) =>
            (t.sender.track?.kind === track.kind || t.receiver.track?.kind === track.kind) &&
            (!t.sender.track || t.sender.track.readyState === 'ended')
        );

        if (reusable) {
          await reusable.sender.replaceTrack(track);
          if (reusable.direction === 'recvonly' || reusable.direction === 'inactive') {
            reusable.direction = 'sendrecv';
          }
          needsNegotiate = true;
        } else {
          const existingSender = pc.getSenders().find((s) => s.track?.kind === track.kind);
          if (existingSender) {
            await existingSender.replaceTrack(track);
          } else {
            pc.addTrack(track, stream);
            needsNegotiate = true;
          }
        }
      }

      if (shouldNegotiate && needsNegotiate) {
        await negotiate();
      }
    };
    syncLocalTracksRef.current = syncLocalTracks;

    const negotiate = async () => {
      if (pc.signalingState === 'closed' || makingOffer) return;
      if (!isCaller && !pc.currentRemoteDescription) return;
      if (pc.signalingState !== 'stable') return;
      try {
        makingOffer = true;
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        emitSignal({
          type: 'webrtc-offer',
          sdp: pc.localDescription?.toJSON(),
        });
        emitMediaState();
      } catch {
        // Ignore transient signaling errors
      } finally {
        makingOffer = false;
      }
    };
    negotiateRef.current = negotiate;

    const flushPendingIce = async () => {
      while (pendingCandidates.length > 0 && pc.remoteDescription) {
        const cand = pendingCandidates.shift();
        if (!cand) continue;
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore stale ICE candidates
        }
      }
    };

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        emitSignal({
          type: 'webrtc-ice',
          candidate: evt.candidate.toJSON(),
        });
      }
    };

    pc.onnegotiationneeded = () => {
      if (!isCaller && !pc.currentRemoteDescription) return;
      void negotiate();
    };

    let signalQueue: Promise<void> = Promise.resolve();

    const processSignal = async (data: Record<string, unknown> | null) => {
      if (!data || data.callId !== callId || data.from === currentUserId) return;
      if (typeof data.sigId === 'string') {
        if (seenSigIds.has(data.sigId)) return;
        seenSigIds.add(data.sigId);
      }

      try {
        if (data.type === 'webrtc-media-state') {
          if (typeof data.camOff === 'boolean') {
            setRemoteCamOff(data.camOff);
            if (data.camOff) setHasRelayVideo(false);
          }
          return;
        }

        if (data.type === 'webrtc-relay-request') {
          if (pc.connectionState !== 'connected') {
            activateRelay();
          }
          return;
        }

        if (data.type === 'webrtc-ready' && isCaller) {
          if (pc.signalingState === 'have-local-offer' && pc.localDescription) {
            emitSignal({
              type: 'webrtc-offer',
              sdp: pc.localDescription.toJSON(),
            });
            emitMediaState();
          } else if (pc.signalingState === 'stable' && !pc.currentRemoteDescription) {
            void negotiate();
          } else {
            emitMediaState();
          }
          return;
        }

        if (data.type === 'webrtc-offer' && data.sdp) {
          const offerCollision = makingOffer || (pc.signalingState !== 'stable' && !isSettingRemoteAnswerPending);
          ignoreOffer = !polite && offerCollision;
          if (ignoreOffer) return;

          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp as RTCSessionDescriptionInit));
          // Attach any local tracks BEFORE creating answer so first answer carries our media
          await syncLocalTracks(localStreamRef.current, false);
          pc.getTransceivers().forEach((t) => {
            if (t.sender.track && (t.direction === 'recvonly' || t.direction === 'inactive')) {
              t.direction = 'sendrecv';
            }
          });
          await flushPendingIce();

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          emitSignal({
            type: 'webrtc-answer',
            sdp: pc.localDescription?.toJSON(),
          });
          emitMediaState();
        } else if (data.type === 'webrtc-answer' && data.sdp) {
          if (pc.signalingState === 'have-local-offer') {
            isSettingRemoteAnswerPending = true;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(data.sdp as RTCSessionDescriptionInit));
              await flushPendingIce();
            } finally {
              isSettingRemoteAnswerPending = false;
            }
          }
        } else if (data.type === 'webrtc-ice' && data.candidate) {
          if (ignoreOffer) return;
          const candInit = data.candidate as RTCIceCandidateInit;
          if (!pc.remoteDescription) {
            pendingCandidates.push(candInit);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(candInit));
          }
        }
      } catch {
        // Ignore transient signaling race conditions
      }
    };

    const handleSignal = (data: Record<string, unknown> | null) => {
      signalQueue = signalQueue.then(() => processSignal(data)).catch(() => {});
    };

    const onRemoteSignal = (evt: Event) => {
      const ce = evt as CustomEvent<Record<string, unknown>>;
      void handleSignal(ce.detail);
    };
    window.addEventListener('1office-webrtc-signal', onRemoteSignal);

    // Caller attaches local tracks and ensures both audio & video sendrecv transceivers exist
    if (isCaller) {
      const currentLocal = localStreamRef.current;
      if (currentLocal) {
        currentLocal.getTracks().forEach((track) => {
          pc.addTrack(track, currentLocal);
        });
      }
      const hasAudioTransceiver = pc.getTransceivers().some(
        (t) => t.sender.track?.kind === 'audio' || t.receiver.track?.kind === 'audio'
      );
      const hasVideoTransceiver = pc.getTransceivers().some(
        (t) => t.sender.track?.kind === 'video' || t.receiver.track?.kind === 'video'
      );
      if (!hasAudioTransceiver) {
        pc.addTransceiver('audio', { direction: 'sendrecv' });
      }
      if (!hasVideoTransceiver) {
        pc.addTransceiver('video', { direction: 'sendrecv' });
      }
      void negotiate();
    } else {
      if (localStreamRef.current) {
        void syncLocalTracks(localStreamRef.current, false);
      }
      emitSignal({ type: 'webrtc-ready' });
      emitMediaState();
    }

    // Resend offer or ready-handshake if the peer mounted slightly later (cross-device/mobile SSE timing)
    let handshakeRetries = 0;
    const handshakeTimer = window.setInterval(() => {
      if (pc.signalingState === 'closed' || pc.currentRemoteDescription) {
        window.clearInterval(handshakeTimer);
        return;
      }
      handshakeRetries += 1;
      if (handshakeRetries > 6) {
        window.clearInterval(handshakeTimer);
        return;
      }
      if (isCaller) {
        if (pc.signalingState === 'have-local-offer' && pc.localDescription) {
          emitSignal({
            type: 'webrtc-offer',
            sdp: pc.localDescription.toJSON(),
          });
          emitMediaState();
        }
      } else {
        emitSignal({ type: 'webrtc-ready' });
        emitMediaState();
      }
    }, 900);

    return () => {
      if (relayGraceTimer !== null) {
        window.clearTimeout(relayGraceTimer);
      }
      window.clearInterval(handshakeTimer);
      window.removeEventListener('1office-webrtc-signal', onRemoteSignal);
      syncLocalTracksRef.current = null;
      negotiateRef.current = null;
      emitMediaStateRef.current = null;
      bc?.close();
      pc.close();
      pcRef.current = null;
      setRemoteStream(null);
      setRemoteCamOff(false);
      setPeerConnectionState('new');
      setRelayActive(false);
      setHasRelayVideo(false);
    };
  }, [activeCall?.id, activeCall?.isRealPeer, activeCall?.status, currentUserId]);

  // Low-latency Binary WebSocket Media Relay (/api/calls/relay) when P2P UDP is blocked by 4G/NAT
  useEffect(() => {
    if (!activeCall || !activeCall.isRealPeer || activeCall.status !== 'connected' || !relayActive) {
      return;
    }

    let closed = false;
    const url = wsUrl(
      `/api/calls/relay?callId=${encodeURIComponent(activeCall.id)}&userId=${encodeURIComponent(currentUserId)}`
    );
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    // Keep captureVideo mounted in DOM so Android WebView does not pause frame decoding
    const captureVideo = document.createElement('video');
    captureVideo.muted = true;
    captureVideo.playsInline = true;
    captureVideo.autoplay = true;
    captureVideo.setAttribute('aria-hidden', 'true');
    Object.assign(captureVideo.style, {
      position: 'fixed',
      bottom: '0',
      right: '0',
      width: '2px',
      height: '2px',
      opacity: '0.01',
      pointerEvents: 'none',
      zIndex: '-1',
    });
    document.body.appendChild(captureVideo);

    const encCanvas = document.createElement('canvas');
    const encCtx = encCanvas.getContext('2d');
    let lastAttachedStream: MediaStream | null = null;
    let encodeInFlight = false;
    let frameBusy = false;

    // 16kHz Mono PCM WebAudio pipeline with 40ms frames and strict <140ms jitter clamp
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    let captureCtx: AudioContext | null = null;
    let captureSource: MediaStreamAudioSourceNode | null = null;
    let captureProcessor: ScriptProcessorNode | null = null;
    let playbackCtx: AudioContext | null = null;
    let nextPlayTime = 0;
    let pcmAcc: number[] = [];

    const setupCaptureAudio = (stream: MediaStream | null) => {
      if (!AudioCtx || !stream || stream.getAudioTracks().length === 0 || captureCtx) return;
      try {
        captureCtx = new AudioCtx();
        if (captureCtx.state === 'suspended') {
          void captureCtx.resume();
        }
        captureSource = captureCtx.createMediaStreamSource(stream);
        captureProcessor = captureCtx.createScriptProcessor(1024, 1, 1);
        const ratio = Math.max(1, captureCtx.sampleRate / 16000);
        captureProcessor.onaudioprocess = (evt) => {
          if (closed || !ws || ws.readyState !== WebSocket.OPEN || micMutedRef.current) return;
          if (ws.bufferedAmount > 262144) return;
          const input = evt.inputBuffer.getChannelData(0);
          const outLen = Math.floor(input.length / ratio);
          for (let i = 0; i < outLen; i += 1) {
            const sample = input[Math.min(input.length - 1, Math.floor(i * ratio))];
            const clamped = Math.max(-1, Math.min(1, sample));
            pcmAcc.push(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
          }
          // Send 40ms binary PCM packet (640 samples @ 16kHz = 1281 bytes) immediately for Zalo-like latency
          while (pcmAcc.length >= 640) {
            const chunkSamples = pcmAcc.splice(0, 640);
            const pcm16 = Int16Array.from(chunkSamples);
            const packet = new Uint8Array(1 + pcm16.byteLength);
            packet[0] = RELAY_FRAME_AUDIO;
            packet.set(new Uint8Array(pcm16.buffer), 1);
            ws.send(packet.buffer);
          }
        };
        const silentGain = captureCtx.createGain();
        silentGain.gain.value = 0;
        captureSource.connect(captureProcessor);
        captureProcessor.connect(silentGain);
        silentGain.connect(captureCtx.destination);
      } catch {
        // Ignore audio capture failures
      }
    };

    const playRemotePcmBytes = (pcmBytes: Uint8Array) => {
      if (closed || speakerMutedRef.current || !AudioCtx || pcmBytes.byteLength < 2) return;
      try {
        if (!playbackCtx) {
          playbackCtx = new AudioCtx();
        }
        if (playbackCtx.state === 'suspended') {
          void playbackCtx.resume();
        }
        const aligned = pcmBytes.slice().buffer;
        const pcm16 = new Int16Array(aligned);
        if (pcm16.length === 0) return;
        const buf = playbackCtx.createBuffer(1, pcm16.length, 16000);
        const channel = buf.getChannelData(0);
        for (let i = 0; i < pcm16.length; i += 1) {
          channel[i] = pcm16[i] / 0x8000;
        }
        const src = playbackCtx.createBufferSource();
        src.buffer = buf;
        src.connect(playbackCtx.destination);
        const now = playbackCtx.currentTime;
        // Strict jitter cap: never allow audio queue to drift more than 140ms behind live time
        if (nextPlayTime < now || nextPlayTime > now + 0.14) {
          nextPlayTime = now + 0.025;
        }
        src.start(nextPlayTime);
        nextPlayTime += buf.duration;
      } catch {
        // Ignore transient WebAudio playback errors
      }
    };

    const drawRemoteVideoBytes = async (videoBytes: Uint8Array) => {
      if (closed || frameBusy) return;
      const targetCanvas = relayCanvasRef.current;
      if (!targetCanvas) return;
      frameBusy = true;
      try {
        const blob = new Blob([videoBytes.slice().buffer], { type: 'image/webp' });
        if (typeof createImageBitmap === 'function') {
          const bmp = await createImageBitmap(blob);
          if (!closed && relayCanvasRef.current) {
            const c = relayCanvasRef.current;
            if (c.width !== bmp.width) c.width = bmp.width;
            if (c.height !== bmp.height) c.height = bmp.height;
            const cctx = c.getContext('2d');
            cctx?.drawImage(bmp, 0, 0);
          }
          bmp.close();
        } else {
          const objUrl = URL.createObjectURL(blob);
          const img = new Image();
          await new Promise<void>((res) => {
            img.onload = () => {
              if (!closed && relayCanvasRef.current) {
                const c = relayCanvasRef.current;
                if (c.width !== img.naturalWidth) c.width = img.naturalWidth;
                if (c.height !== img.naturalHeight) c.height = img.naturalHeight;
                c.getContext('2d')?.drawImage(img, 0, 0);
              }
              URL.revokeObjectURL(objUrl);
              res();
            };
            img.onerror = () => {
              URL.revokeObjectURL(objUrl);
              res();
            };
            img.src = objUrl;
          });
        }
        setRemoteCamOff(false);
        if (!hasRelayVideoRef.current) {
          setHasRelayVideo(true);
        }
      } catch {
        // Ignore corrupt frame decode
      } finally {
        frameBusy = false;
      }
    };

    const connectRelayWs = () => {
      if (closed) return;
      try {
        const sock = new WebSocket(url);
        sock.binaryType = 'arraybuffer';
        ws = sock;

        sock.onopen = () => {
          if (closed || ws !== sock) return;
          sock.send(
            JSON.stringify({
              type: 'media-state',
              camOff: camOffRef.current && !screenStreamRef.current,
              micMuted: micMutedRef.current,
            })
          );
        };

        sock.onmessage = (evt) => {
          if (closed) return;
          if (evt.data instanceof ArrayBuffer) {
            const view = new Uint8Array(evt.data);
            if (view.length < 2) return;
            const kind = view[0];
            if (kind === RELAY_FRAME_VIDEO) {
              void drawRemoteVideoBytes(view.subarray(1));
            } else if (kind === RELAY_FRAME_AUDIO) {
              playRemotePcmBytes(view.subarray(1));
            }
            return;
          }
          if (typeof evt.data === 'string') {
            try {
              const msg = JSON.parse(evt.data) as { type?: string; camOff?: boolean };
              if (msg.type === 'media-state' && typeof msg.camOff === 'boolean') {
                setRemoteCamOff(msg.camOff);
                if (msg.camOff) setHasRelayVideo(false);
              }
            } catch {
              // Ignore malformed control message
            }
          }
        };

        sock.onclose = () => {
          if (closed) return;
          if (ws === sock) ws = null;
          if (reconnectTimer === null) {
            reconnectTimer = window.setTimeout(() => {
              reconnectTimer = null;
              connectRelayWs();
            }, 900);
          }
        };

        sock.onerror = () => {
          try {
            sock.close();
          } catch {
            // Ignore
          }
        };
      } catch {
        if (!closed && reconnectTimer === null) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            connectRelayWs();
          }, 1200);
        }
      }
    };

    setupCaptureAudio(localStreamRef.current);
    connectRelayWs();

    let pingTick = 0;
    const frameTimer = window.setInterval(() => {
      if (closed || !ws || ws.readyState !== WebSocket.OPEN) return;

      if (!captureCtx && localStreamRef.current) {
        setupCaptureAudio(localStreamRef.current);
      } else if (captureCtx?.state === 'suspended') {
        void captureCtx.resume();
      }
      if (playbackCtx?.state === 'suspended') {
        void playbackCtx.resume();
      }

      pingTick += 1;
      if (pingTick % 140 === 0 && ws.bufferedAmount < 24000) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }

      const activeStream = screenStreamRef.current || localStreamRef.current;
      const hasLiveCam =
        Boolean(screenStreamRef.current) ||
        (!camOffRef.current &&
          (localStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled) ?? false));

      if (!hasLiveCam || !activeStream || !encCtx) return;

      if (lastAttachedStream !== activeStream) {
        lastAttachedStream = activeStream;
        captureVideo.srcObject = activeStream;
        captureVideo.play().catch(() => {});
      }

      // Non-blocking async WebP/JPEG blob @ ~18fps (55ms) with strict 24KB buffer cap -> <120ms glass-to-glass
      if (
        !encodeInFlight &&
        captureVideo.readyState >= 2 &&
        captureVideo.videoWidth > 0 &&
        ws.bufferedAmount < 24000
      ) {
        encodeInFlight = true;
        const maxW = 300;
        const scale = captureVideo.videoWidth > maxW ? maxW / captureVideo.videoWidth : 1;
        encCanvas.width = Math.max(120, Math.round(captureVideo.videoWidth * scale));
        encCanvas.height = Math.max(90, Math.round(captureVideo.videoHeight * scale));
        encCtx.drawImage(captureVideo, 0, 0, encCanvas.width, encCanvas.height);

        const activeSock = ws;
        encCanvas.toBlob(
          (blob) => {
            encodeInFlight = false;
            if (!blob || closed || !activeSock || activeSock.readyState !== WebSocket.OPEN) return;
            if (activeSock.bufferedAmount > 32768) return;
            void blob.arrayBuffer().then((ab) => {
              if (closed || activeSock.readyState !== WebSocket.OPEN) return;
              const pkt = new Uint8Array(1 + ab.byteLength);
              pkt[0] = RELAY_FRAME_VIDEO;
              pkt.set(new Uint8Array(ab), 1);
              activeSock.send(pkt.buffer);
            });
          },
          'image/webp',
          0.45
        );
      }
    }, 55);

    return () => {
      closed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      window.clearInterval(frameTimer);
      captureVideo.srcObject = null;
      if (captureVideo.parentNode) {
        captureVideo.parentNode.removeChild(captureVideo);
      }
      try {
        captureProcessor?.disconnect();
        captureSource?.disconnect();
        void captureCtx?.close();
        void playbackCtx?.close();
      } catch {
        // Ignore cleanup errors
      }
      try {
        ws?.close();
      } catch {
        // Ignore close errors
      }
    };
  }, [activeCall?.id, activeCall?.isRealPeer, activeCall?.status, relayActive, currentUserId]);

  const toggleMic = () => {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (nextMuted) setMicLevel(0);
    emitMediaStateRef.current?.({ micMuted: nextMuted });
  };

  const toggleCamera = async () => {
    const nextOff = !camOff;

    const existingVideoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (existingVideoTracks.length > 0) {
      setCamOff(nextOff);
      existingVideoTracks.forEach((t) => {
        t.enabled = !nextOff;
      });
      emitMediaStateRef.current?.({ camOff: nextOff });
      return;
    }

    if (!nextOff) {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamOff(true);
        onNotice?.('Trình duyệt không hỗ trợ Camera.');
        return;
      }
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const camTrack = camStream.getVideoTracks()[0];
        if (!camTrack) {
          setCamOff(true);
          onNotice?.('Không tìm thấy Camera trên thiết bị.');
          return;
        }
        if (localStreamRef.current) {
          localStreamRef.current.addTrack(camTrack);
          const updated = new MediaStream(localStreamRef.current.getTracks());
          setLocalStream(updated);
          await syncLocalTracksRef.current?.(updated, true);
        } else {
          localStreamRef.current = camStream;
          setLocalStream(camStream);
          await syncLocalTracksRef.current?.(camStream, true);
        }
        setCamOff(false);
        emitMediaStateRef.current?.({ camOff: false });
        refreshDevices();
      } catch {
        setCamOff(true);
        emitMediaStateRef.current?.({ camOff: true });
        onNotice?.('Không tìm thấy Camera hoặc chưa cấp quyền truy cập Camera.');
      }
    } else {
      setCamOff(true);
      emitMediaStateRef.current?.({ camOff: true });
    }
  };

  const toggleSpeaker = () => {
    setSpeakerMuted((prev) => !prev);
  };

  const stopScreenShare = () => {
    if (!screenStreamRef.current) return;
    stopTracks(screenStreamRef.current);
    screenStreamRef.current = null;
    setScreenStream(null);
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    const videoTransceiver = pcRef.current
      ?.getTransceivers()
      .find((t) => t.sender.track?.kind === 'video' || t.receiver.track?.kind === 'video');
    videoTransceiver?.sender.replaceTrack(camTrack).catch(() => {});
  };

  const toggleScreenShare = async () => {
    if (screenStreamRef.current) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotice?.('Trình duyệt hiện tại không hỗ trợ Chia sẻ màn hình.');
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = display;
      setScreenStream(display);
      const track = display.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          stopScreenShare();
        };
        const videoTransceiver = pcRef.current
          ?.getTransceivers()
          .find((t) => t.sender.track?.kind === 'video' || t.receiver.track?.kind === 'video');
        if (videoTransceiver) {
          await videoTransceiver.sender.replaceTrack(track).catch(() => {});
          if (videoTransceiver.direction === 'recvonly' || videoTransceiver.direction === 'inactive') {
            videoTransceiver.direction = 'sendrecv';
          }
          await negotiateRef.current?.();
        } else if (pcRef.current) {
          pcRef.current.addTrack(track, display);
          await negotiateRef.current?.();
        }
      }
    } catch {
      onNotice?.('Đã hủy hoặc không thể chia sẻ màn hình.');
    }
  };

  const selectAudioDevice = async (deviceId: string) => {
    setSelectedAudioId(deviceId);
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: deviceId } } });
      const newTrack = next.getAudioTracks()[0];
      if (!newTrack) return;
      localStreamRef.current?.getAudioTracks().forEach((old) => {
        localStreamRef.current?.removeTrack(old);
        old.stop();
      });
      if (localStreamRef.current) {
        localStreamRef.current.addTrack(newTrack);
        const updated = new MediaStream(localStreamRef.current.getTracks());
        setLocalStream(updated);
        await syncLocalTracksRef.current?.(updated, true);
      } else {
        localStreamRef.current = next;
        setLocalStream(next);
        await syncLocalTracksRef.current?.(next, true);
      }
      newTrack.enabled = !micMuted;
      monitorStopRef.current?.();
      monitorStopRef.current = createAudioLevelMonitor(new MediaStream([newTrack]), setMicLevel);
    } catch {
      onNotice?.('Không thể chuyển thiết bị Micro này.');
    }
  };

  const selectVideoDevice = async (deviceId: string) => {
    setSelectedVideoId(deviceId);
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: deviceId } } });
      const newTrack = next.getVideoTracks()[0];
      if (!newTrack) return;
      localStreamRef.current?.getVideoTracks().forEach((old) => {
        localStreamRef.current?.removeTrack(old);
        old.stop();
      });
      if (localStreamRef.current) {
        localStreamRef.current.addTrack(newTrack);
        const updated = new MediaStream(localStreamRef.current.getTracks());
        setLocalStream(updated);
        await syncLocalTracksRef.current?.(updated, true);
      } else {
        localStreamRef.current = next;
        setLocalStream(next);
        await syncLocalTracksRef.current?.(next, true);
      }
      newTrack.enabled = !camOff;
      if (camOff) {
        setCamOff(false);
        newTrack.enabled = true;
        emitMediaStateRef.current?.({ camOff: false });
      }
    } catch {
      onNotice?.('Không thể chuyển thiết bị Camera này.');
    }
  };

  const hasLocalVideoTrack = (localStream?.getVideoTracks().some((t) => t.readyState === 'live') ?? false) && !camOff;
  const hasRemoteVideoTrack =
    !remoteCamOff && (remoteStream?.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted) ?? false);

  return {
    localStream,
    remoteStream,
    screenStream,
    micMuted,
    camOff,
    remoteCamOff,
    peerConnectionState,
    relayActive,
    hasRelayVideo,
    relayCanvasRef,
    speakerMuted,
    isScreenSharing: !!screenStream,
    hasLocalVideoTrack,
    hasRemoteVideoTrack,
    micLevel,
    mediaNotice,
    audioDevices,
    videoDevices,
    selectedAudioId,
    selectedVideoId,
    toggleMic,
    toggleCamera,
    toggleSpeaker,
    toggleScreenShare,
    selectAudioDevice,
    selectVideoDevice,
  };
}
