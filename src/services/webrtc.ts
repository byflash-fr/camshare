import { io, Socket } from 'socket.io-client';

/**
 * Interface representing a peer client in the signaling room.
 */
export interface SignalingPeer {
  role: 'sender' | 'receiver';
  id: string;
}

/**
 * Interface representing the server response after joining a room.
 */
export interface JoinResponse {
  clients: SignalingPeer[];
}

/**
 * Interface representing signaling data payloads exchanged during negotiation.
 */
export interface SignalingPayload {
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

/**
 * Class representing a WebRTC connection manager for camera stream sharing.
 */
export class WebRTCConnection {
  private roomId: string;
  private role: 'sender' | 'receiver';
  private socket: Socket | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  
  private onStream: (stream: MediaStream) => void;
  private onStatusChange: (status: 'disconnected' | 'connecting' | 'connected' | 'ended') => void;
  private onPeerDisconnect: () => void;

  /**
   * Constructs the WebRTC connection manager.
   * @param {string} roomId - The unique connection room ID.
   * @param {'sender' | 'receiver'} role - The role of this client in the room.
   * @param {Function} onStream - Callback triggered when remote video stream is received.
   * @param {Function} onStatusChange - Callback triggered when the connection status changes.
   * @param {Function} onPeerDisconnect - Callback triggered when the remote peer disconnects.
   */
  constructor(
    roomId: string,
    role: 'sender' | 'receiver',
    onStream: (stream: MediaStream) => void,
    onStatusChange: (status: 'disconnected' | 'connecting' | 'connected' | 'ended') => void,
    onPeerDisconnect: () => void
  ) {
    this.roomId = roomId;
    this.role = role;
    this.onStream = onStream;
    this.onStatusChange = onStatusChange;
    this.onPeerDisconnect = onPeerDisconnect;
  }

  /**
   * Initializes the signaling connection and sets up the WebRTC peer connection.
   * @param {MediaStream} [localStream] - The local camera stream (required for the sender).
   * @returns {Promise<void>} Resolves when connection initialization is complete.
   */
  public async start(localStream?: MediaStream): Promise<void> {
    if (this.role === 'sender' && !localStream) {
      throw new Error('Local stream is required for the sender role');
    }

    if (localStream) {
      this.localStream = localStream;
    }

    // Determine signaling server URL based on the environment
    const serverUrl = import.meta.env.DEV
      ? `${window.location.protocol}//${window.location.hostname}:3000`
      : window.location.origin;

    this.socket = io(serverUrl);
    
    // Initialize standard peer connection with Google public STUN servers
    const rtcConfig: RTCConfiguration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' }
      ]
    };

    this.peerConnection = new RTCPeerConnection(rtcConfig);
    this.setupPeerConnectionListeners();

    // Register signaling listeners
    this.setupSignalingListeners();

