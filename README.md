# InstantCam Share

An ultra-minimalist, progressive web application (PWA) for frictionless peer-to-peer camera sharing. 

Generate a link, send it to a guest, and instantly view their camera stream. No sign-ups, no accounts, and no app installations required.

## ✨ Features

* **Zero Friction**: Start sharing a camera feed with just two clicks. No registration or complex forms.
* **P2P WebRTC Streaming**: Direct peer-to-peer connection ensures low latency and high privacy. Video streams are never routed through or saved on the server.
* **Instant Translation (EN/FR)**: The receiver can choose the target language before generating the link. The guest's interface will automatically adapt to the selected language.
* **Progressive Web App (PWA)**: Fully installable on mobile and desktop devices.
* **Minimalist UI/UX**: Clean, luminous design with glassmorphism effects, micro-animations, and a responsive layout.
* **Auto-Fallback**: Intelligently handles camera/microphone permissions. If a microphone is unavailable, it seamlessly falls back to a video-only stream.

## 🏗️ Architecture & Stack

The application is built as a monorepo for maximum simplicity:

* **Frontend**: React 19, TypeScript, Vite.
* **Backend**: Node.js, Express, Socket.io (used exclusively as a WebRTC signaling relay).
* **Styling**: Pure vanilla CSS with custom CSS variables (no heavy frameworks).
* **Network**: Standard browser `RTCPeerConnection` configured with public Google STUN servers.

## 🚀 How It Works

1. **The Receiver (Host)** opens the app, selects a language (EN/FR), and clicks "Generate Share Link".
2. A unique room link is generated (e.g., `https://yourdomain.com/s/abc-def-ghi?lang=fr`).
3. The Receiver sends this link to the **Sender (Guest)**.
4. The Sender opens the link, clicks "Start Sharing", and grants browser camera/microphone permissions.
5. The Socket.io backend relays WebRTC signaling data (SDP offers/answers and ICE candidates) between the two peers.
6. A direct P2P connection is established, and the live video stream appears instantly on the Receiver's screen.

## 🛠️ Installation & Setup

### Prerequisites
* [Node.js](https://nodejs.org/) (v18 or newer recommended)
* npm

### 1. Clone and Install
Clone the repository and install the dependencies for both the client and the server:
```bash
git clone <your-repo-url>
cd instantcam-share
npm install
```

### 2. Development Mode
Run both the Vite frontend development server and the Node.js signaling backend concurrently:
```bash
npm run dev
```
* **Frontend**: `http://localhost:5173`
* **Backend**: `http://localhost:3000`

### 3. Production Build
Compile the TypeScript and build the React frontend for production:
```bash
npm run build
```

### 4. Production Start
Run the unified Node.js server. In production mode, Express serves the static React build alongside the Socket.io signaling service on a single port.
```bash
npm run start
```
* The application will be available at `http://localhost:3000` (or the port defined in your `PORT` environment variable).

## 🔒 Security Note (HTTPS Required)
WebRTC requires a secure context to access media devices (camera and microphone). While `localhost` is treated as secure during development, **you must deploy this application over HTTPS** in a production environment. If served over HTTP, browsers will block the `getUserMedia` requests.

## 📝 License
MIT License
