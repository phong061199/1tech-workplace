import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Send,
  Settings2,
  ShieldCheck,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCallMedia } from '../../hooks/useCallMedia';
import { startDialToneLoop, startIncomingRingtoneLoop } from '../../utils/callAudio';
import { Avatar } from '../common/Avatar';

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CallOverlayModal: React.FC = () => {
  const {
    activeCall,
    currentUser,
    employees,
    messages,
    sendMessage,
    acceptCall,
    declineCall,
    endCall,
    toggleCallMinimized,
    switchCallMode,
    showToast,
  } = useApp();

  const {
    localStream,
    remoteStream,
    screenStream,
    micMuted,
    camOff,
    speakerMuted,
    remoteCamOff,
    peerConnectionState,
    relayActive,
    hasRelayVideo,
    relayCanvasRef,
    isScreenSharing,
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
  } = useCallMedia({
    activeCall,
    currentUserId: currentUser.id,
    onNotice: showToast,
  });

  const [elapsedSec, setElapsedSec] = useState(0);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [inCallDraft, setInCallDraft] = useState('');
  const [remoteVideoReady, setRemoteVideoReady] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);

  // Ringtones & dial tones
  useEffect(() => {
    if (!activeCall) return;
    if (activeCall.status === 'ringing_out') {
      return startDialToneLoop();
    }
    if (activeCall.status === 'ringing_in') {
      return startIncomingRingtoneLoop();
    }
  }, [activeCall?.id, activeCall?.status]);

  // Elapsed timer when connected
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'connected') {
      setElapsedSec(0);
      return;
    }
    const baseMs = activeCall.connectedAtMs || Date.now();
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - baseMs) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeCall?.id, activeCall?.status, activeCall?.connectedAtMs]);

  const attachMediaElement = (el: HTMLMediaElement | null, stream: MediaStream | null, muted?: boolean) => {
    if (!el) return;
    if (typeof muted === 'boolean') {
      el.muted = muted;
    }
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play().catch(() => {});
    }
  };

  // Attach MediaStreams to <video> / <audio> elements across state & layout transitions
  useEffect(() => {
    attachMediaElement(localVideoRef.current, hasLocalVideoTrack ? localStream : null, true);
  }, [localStream, hasLocalVideoTrack, activeCall?.isMinimized, activeCall?.isGroup, isScreenSharing]);

  useEffect(() => {
    // Keep remoteVideo muted so audio plays exclusively through remoteAudioRef without double playback or autoplay block
    attachMediaElement(remoteVideoRef.current, remoteStream, true);
    attachMediaElement(remoteAudioRef.current, remoteStream, speakerMuted);
    if (!remoteStream || remoteCamOff) {
      setRemoteVideoReady(false);
    }
  }, [remoteStream, hasRemoteVideoTrack, remoteCamOff, speakerMuted, activeCall?.isMinimized, activeCall?.isGroup, isScreenSharing]);

  const showRemoteRelayVideo = relayActive && !remoteCamOff && hasRelayVideo;
  const showRemoteVideo =
    hasRemoteVideoTrack ||
    (!remoteCamOff &&
      remoteVideoReady &&
      (remoteStream?.getVideoTracks().some((t) => t.readyState === 'live') ?? false)) ||
    showRemoteRelayVideo;

  useEffect(() => {
    attachMediaElement(screenVideoRef.current, screenStream, true);
  }, [screenStream, activeCall?.isMinimized, isScreenSharing]);

  const participants = useMemo(() => {
    if (!activeCall) return [];
    return activeCall.participantIds
      .map((id) => employees.find((e) => e.id === id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
  }, [activeCall, employees]);

  const primaryPeer = useMemo(() => {
    if (!activeCall) return undefined;
    const otherId =
      activeCall.callerId !== currentUser.id
        ? activeCall.callerId
        : activeCall.participantIds.find((id) => id !== currentUser.id);
    return employees.find((e) => e.id === otherId);
  }, [activeCall, currentUser.id, employees]);

  const channelMessages = useMemo(() => {
    if (!activeCall) return [];
    return messages.filter((m) => m.channelId === activeCall.channelId).slice(-25);
  }, [messages, activeCall]);

  if (!activeCall) return null;

  const handleToggleCameraWithMode = async () => {
    await toggleCamera();
    if (camOff && activeCall.mode === 'audio') {
      switchCallMode('video');
    }
  };

  const handleSendInCallMsg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inCallDraft.trim()) return;
    sendMessage(activeCall.channelId, inCallDraft.trim());
    setInCallDraft('');
  };

  // ==================== 1. INCOMING CALL RINGING GATE ====================
  if (activeCall.status === 'ringing_in') {
    const caller = employees.find((e) => e.id === activeCall.callerId);
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cuộc gọi đến 1Chat"
        className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
      >
        <div className="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-3xl p-7 text-center text-white shadow-2xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold">
            <PhoneIncoming className="w-3.5 h-3.5 animate-bounce" />
            {activeCall.mode === 'video' ? 'Cuộc gọi Video 1Chat đến' : 'Cuộc gọi thoại 1Chat đến'}
          </div>

          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-emerald-500/25 animate-ping" />
            <span className="relative z-10">
              <Avatar employee={caller} size="xl" showStatus={false} />
            </span>
          </div>

          <div>
            <h3 className="text-xl font-extrabold tracking-tight">{caller?.name || activeCall.channelName}</h3>
            <p className="text-xs text-slate-400 mt-1">
              {caller ? `${caller.role} • ${caller.department}` : activeCall.channelName}
            </p>
          </div>

          <div className="flex items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={declineCall}
              className="flex flex-col items-center gap-1.5 group"
            >
              <span className="w-14 h-14 rounded-full bg-rose-600 group-hover:bg-rose-700 flex items-center justify-center shadow-lg transition-colors">
                <PhoneOff className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-slate-300">Từ chối</span>
            </button>

            <button
              type="button"
              onClick={() => acceptCall('audio')}
              className="flex flex-col items-center gap-1.5 group"
            >
              <span className="w-14 h-14 rounded-full bg-emerald-600 group-hover:bg-emerald-700 flex items-center justify-center shadow-lg transition-colors">
                <Phone className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-slate-300">Nghe thoại</span>
            </button>

            {activeCall.mode === 'video' && (
              <button
                type="button"
                onClick={() => acceptCall('video')}
                className="flex flex-col items-center gap-1.5 group"
              >
                <span className="w-14 h-14 rounded-full bg-blue-600 group-hover:bg-blue-700 flex items-center justify-center shadow-lg transition-colors">
                  <Video className="w-6 h-6" />
                </span>
                <span className="text-xs font-bold text-slate-300">Bật Video</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. MINIMIZED FLOATING PIP BAR ====================
  if (activeCall.isMinimized) {
    return (
      <div
        role="region"
        aria-label="Cuộc gọi đang thu nhỏ"
        className="fixed bottom-20 sm:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-[65] sm:w-80 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl border border-slate-700 shadow-2xl overflow-hidden"
      >
        <audio ref={remoteAudioRef} autoPlay playsInline />
        <div className="p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeCall.isGroup ? (
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            ) : (
              <Avatar employee={primaryPeer} size="md" showStatus={false} />
            )}
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">{activeCall.channelName}</div>
              <div className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {activeCall.status === 'connected' ? formatDuration(elapsedSec) : 'Đang đổ chuông...'}
                <span>• {activeCall.mode === 'video' ? 'Video' : 'Thoại'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleMic}
              className={`p-2 rounded-xl transition-colors ${
                micMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
              title={micMuted ? 'Bật micro' : 'Tắt micro'}
            >
              {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={toggleCallMinimized}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200"
              title="Mở rộng màn hình cuộc gọi"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => endCall()}
              className="p-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
              title="Kết thúc cuộc gọi"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 3. FULL ACTIVE / OUTGOING CALL STAGE ====================
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cuộc gọi 1Chat nội bộ"
      className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline />
      <div className="w-full max-w-5xl h-[92dvh] sm:h-[88vh] max-h-[760px] bg-slate-900 border border-slate-700/80 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col text-white">
        {/* Header Bar */}
        <header className="px-5 py-3.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center shrink-0">
              {activeCall.mode === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold truncate">{activeCall.channelName}</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  E2EE 1Tech
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                  <Wifi className="w-3 h-3" />
                  {activeCall.status === 'connected'
                    ? `Đã kết nối • ${formatDuration(elapsedSec)}`
                    : 'Đang đổ chuông tới đồng nghiệp...'}
                </span>
                <span>•</span>
                <span>{participants.length} thành viên</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => switchCallMode(activeCall.mode === 'video' ? 'audio' : 'video')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700"
            >
              {activeCall.mode === 'video' ? (
                <>
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  Chuyển sang Thoại
                </>
              ) : (
                <>
                  <Video className="w-3.5 h-3.5 text-blue-400" />
                  Nâng cấp Video Call
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              className={`p-2 rounded-xl border transition-colors ${
                showSettings
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
              title="Cài đặt Micro & Camera"
              aria-label="Cài đặt thiết bị cuộc gọi"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowChatDrawer((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                showChatDrawer
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
              title="Nhắn tin trong cuộc gọi"
            >
              <MessageSquare className="w-4 h-4" />
              <span className="hidden sm:inline">Chat</span>
            </button>
            <button
              type="button"
              onClick={toggleCallMinimized}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
              title="Thu nhỏ cuộc gọi"
              aria-label="Thu nhỏ cuộc gọi"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Optional hardware notice */}
        {mediaNotice && (
          <div className="px-5 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs font-medium flex items-center justify-between gap-2">
            <span>{mediaNotice}</span>
          </div>
        )}

        {/* Settings Bar Popover */}
        {showSettings && (
          <div className="px-5 py-3 bg-slate-800/90 border-b border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">Micro đầu vào</label>
              <select
                value={selectedAudioId}
                onChange={(e) => selectAudioDevice(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 outline-none"
              >
                {audioDevices.length === 0 ? (
                  <option value="">Chưa phát hiện Micro</option>
                ) : (
                  audioDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">Camera đầu vào</label>
              <select
                value={selectedVideoId}
                onChange={(e) => selectVideoDevice(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 outline-none"
              >
                {videoDevices.length === 0 ? (
                  <option value="">Không tìm thấy Camera</option>
                ) : (
                  videoDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        )}

        {/* Main Body: Stage + Optional Chat Drawer */}
        <div className="flex-1 flex min-h-0 relative">
          {/* Video / Voice Stage */}
          <div className="flex-1 p-4 flex flex-col gap-3 min-w-0 bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950/60 relative overflow-hidden">
            {isScreenSharing ? (
              <div className="flex-1 rounded-2xl bg-black border border-blue-500/40 relative overflow-hidden flex items-center justify-center">
                <video ref={screenVideoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
                <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-600/90 text-xs font-bold shadow-lg">
                  <MonitorUp className="w-3.5 h-3.5" />
                  Bạn đang chia sẻ màn hình
                  <button
                    type="button"
                    onClick={toggleScreenShare}
                    className="ml-2 px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-[11px]"
                  >
                    Dừng
                  </button>
                </div>
              </div>
            ) : activeCall.isGroup ? (
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto">
                {participants.slice(0, 6).map((emp) => {
                  const isMe = emp.id === currentUser.id;
                  const speaking = isMe && !micMuted && micLevel > 12;

                  return (
                    <div
                      key={emp.id}
                      className={`relative rounded-2xl bg-slate-800/80 border flex flex-col items-center justify-center p-4 min-h-[180px] overflow-hidden transition-all ${
                        speaking ? 'border-emerald-400 ring-2 ring-emerald-500/30' : 'border-slate-700/80'
                      }`}
                    >
                      {isMe && (
                        <video
                          ref={localVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] transition-opacity duration-200 ${
                            hasLocalVideoTrack ? 'opacity-100' : 'opacity-0 pointer-events-none'
                          }`}
                        />
                      )}
                      {(!isMe || !hasLocalVideoTrack) && (
                        <div className="flex flex-col items-center gap-2 z-10">
                          <Avatar employee={emp} size="xl" showStatus={false} />
                          <span className="text-[11px] text-slate-400">{emp.role}</span>
                        </div>
                      )}

                      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-slate-950/75 backdrop-blur-xs text-xs">
                        <span className="font-bold truncate">
                          {emp.name} {isMe ? '(Bạn)' : ''}
                        </span>
                        <span className="shrink-0">
                          {isMe && micMuted ? (
                            <MicOff className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Mic className={`w-3.5 h-3.5 ${speaking ? 'text-emerald-400' : 'text-slate-400'}`} />
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* 1-1 Stage */
              <div className="flex-1 rounded-2xl bg-slate-900/90 border border-slate-800 relative overflow-hidden flex flex-col items-center justify-center">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedData={(e) => {
                    if (e.currentTarget.videoWidth > 0) setRemoteVideoReady(true);
                  }}
                  onPlaying={(e) => {
                    if (e.currentTarget.videoWidth > 0) setRemoteVideoReady(true);
                  }}
                  onResize={(e) => {
                    if (e.currentTarget.videoWidth > 0) setRemoteVideoReady(true);
                  }}
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <canvas
                  ref={relayCanvasRef}
                  className={`absolute inset-0 z-[5] w-full h-full object-cover ${
                    showRemoteRelayVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
                {!showRemoteVideo && (
                  <div className="relative z-10 w-full h-full bg-slate-900/95 flex flex-col items-center justify-center gap-4 text-center px-4">
                    <div className="relative">
                      {activeCall.status === 'ringing_out' && (
                        <span className="absolute -inset-3 rounded-full bg-blue-500/25 animate-ping" />
                      )}
                      <Avatar employee={primaryPeer} size="xl" showStatus={false} />
                    </div>

                    <div>
                      <h3 className="text-xl font-extrabold">{primaryPeer?.name || activeCall.channelName}</h3>
                      <p className="text-xs text-slate-400 mt-1">
                        {primaryPeer ? `${primaryPeer.role} • ${primaryPeer.department}` : 'Kênh nội bộ 1Tech'}
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/90 border border-slate-700 text-xs font-semibold text-emerald-300">
                      {activeCall.status === 'ringing_out' ? (
                        <span>Đang đổ chuông...</span>
                      ) : activeCall.mode === 'video' ? (
                        <span>
                          {remoteCamOff
                            ? `Đối phương đang tắt Camera • ${formatDuration(elapsedSec)}`
                            : relayActive
                              ? `Đang dùng Relay Server (NAT/4G) • ${formatDuration(elapsedSec)}`
                              : peerConnectionState === 'failed'
                                ? `Đang chuyển sang Relay Server... • ${formatDuration(elapsedSec)}`
                                : peerConnectionState !== 'connected'
                                  ? `Đang kết nối luồng Video P2P... • ${formatDuration(elapsedSec)}`
                                  : `Video Call đã kết nối • ${formatDuration(elapsedSec)}`}
                        </span>
                      ) : (
                        <span>
                          {relayActive
                            ? `Âm thanh qua Relay Server • ${formatDuration(elapsedSec)}`
                            : `Âm thanh rõ nét • ${formatDuration(elapsedSec)}`}
                        </span>
                      )}
                    </div>

                    {/* Real local mic level bars when connected */}
                    {activeCall.status === 'connected' && !micMuted && micLevel > 4 && (
                      <div className="flex items-end gap-1 h-7 pt-1" aria-hidden="true">
                        {[0.5, 0.9, 0.7, 1, 0.6, 0.85, 0.45].map((mult, idx) => {
                          const h = Math.max(4, Math.round((micLevel * mult) / 3.5));
                          return (
                            <span
                              key={idx}
                              className="w-1.5 rounded-full bg-gradient-to-t from-blue-500 to-emerald-400 transition-all duration-150"
                              style={{ height: `${Math.min(26, h)}px` }}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Corner Self-View PIP */}
                <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 w-32 sm:w-44 aspect-video rounded-xl sm:rounded-2xl bg-slate-800 border border-slate-600/80 shadow-2xl overflow-hidden flex flex-col items-center justify-center z-20">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] transition-opacity duration-200 ${
                      hasLocalVideoTrack ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  />
                  {!hasLocalVideoTrack && (
                    <div className="relative z-10 flex flex-col items-center justify-center gap-0.5 pb-6 px-1">
                      <Avatar employee={currentUser} size="sm" showStatus={false} />
                      <span className="text-[10px] text-slate-300 font-semibold leading-tight text-center">
                        {videoDevices.length === 0 ? 'Không có Camera' : 'Camera đang tắt'}
                      </span>
                    </div>
                  )}
                  <div className="absolute bottom-1 left-1.5 right-1.5 z-20 flex items-center justify-between text-[10px] font-bold bg-slate-950/75 px-2 py-0.5 rounded-md">
                    <span>Bạn</span>
                    {micMuted ? (
                      <MicOff className="w-3 h-3 text-rose-400" />
                    ) : (
                      <Mic className="w-3 h-3 text-emerald-400" />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Side In-Call Chat Drawer */}
          {showChatDrawer && (
            <aside className="absolute inset-0 z-20 sm:static sm:w-80 bg-slate-900 border-l border-slate-800 flex flex-col shrink-0">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-200">Tin nhắn trong cuộc gọi</span>
                <button
                  type="button"
                  onClick={() => setShowChatDrawer(false)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                {channelMessages.map((m) => {
                  const sender = employees.find((e) => e.id === m.senderId);
                  const isMe = m.senderId === currentUser.id;
                  return (
                    <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <span className="text-[10px] text-slate-400 mb-0.5">
                        {sender?.name} • {m.createdAt}
                      </span>
                      <div
                        className={`max-w-[90%] px-3 py-2 rounded-xl ${
                          isMe ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={handleSendInCallMsg} className="p-2.5 border-t border-slate-800 flex items-center gap-2">
                <input
                  type="text"
                  value={inCallDraft}
                  onChange={(e) => setInCallDraft(e.target.value)}
                  placeholder="Nhắn nhanh trong cuộc gọi..."
                  className="flex-1 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!inCallDraft.trim()}
                  className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 text-white"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </aside>
          )}
        </div>

        {/* Bottom Control Dock */}
        <footer className="px-4 py-4 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-bold transition-colors ${
              micMuted
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
            }`}
            aria-label={micMuted ? 'Bật micro' : 'Tắt micro'}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-400" />}
            <span>{micMuted ? 'Đã tắt Mic' : 'Micro'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCameraWithMode}
            className={`inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-bold transition-colors ${
              camOff
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
            aria-label={camOff ? 'Bật camera' : 'Tắt camera'}
          >
            {camOff ? <VideoOff className="w-4 h-4 text-rose-400" /> : <Video className="w-4 h-4" />}
            <span>{camOff ? 'Bật Camera' : 'Camera đang bật'}</span>
          </button>

          <button
            type="button"
            onClick={toggleSpeaker}
            className={`inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-bold transition-colors ${
              speakerMuted
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
            }`}
            aria-label={speakerMuted ? 'Bật loa' : 'Tắt loa'}
          >
            {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{speakerMuted ? 'Đang tắt loa' : 'Loa ngoài'}</span>
          </button>

          <button
            type="button"
            onClick={toggleScreenShare}
            className={`inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-bold transition-colors ${
              isScreenSharing
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
            }`}
            aria-label="Chia sẻ màn hình"
          >
            <MonitorUp className="w-4 h-4" />
            <span className="hidden sm:inline">{isScreenSharing ? 'Đang chia sẻ' : 'Chia sẻ màn hình'}</span>
          </button>

          <button
            type="button"
            onClick={() => endCall()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-lg transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Kết thúc</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
