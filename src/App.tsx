import { useState, useEffect, useRef } from 'react';
import { Copy, Video, Tv, Globe, AlertCircle, RefreshCcw, Mic, MicOff, PhoneOff } from 'lucide-react';
import QRCode from 'qrcode';
import { translations } from './utils/translations';
import type { TranslationSet } from './utils/translations';
import { WebRTCConnection } from './services/webrtc';

/**
 * Interface representing the custom routing structure.
 */
interface AppRoute {
  path: 'home' | 'sender';
  roomId?: string;
}

/**
 * The root App component implementing InstantCam routing, Sender, and Receiver UI flows.
 */
export default function App() {
  // Navigation / Routing State
  const [route, setRoute] = useState<AppRoute>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/s/')) {
      const roomId = path.substring(3);
      return { path: 'sender', roomId };
    }
    return { path: 'home' };
  });

  // Language translation locale state
  const [language, setLanguage] = useState<'en' | 'fr'>('en');

  // Common UI feedback state (Toast messages)
  const [toast, setToast] = useState<string | null>(null);

  // ==========================================
  // FLOW A: Receiver States
  // ==========================================
  const [receiverScreen, setReceiverScreen] = useState<'home' | 'ready' | 'viewing' | 'ended'>('home');
  const [generatedRoomId, setGeneratedRoomId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'ended'>('disconnected');
  const [senderScreen, setSenderScreen] = useState<'permission' | 'streaming' | 'ended' | 'full' | 'expired'>('permission');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [currentDeviceIndex, setCurrentDeviceIndex] = useState<number>(0);

  // 4-Digit and QR Code states
  const [fourDigitCode, setFourDigitCode] = useState<string | null>(null);
  const [enteredCode, setEnteredCode] = useState<string>('');
  const [isResolvingCode, setIsResolvingCode] = useState<boolean>(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  
  // Microphone muting state
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const shareUrl = generatedRoomId 
    ? `${import.meta.env.VITE_APP_DOMAIN || window.location.origin}/s/${generatedRoomId}?lang=${language}`
    : '';

  // Generate QR Code data URL when shareUrl is available
  useEffect(() => {
    if (shareUrl) {
      QRCode.toDataURL(shareUrl, { width: 200, margin: 2 })
        .then((url) => setQrCodeDataUrl(url))
        .catch((err) => console.error('Error generating QR code:', err));
    }
  }, [shareUrl]);

  // Connection and DOM References
  const connectionRef = useRef<WebRTCConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  /**
   * Helper function to show a fleeting toast notification on the UI.
   * @param {string} message - The text message to display.
   */
  const showToast = (message: string): void => {
    setToast(message);
  };

  // Auto-hide toast notifications after a delay
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Handle URL parsing and synchronization when popstate navigation triggers
  useEffect(() => {
    /**
     * Listener to update route based on the browser's current address path.
     */
    const handleLocationChange = (): void => {
      const path = window.location.pathname;
      if (path.startsWith('/s/')) {
        const roomId = path.substring(3);
        setRoute({ path: 'sender', roomId });
      } else {
        setRoute({ path: 'home' });
      }
    };

    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  // Detect and set Sender page locale based on query parameters automatically
  useEffect(() => {
    if (route.path === 'sender') {
      const params = new URLSearchParams(window.location.search);
      const langParam = params.get('lang');
      if (langParam === 'fr' || langParam === 'en') {
        setLanguage(langParam);
      }
    }
  }, [route]);

  // Check if the room is already full or expired when the Sender loads the page
  useEffect(() => {
    if (route.path === 'sender' && route.roomId) {
      const checkRoomStatus = async () => {
        try {
          const serverUrl = import.meta.env.DEV
            ? `${window.location.protocol}//${window.location.hostname}:3000`
            : window.location.origin;
          
          const response = await fetch(`${serverUrl}/api/room-status/${route.roomId}`);
          const data = await response.json();
          if (!data.exists) {
            setSenderScreen('expired');
          } else if (data.isShared) {
            setSenderScreen('full');
          }
        } catch (error) {
          console.error('Failed to fetch room status:', error);
        }
      };
      checkRoomStatus();
    }
  }, [route.path, route.roomId]);

  // ==========================================
  // Receiver WebRTC Connection Side-Effect
  // ==========================================
  useEffect(() => {
    if (route.path === 'home' && generatedRoomId) {
      console.log(`Setting up Receiver WebRTC listener for room: ${generatedRoomId}`);
      
      const connection = new WebRTCConnection(
        generatedRoomId,
        'receiver',
        (stream) => {
          console.log('Receiver received remote stream track');
          setRemoteStream(stream);
          setReceiverScreen('viewing');
        },
        (status) => {
          setConnectionStatus(status);
          if (status === 'ended') {
            setReceiverScreen('home');
            setGeneratedRoomId(null);
          }
        },
        () => {
          // Triggered when Sender peer leaves/disconnects
          showToast(translations[language].callEnded);
          setRemoteStream(null);
          setReceiverScreen('ended');
          setConnectionStatus('disconnected');
        }
      );

      connection.start().catch((err) => {
        console.error('Error starting WebRTC receiver connection:', err);
      });

      connectionRef.current = connection;

      return () => {
        if (connectionRef.current) {
          connectionRef.current.stop();
          connectionRef.current = null;
        }
      };
    }
  }, [generatedRoomId, route.path, language]);

  // Bind remote stream to remote video element when mounted
  useEffect(() => {
    if (receiverScreen === 'viewing' && remoteStream && remoteVideoRef.current) {
      console.log('Binding remote stream to video element');
      remoteVideoRef.current.srcObject = remoteStream;
      
      // Request autoplay playback and fall back to muted play if blocked by browser autoplay rules
      remoteVideoRef.current.play().catch((err) => {
        console.warn('Autoplay blocked, attempting muted playback fallback', err);
        if (remoteVideoRef.current) {
          remoteVideoRef.current.muted = true;
          remoteVideoRef.current.play().catch((e) => console.error('Muted autoplay failed', e));
        }
      });
    }
  }, [remoteStream, receiverScreen]);

  // Bind local camera stream to sender preview video element when mounted
  useEffect(() => {
    if (senderScreen === 'streaming' && localStream && localVideoRef.current) {
      console.log('Binding local stream to preview element');
      localVideoRef.current.srcObject = localStream;
      
      localVideoRef.current.play().catch((err) => {
        console.error('Local preview play failed', err);
      });
    }
  }, [localStream, senderScreen]);

  // ==========================================
  // Flow A Action: Generate Room ID and Link
  // ==========================================
  /**
   * Generates a random alphanumeric room ID segmented for visual clarity.
   * @returns {string} The generated room ID.
   */
  const generateRoomId = (): string => {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const segment = (): string => 
      Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `${segment()}-${segment()}-${segment()}`;
  };

  /**
   * Triggers room ID generation and moves the Receiver to the sharing page state.
   */
  const handleGenerateLink = async (): Promise<void> => {
    const newRoomId = generateRoomId();
    setGeneratedRoomId(newRoomId);
    setReceiverScreen('ready');
    setFourDigitCode(null);
    setQrCodeDataUrl('');
    setErrorMsg(null);

    try {
      const serverUrl = import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:3000`
        : window.location.origin;

      const response = await fetch(`${serverUrl}/api/register-room`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ roomId: newRoomId })
      });
      const data = await response.json();
      if (data.code) {
        setFourDigitCode(data.code);
      }
    } catch (err) {
      console.error('Failed to register room for 4-digit code:', err);
    }
  };

  /**
   * Handles submission of the 4-digit share code on the home screen.
   */
  const handleCodeSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (enteredCode.length !== 4) return;

    setIsResolvingCode(true);
    setErrorMsg(null);

    try {
      const serverUrl = import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:3000`
        : window.location.origin;

      const response = await fetch(`${serverUrl}/api/resolve-code/${enteredCode}`);
      if (!response.ok) {
        throw new Error('Code not found');
      }

      const data = await response.json();
      if (data.roomId) {
        // Navigate the sender to the stream page
        window.history.pushState({}, '', `/s/${data.roomId}?lang=${language}`);
        setRoute({ path: 'sender', roomId: data.roomId });
      } else {
        setErrorMsg(t.invalidCodeError);
      }
    } catch (err) {
      console.error('Failed to resolve 4-digit code:', err);
      setErrorMsg(t.invalidCodeError);
    } finally {
      setIsResolvingCode(false);
    }
  };

  /**
   * Restricts code entry to numeric digits.
   */
  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const value = e.target.value.replace(/[^0-9]/g, '');
    setEnteredCode(value);
  };

  /**
   * Copies the generated guest access link to the system clipboard.
   * @param {string} link - The full URL link to copy.
   */
  const handleCopyLink = (link: string): void => {
    navigator.clipboard.writeText(link).then(() => {
      showToast(translations[language].copiedToast);
    }).catch((err) => {
      console.error('Failed to copy to clipboard', err);
    });
  };

  // ==========================================
  // Flow B Action: Sender Camera Access and Share
  // ==========================================
  /**
   * Prompts the browser for media permissions and starts WebRTC stream sharing.
   */
  const handleStartSharing = async (): Promise<void> => {
    if (!route.roomId) return;
    setErrorMsg(null);

    try {
      console.log('Requesting camera & microphone stream...');
      let stream: MediaStream;
      
      try {
        // Attempt full audio-video stream first
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user' }, 
          audio: true 
        });
      } catch (err) {
        console.warn('Failed audio-video request, attempting video-only stream', err);
        // Fall back to video only
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user' }, 
          audio: false 
        });
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vDevices = devices.filter(d => d.kind === 'videoinput');
      setVideoDevices(vDevices);
      const activeTrack = stream.getVideoTracks()[0];
      const activeDeviceId = activeTrack.getSettings()?.deviceId;
      let activeDevice = -1;
      if (activeDeviceId) {
        activeDevice = vDevices.findIndex(d => d.deviceId === activeDeviceId);
      }
      if (activeDevice === -1 && activeTrack.label) {
        activeDevice = vDevices.findIndex(d => d.label === activeTrack.label);
      }
      setCurrentDeviceIndex(activeDevice >= 0 ? activeDevice : 0);

      setSenderScreen('streaming');
      setConnectionStatus('connecting');

      // Start WebRTC connection
      const connection = new WebRTCConnection(
        route.roomId,
        'sender',
        () => {}, // Sender is only transmitting, no remote stream hook needed
        (status) => {
          setConnectionStatus(status);
        },
        () => {
          // Triggered when Receiver peer disconnects
          handleStopSharing();
          setSenderScreen('ended');
        }
      );

      await connection.start(stream);
      connectionRef.current = connection;
    } catch (err) {
      console.error('Permission denied or media hardware error:', err);
      setErrorMsg(translations[language].permissionError);
    }
  };

  /**
   * Halts media streams and closes socket/peer network connections.
   */
  const handleStopSharing = (): void => {
    if (connectionRef.current) {
      connectionRef.current.stop();
      connectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    setLocalStream(null);
    setIsMuted(false);

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    setSenderScreen('permission');
    setConnectionStatus('disconnected');
  };

  /**
   * Toggles the audio track's enabled state to mute/unmute the microphone.
   */
  const handleToggleMute = (): void => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        const nextMuteState = !isMuted;
        audioTrack.enabled = !nextMuteState;
        setIsMuted(nextMuteState);
        showToast(nextMuteState ? t.micMutedToast : t.micUnmutedToast);
      } else {
        showToast(t.noMicError);
      }
    }
  };

  /**
   * Switches to the next available camera (e.g. front/back).
   */
  const handleSwitchCamera = async (): Promise<void> => {
    if (videoDevices.length <= 1) return;
    
    const nextIndex = (currentDeviceIndex + 1) % videoDevices.length;
    const nextDevice = videoDevices[nextIndex];
    
    // Stop the active video track first to release camera hardware on mobile devices
    if (localStreamRef.current) {
      const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldVideoTrack) {
        oldVideoTrack.stop();
      }
    }
    
    try {
      console.log(`Requesting camera switch to: ${nextDevice.label || nextDevice.deviceId}`);
      const newVideoStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextDevice.deviceId } }
      });
      
      const newVideoTrack = newVideoStream.getVideoTracks()[0];
      
      if (localStreamRef.current) {
        const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
        if (oldVideoTrack) {
          localStreamRef.current.removeTrack(oldVideoTrack);
        }
        
        localStreamRef.current.addTrack(newVideoTrack);
        
        const updatedStream = new MediaStream([
          newVideoTrack,
          ...localStreamRef.current.getAudioTracks()
        ]);
        
        setLocalStream(updatedStream);
        localStreamRef.current = updatedStream;
        
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = updatedStream;
        }
        
        if (connectionRef.current) {
          await connectionRef.current.replaceVideoTrack(updatedStream);
        }
      }
      
      setCurrentDeviceIndex(nextIndex);
    } catch (err) {
      console.error('Failed to switch camera', err);
      showToast(translations[language].permissionError);
      
      // Fallback: Re-acquire the original camera so they aren't stuck with a blank screen
      try {
        const prevDevice = videoDevices[currentDeviceIndex];
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: prevDevice.deviceId } }
        });
        const fallbackTrack = fallbackStream.getVideoTracks()[0];
        if (localStreamRef.current) {
          localStreamRef.current.addTrack(fallbackTrack);
          const updatedStream = new MediaStream([
            fallbackTrack,
            ...localStreamRef.current.getAudioTracks()
          ]);
          setLocalStream(updatedStream);
          localStreamRef.current = updatedStream;
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = updatedStream;
          }
        }
      } catch (fallbackErr) {
        console.error('Failed fallback to original camera:', fallbackErr);
      }
    }
  };

  /**
   * Resets route state to root Home page.
   */
  const handleNavigateHome = (): void => {
    window.history.pushState({}, '', '/');
    setGeneratedRoomId(null);
    setRemoteStream(null);
    setLocalStream(null);
    setReceiverScreen('home');
    setSenderScreen('permission');
    setErrorMsg(null);
    setFourDigitCode(null);
    setEnteredCode('');
    setIsMuted(false);
    setRoute({ path: 'home' });
  };

  const t: TranslationSet = translations[language];

  // ==========================================
  // RENDER: Sender Flow (Guest Streamer)
  // ==========================================
  if (route.path === 'sender') {
    return (
      <div className="container">
        {senderScreen === 'permission' && (
          <div className="card">
            <Video size={48} className="icon" style={{ color: 'var(--accent)' }} />
            <h1 className="title" id="sender-prompt-title">{t.senderPromptTitle}</h1>
            <p className="subtitle">{t.senderPromptDesc}</p>
            
            {errorMsg && (
              <div style={{ color: 'var(--danger)', fontSize: '14px', display: 'flex', gap: '8px', alignItems: 'center', textAlign: 'center' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{errorMsg}</span>
              </div>
            )}
            
            <button 
              id="start-sharing-btn" 
              className="btn-primary" 
              onClick={handleStartSharing}
            >
              {t.startSharingBtn}
            </button>
          </div>
        )}

        {senderScreen === 'streaming' && (
          <div className="video-container">
            <div className="live-badge">
              <span className="live-dot"></span>
              <span>{t.live}</span>
              {connectionStatus === 'connecting' && (
                <span style={{ fontSize: '10px', opacity: 0.8 }}>({t.connecting})</span>
              )}
            </div>
            
            <video 
              id="local-video" 
              ref={localVideoRef} 
              autoPlay 
              playsInline 
              muted 
              className="fullscreen-video mirrored"
            />
            
            <div className="video-controls-bar">
              {/* Mute Microphone Button */}
              <button 
                id="toggle-mute-btn" 
                className={`control-btn ${isMuted ? 'muted' : ''}`}
                onClick={handleToggleMute}
                aria-label="Toggle mute"
                title={isMuted ? t.micUnmutedToast : t.micMutedToast}
              >
                {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
              </button>

              {/* Switch Camera Button (clearly visible) */}
              <button 
                id="switch-camera-btn" 
                className="control-btn active"
                onClick={handleSwitchCamera}
                disabled={videoDevices.length <= 1}
                style={{ opacity: videoDevices.length <= 1 ? 0.5 : 1, cursor: videoDevices.length <= 1 ? 'not-allowed' : 'pointer' }}
                aria-label="Switch camera"
                title={t.switchCameraBtn}
              >
                <RefreshCcw size={20} />
              </button>

              {/* Stop Sharing Button */}
              <button 
                id="stop-sharing-btn" 
                className="control-btn danger" 
                onClick={handleStopSharing}
                aria-label="Stop sharing"
                title={t.stopBtn}
              >
                <PhoneOff size={20} />
              </button>
            </div>
          </div>
        )}

        {senderScreen === 'ended' && (
          <div className="card">
            <Video size={48} className="icon" style={{ color: 'var(--text-secondary)' }} />
            <h1 className="title">{t.endedTitle}</h1>
            <p className="subtitle">{t.endedDesc}</p>
            <button 
              id="sender-home-btn" 
              className="btn-primary" 
              onClick={handleNavigateHome}
            >
              {t.backHomeBtn}
            </button>
          </div>
        )}

        {senderScreen === 'full' && (
          <div className="card">
            <AlertCircle size={48} className="icon" style={{ color: 'var(--danger)' }} />
            <h1 className="title">{t.roomFullTitle}</h1>
            <p className="subtitle">{t.roomFullDesc}</p>
            <button 
              className="btn-primary" 
              onClick={handleNavigateHome}
            >
              {t.backHomeBtn}
            </button>
          </div>
        )}

        {senderScreen === 'expired' && (
          <div className="card">
            <AlertCircle size={48} className="icon" style={{ color: 'var(--danger)' }} />
            <h1 className="title">{t.linkExpiredTitle}</h1>
            <p className="subtitle">{t.linkExpiredDesc}</p>
            <button 
              className="btn-primary" 
              onClick={handleNavigateHome}
            >
              {t.backHomeBtn}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // RENDER: Receiver Flow (Generate Link / View Stream)
  // ==========================================
  return (
    <div className="container">
      {receiverScreen === 'home' && (
        <div className="card">
          <Tv size={48} className="icon" style={{ color: 'var(--accent)' }} />
          <h1 className="title" id="app-title">{t.title}</h1>
          <p className="subtitle">{t.description}</p>
          
          {/* Language Selector switch */}
          <div className="lang-selector">
            <button 
              id="lang-en-btn"
              className={`lang-btn ${language === 'en' ? 'active' : ''}`} 
              onClick={() => setLanguage('en')}
            >
              [EN]
            </button>
            <button 
              id="lang-fr-btn"
              className={`lang-btn ${language === 'fr' ? 'active' : ''}`} 
              onClick={() => setLanguage('fr')}
            >
              [FR]
            </button>
          </div>

          <button 
            id="generate-link-btn" 
            className="btn-primary" 
            onClick={handleGenerateLink}
          >
            <Globe size={18} />
            {t.generateBtn}
          </button>

          <div className="divider">
            <span>{t.orSeparator}</span>
          </div>

          <div className="code-entry-section">
            <h2 className="section-title">{t.enterCodeTitle}</h2>
            <form onSubmit={handleCodeSubmit} className="code-form">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={enteredCode}
                onChange={handleCodeChange}
                placeholder="0000"
                className="code-input"
              />

              {errorMsg && (
                <div style={{ color: 'var(--danger)', fontSize: '13px', display: 'flex', gap: '6px', alignItems: 'center', textAlign: 'center', marginTop: '-4px' }}>
                  <AlertCircle size={14} style={{ flexShrink: 0 }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={enteredCode.length !== 4 || isResolvingCode}
                className="btn-primary"
                style={{ marginTop: '4px' }}
              >
                {isResolvingCode ? t.connecting : t.shareCameraBtn}
              </button>
            </form>
          </div>
        </div>
      )}

      {receiverScreen === 'ready' && (
        <div className="card" style={{ gap: '20px' }}>
          <Globe size={48} className="icon" style={{ color: 'var(--accent)', marginBottom: '8px' }} />
          <h1 className="title">{t.linkReadyTitle}</h1>
          <p className="subtitle" style={{ marginBottom: '8px' }}>{t.linkReadyDesc}</p>
          
          <div className="link-box">
            <span className="link-text" id="share-link-text">{shareUrl}</span>
            <button 
              id="copy-link-btn" 
              className="copy-icon-btn" 
              onClick={() => handleCopyLink(shareUrl)}
              aria-label="Copy copy link"
            >
              <Copy size={18} />
            </button>
          </div>

          {/* 4-Digit Code Display */}
          <div className="code-display-box">
            <span className="code-display-label">{t.fourDigitCodeLabel}</span>
            <div className="digit-container">
              {fourDigitCode ? (
                fourDigitCode.split('').map((char, index) => (
                  <span key={index} className="digit-box" style={{ animationDelay: `${index * 50}ms` }}>
                    {char}
                  </span>
                ))
              ) : (
                <span className="spinner" style={{ margin: '12px' }}></span>
              )}
            </div>
          </div>

          {/* QR Code Container */}
          <div className="qr-code-box">
            {qrCodeDataUrl ? (
              <img src={qrCodeDataUrl} alt="QR Code" className="qr-code-img" />
            ) : (
              <span className="spinner"></span>
            )}
            <span className="qr-code-help">{t.scanQrCodeDesc}</span>
          </div>

          <div className="status-container" style={{ margin: '8px 0' }}>
            <span className="spinner"></span>
            <span id="waiting-status">{t.waitingForConnection}</span>
          </div>

          <button 
            id="receiver-home-btn" 
            className="btn-primary" 
            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border)', boxShadow: 'none' }}
            onClick={handleNavigateHome}
          >
            {t.backHomeBtn}
          </button>
        </div>
      )}

      {receiverScreen === 'viewing' && (
        <div className="video-container">
          <div className="live-badge">
            <span className="live-dot"></span>
            <span>{t.live}</span>
          </div>
          
          <video 
            id="remote-video" 
            ref={remoteVideoRef} 
            autoPlay 
            playsInline 
            className="fullscreen-video"
          />
          
          <div className="video-controls-bar">
            {/* Disconnect stream button */}
            <button 
              id="disconnect-stream-btn" 
              className="control-btn danger" 
              onClick={handleNavigateHome}
              aria-label="Disconnect stream"
              title={t.stopBtn}
            >
              <PhoneOff size={20} />
            </button>
          </div>
        </div>
      )}

      {receiverScreen === 'ended' && (
        <div className="card">
          <Video size={48} className="icon" style={{ color: 'var(--text-secondary)' }} />
          <h1 className="title">{t.endedTitle}</h1>
          <p className="subtitle">{t.endedDesc}</p>
          <button 
            id="receiver-home-btn" 
            className="btn-primary" 
            onClick={handleNavigateHome}
          >
            {t.backHomeBtn}
          </button>
        </div>
      )}

      {/* Toast popup */}
      {toast && (
        <div className="toast" id="toast-message">
          {toast}
        </div>
      )}
    </div>
  );
}
