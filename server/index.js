import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';

/**
 * File and directory path helpers for ES modules compatibility in Node.js.
 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Interface representing a client signaling payload.
 */
// NOTE: Since Node.js runs JS, we document the data structure in docstrings.
/**
 * @typedef {Object} SignalingPayload
 * @property {string} roomId - The unique identifier of the connection room.
 * @property {Object} signalData - The WebRTC session description or ICE candidate data.
 */

/**
 * @typedef {Object} JoinPayload
 * @property {string} roomId - The unique identifier of the connection room.
 * @property {'sender' | 'receiver'} role - The connection role of the client.
 */

/**
 * Express application instance.
 */
const app = express();
app.use(cors());
app.use(express.json());

// In-memory mappings for 4-digit codes
const codeToRoomId = new Map();
const roomIdToCode = new Map();

/**
 * HTTP server wrapper for Express and Socket.io.
 */
const httpServer = createServer(app);

/**
 * Socket.io server instance configured with CORS support for local development.
 */
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Serve static files from the built client directory
const clientBuildPath = path.join(process.cwd(), 'dist');
app.use(express.static(clientBuildPath));

// Fallback all route requests to index.html to support client-side routing
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return next();
  }
  res.sendFile(path.join(clientBuildPath, 'index.html'));
});

// API endpoint to check room status
app.get('/api/room-status/:roomId', (req, res) => {
  const roomId = req.params.roomId;
  const room = io.sockets.adapter.rooms.get(roomId);
  
  if (!room || room.size === 0) {
    return res.json({ exists: false, isShared: false });
  }
  
  let hasReceiver = false;
  let hasSender = false;
  
  for (const socketId of room) {
    const clientSocket = io.sockets.sockets.get(socketId);
    if (clientSocket) {
      if (clientSocket.role === 'receiver') {
        hasReceiver = true;
      } else if (clientSocket.role === 'sender') {
        hasSender = true;
      }
    }
  }
  
  res.json({ 
    exists: hasReceiver, 
    isShared: hasSender 
  });
});

// API endpoint to register a room and generate a 4-digit code
app.post('/api/register-room', (req, res) => {
  const { roomId } = req.body;
  if (!roomId) {
    return res.status(400).json({ error: 'Missing roomId' });
  }

  // Clean up any old code associated with this roomId
  const oldCode = roomIdToCode.get(roomId);
  if (oldCode) {
    codeToRoomId.delete(oldCode);
  }

  // Generate a unique 4-digit code (tries up to 100 times to resolve collisions)
  let code;
  let attempts = 0;
  do {
    code = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    attempts++;
  } while (codeToRoomId.has(code) && attempts < 100);

  codeToRoomId.set(code, roomId);
  roomIdToCode.set(roomId, code);
  
  console.log(`Generated code ${code} for room ${roomId}`);
  res.json({ code });
});

// API endpoint to resolve a 4-digit code to its roomId
app.get('/api/resolve-code/:code', (req, res) => {
  const code = req.params.code;
  const roomId = codeToRoomId.get(code);
  if (roomId) {
    res.json({ roomId });
  } else {
    res.status(404).json({ error: 'Code not found or expired' });
  }
});

// Configure Socket.io connection handlers
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  /**
   * Handles room joining requests from clients.
   * @param {JoinPayload} payload - The roomId and client role.
   * @param {Function} [callback] - Socket.io acknowledgment callback to return existing room clients.
   */
  socket.on('join-room', ({ roomId, role }, callback) => {
    socket.join(roomId);
    
    // Attach room and role metadata directly to the socket instance for cleanup reference
    socket.roomId = roomId;
    socket.role = role;
    
    console.log(`Socket ${socket.id} joined room ${roomId} as ${role}`);
    
    // Broadcast to the other client in the room that a peer has joined
    socket.to(roomId).emit('peer-joined', { role, socketId: socket.id });

    // Send back existing client roles in the room for precise WebRTC handshake coordination
    if (typeof callback === 'function') {
      const clients = [];
      const room = io.sockets.adapter.rooms.get(roomId);
      if (room) {
        for (const socketId of room) {
          if (socketId !== socket.id) {
            const clientSocket = io.sockets.sockets.get(socketId);
            if (clientSocket && clientSocket.role) {
              clients.push({
                role: clientSocket.role,
                id: clientSocket.id
              });
            }
          }
        }
      }
      callback({ clients });
    }
  });

  /**
   * Relays WebRTC signaling data (offer, answer, ICE candidates) to room peers.
   * @param {SignalingPayload} payload - The target room and signaling data.
   */
  socket.on('signal', ({ roomId, signalData }) => {
    // Broadcast the WebRTC signaling data to everyone else in the room
    socket.to(roomId).emit('signal', signalData);
  });

  /**
   * Handles socket disconnections and cleans up room state.
   */
  socket.on('disconnect', () => {
    if (socket.roomId) {
      console.log(`Socket ${socket.id} (${socket.role}) disconnected from room ${socket.roomId}`);
      
      // Notify the remaining peer in the room about the disconnection
      socket.to(socket.roomId).emit('peer-disconnected', { 
        role: socket.role, 
        socketId: socket.id 
      });

      // Wait 5 seconds and check if the room is empty to cleanup code
      setTimeout(() => {
        const room = io.sockets.adapter.rooms.get(socket.roomId);
        if (!room || room.size === 0) {
          const code = roomIdToCode.get(socket.roomId);
          if (code) {
            codeToRoomId.delete(code);
            roomIdToCode.delete(socket.roomId);
            console.log(`Cleaned up 4-digit code mapping for empty room: ${socket.roomId}`);
          }
        }
      }, 5000);
    }
  });
});

/**
 * The port number the server will listen on.
 * Defaults to 3000 if not specified in environmental variables.
 * @type {number|string}
 */
const PORT = process.env.PORT || 3000;

// Start the HTTP server
httpServer.listen(PORT, () => {
  console.log(`InstantCam Server running on port ${PORT}`);
});