    // Join room and handle response containing list of existing peers
    this.socket.emit('join-room', { roomId: this.roomId, role: this.role }, (response: JoinResponse) => {
      console.log('Room joined successfully', response);
      
      // If we are the receiver and a sender is already in the room, initiate the offer
      const senderExists = response.clients.some((client) => client.role === 'sender');
      if (this.role === 'receiver' && senderExists) {
        this.initiateOffer();
      }
    });
  }

  /**
   * Stops the peer connection, closes media tracks, and disconnects from the signaling server.
   */
  public stop(): void {
    this.onStatusChange('ended');

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }
  }

  /**
   * Replaces the currently sending video track with a new one.
   * @param {MediaStream} newStream - The new media stream containing the replacement video track.
   * @returns {Promise<void>}
   */
  public async replaceVideoTrack(newStream: MediaStream): Promise<void> {
    if (!this.peerConnection || this.role !== 'sender') return;
    
    const newVideoTrack = newStream.getVideoTracks()[0];
    const senders = this.peerConnection.getSenders();
    const videoSender = senders.find(sender => sender.track?.kind === 'video');
    
    if (videoSender && newVideoTrack) {
      await videoSender.replaceTrack(newVideoTrack);
    }
  }

  /**
   * Configures WebRTC Peer Connection listeners for ICE candidates and connection states.
   * @private
   */
  private setupPeerConnectionListeners(): void {
    if (!this.peerConnection) return;

    // Send local ICE candidates to the remote peer
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.socket) {
        this.socket.emit('signal', {
          roomId: this.roomId,
          signalData: { candidate: event.candidate }
        });
      }
    };

    // Listen for connection state changes to update the UI
    this.peerConnection.onconnectionstatechange = () => {
      if (!this.peerConnection) return;
      const state = this.peerConnection.connectionState;
      console.log(`WebRTC Connection State: ${state}`);

      switch (state) {
        case 'connected':
          this.onStatusChange('connected');
          break;
        case 'connecting':
          this.onStatusChange('connecting');
          break;
        case 'disconnected':
        case 'failed':
          this.onStatusChange('disconnected');
          break;
        case 'closed':
          this.onStatusChange('ended');
          break;
      }
    };

    // Attach local camera tracks to the connection (Sender only)
    if (this.role === 'sender' && this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        if (this.peerConnection && this.localStream) {
          this.peerConnection.addTrack(track, this.localStream);
        }
      });
    }

    // Capture incoming video stream tracks (Receiver only)
    if (this.role === 'receiver') {
      this.peerConnection.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          this.onStream(event.streams[0]);
        }
      };
    }
  }

  /**
   * Registers listeners on the signaling socket for incoming offers, answers, and candidates.
   * @private
   */
  private setupSignalingListeners(): void {
    if (!this.socket) return;

    // Handle peer joined events
    this.socket.on('peer-joined', ({ role }: SignalingPeer) => {
      console.log(`Peer joined: ${role}`);
      
      // If we are the receiver and the sender joins, we initiate the offer
      if (this.role === 'receiver' && role === 'sender') {
        this.initiateOffer();
      }
    });

    // Handle incoming WebRTC signals
    this.socket.on('signal', async (signalData: SignalingPayload) => {
      if (!this.peerConnection) return;

      try {
        if (signalData.sdp) {
          const sdp = signalData.sdp;
          console.log(`Received remote SDP of type: ${sdp.type}`);
          
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));

          if (sdp.type === 'offer' && this.role === 'sender') {
            const answer = await this.peerConnection.createAnswer();
            await this.peerConnection.setLocalDescription(answer);
            
            if (this.socket) {
              this.socket.emit('signal', {
                roomId: this.roomId,
                signalData: { sdp: answer }
              });
            }
          }
        }

        if (signalData.candidate) {
          console.log('Received remote ICE Candidate');
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(signalData.candidate));
        }
      } catch (error) {
        console.error('Error handling remote signal:', error);
      }
    });

    // Handle peer disconnected events
    this.socket.on('peer-disconnected', ({ role }: SignalingPeer) => {
      console.log(`Peer disconnected: ${role}`);
      this.onPeerDisconnect();
    });
  }

  /**
   * Generates and transmits a WebRTC SDP offer to initiate the peer-to-peer connection.
   * @private
   */
  private async initiateOffer(): Promise<void> {
    if (!this.peerConnection || !this.socket) return;

    try {
      console.log('Receiver initiating WebRTC SDP offer...');
      
      // For Receiver, configure a transceiver to receive video and audio
      if (this.peerConnection.getTransceivers().length === 0) {
        this.peerConnection.addTransceiver('video', { direction: 'recvonly' });
        this.peerConnection.addTransceiver('audio', { direction: 'recvonly' });
      }

      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);

      this.socket.emit('signal', {
        roomId: this.roomId,
        signalData: { sdp: offer }
      });
      
      this.onStatusChange('connecting');
    } catch (error) {
      console.error('Failed to initiate SDP offer:', error);
    }
  }
}
