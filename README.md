<div align="center">

# 🛡️ Secure Remote Workspace

**Cross-Platform Secure Collaboration & Remote Control Suite**  
*(Electron Desktop • Web • Android APK)*

![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-WebSocket-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-P2P%20UDP-333333?style=for-the-badge&logo=webrtc&logoColor=white)
![Capacitor](https://img.shields.io/badge/Android-Capacitor%206-3DDC84?style=for-the-badge&logo=android&logoColor=white)

</div>

---

## 📌 Overview

**Secure Remote Workspace** is a multi-platform enterprise collaboration and remote control system built on a **Hybrid Network Architecture (Client–Server + Peer-to-Peer WebRTC)** with **Cloudflare Tunnel TLS 1.3** and **Zero-Trust Security (JWT + 2FA TOTP + RBAC)**.

Key Network Programming highlights:
- Ultra-low-latency audio/video streaming (**WebRTC UDP / DTLS-SRTP**).
- Seamless NAT & 4G CGNAT traversal (**ICE/STUN/TURN + WSS Binary Media Relay**).
- Full-duplex real-time communication (**WebSocket / Socket.IO**) for Chat, Kanban, Calendar, and **Zero-Trust SSH WebTerminal**.
- Zero-cost global reachability from a LAN host without static IP or router port-forwarding (**Cloudflare Outbound TLS 1.3 Tunnel**).

---

## 🎬 Animated Feature Flows

### 1. Hybrid Network Architecture (Client–Server + P2P WebRTC + Cloudflare TLS 1.3)
> Combines **HTTPS/WSS (TCP)** for 100% reliable state sync, **WebRTC P2P (UDP)** for `< 40ms` media streaming, and **3-tier auto-failover** (LAN → Cloudflare Tunnel → Backup Tunnel).

![Hybrid Network Architecture](docs/assets/anim_architecture.gif)

---

### 2. 1-on-1 Video Call: `[ Wi-Fi | 4G ]` Switcher & Android Background Calls
> - **`Wi-Fi` Mode (Default)**: Direct **WebRTC P2P (UDP)** (~35–60ms) with live Front/Back camera hot-swap (`sender.replaceTrack()`), PiP / 50-50 split view, and a draggable **Floating Call Bubble**.
> - **`4G` Mode**: Instant **WSS Binary Media Relay (16kHz PCM16 + 12 FPS `volatile` JPEG)** over TCP/TLS port `443` — guarantees 100% live audio and video across strict 4G/5G CGNAT.
> - **Android Background Call**: `OngoingCallForegroundService` (`microphone`) + `PARTIAL_WAKE_LOCK` + `WIFI_MODE_FULL_HIGH_PERF` keeps calls active even after exiting the app.

![Video Call Wi-Fi and 4G](docs/assets/anim_videocall_4g.gif)

---

### 3. UltraViewer Pro — Remote Control (`PC ↔ PC` & `Phone ↔ Phone`)
> Real-time screen sharing over **WebRTC UDP** with **60Hz** mouse, keyboard, and touch injection via **UDP `RTCDataChannel`** (`ordered: false, maxRetransmits: 0`) plus **ACK Backpressure** congestion control.

![UltraViewer Pro](docs/assets/anim_ultraviewer.gif)

---

### 4. Realtime Suite: Socket.IO • Zero-Trust SSH • Face ID Edge AI • Office AI & 6 Languages
> - **Socket.IO Routing**: **Broadcast** (`io.emit`), **Multicast** (`io.to(roomId)`), and **Unicast** (`io.to(socketId)`).
> - **Zero-Trust SSH WebTerminal**: Full-duplex remote shell over WSS with no open Port 22, **Regex Command Firewall**, and **Live Audit Logs**.
> - **68-Point Face ID (Edge AI)**: Runs facial matching on-device and sends `< 2 KB` JSON payloads (saving `> 95%` bandwidth).
> - **Office AI & 6 Languages**: Native `.docx` / `.xlsx` / `.pptx` editor + instant 6-language switcher (`🇻🇳 VI • 🇬🇧 EN • 🇩🇪 DE • 🇨🇳 ZH • 🇯🇵 JA • 🇰🇷 KO`) synced with AI & TTS.

![Realtime Suite](docs/assets/anim_realtime_suite.gif)

---

## 💻 Installation Guide (Linux & Windows)

### Prerequisites
- **Node.js**: `v20.x LTS` or higher.
- **Git**: to clone the repository.

---

### 🐧 1. Linux (Ubuntu / Debian / Arch)

#### Step 1: Install System Dependencies & Node.js
```bash
# Ubuntu / Debian
sudo apt update
sudo apt install -y git curl build-essential python3 xdotool

# Install Node.js 20 LTS (via NodeSource)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verify versions
node -v && npm -v
```
> *Note: `xdotool` enables remote mouse/keyboard input injection for UltraViewer on Linux.*

#### Step 2: Clone & Install Packages
```bash
git clone https://github.com/phanleon/Gr_2.git
cd Gr_2
npm install
```

#### Step 3: Run on Linux
```bash
# Development mode (Vite + Backend Server + Electron)
npm run dev

# Production build & start
npm run build
npm run start
```

#### Step 4: Package Linux Installers (`.AppImage` / `.deb`)
```bash
npm run build
npx electron-builder --config electron-builder.client.json --linux
npx electron-builder --config electron-builder.server.json --linux
```

---

### 🪟 2. Windows (Windows 10 / 11)

#### Step 1: Install Prerequisites
1. Download and install **Node.js 20 LTS** from https://nodejs.org/ *(check **"Automatically install the necessary tools"** if native compilation for `better-sqlite3` is needed)*.
2. Download and install **Git for Windows** from https://git-scm.com/download/win.
3. Open **PowerShell** or **CMD** and verify:
```powershell
node -v
npm -v
git --version
```

#### Step 2: Clone & Install Packages
```powershell
git clone https://github.com/phanleon/Gr_2.git
cd Gr_2
npm install
```

#### Step 3: Run on Windows
```powershell
# Development mode (Web + Server + Electron)
npm run dev

# Production build & start
npm run build
npm run start
```

#### Step 4: Package Windows Executables (`.exe` Portable / `.zip`)
```powershell
npm run build
npx electron-builder --config electron-builder.client.json --win
npx electron-builder --config electron-builder.server.json --win
```
> Built packages are output to `dist-release/`.

---

### 📱 (Optional) Build Android APK (Capacitor 6)
Requires **JDK 17** and **Android SDK**:
```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleRelease
```

---

## ⚙️ Environment Variables (`.env` — Optional)

Create a `.env` file in the project root if you want custom Cloud AI keys or a dedicated TURN server *(never commit `.env` to Git)*:

```env
PORT=8080
JWT_SECRET=replace_with_your_secret_key

# Optional: Cloud AI (falls back to built-in NLP/Pollinations if omitted)
GEMINI_API_KEY=
GROQ_API_KEY=

# Optional: Dedicated TURN server (built-in 4G WSS Media Relay works out of the box)
TURN_URL=
TURN_USERNAME=
TURN_CREDENTIAL=
```

---

## 📁 Project Structure

```text
Gr_2/
├── src/                      # React 18 + TypeScript + Tailwind frontend
│   ├── components/           # VideoCallGrid, UltraViewer, Office, SSH, Kanban, Calendar...
│   ├── context/              # AuthContext, SocketContext, ThemeContext, LanguageContext
│   ├── i18n/                 # 6-language localization (VI, EN, DE, ZH, JA, KO)
│   └── utils/                # wssMediaRelay, audioNoiseReducer, officeExporters, mochiVoiceEngine...
├── server/                   # Node.js + Express + Socket.IO + SQLite backend
│   ├── controllers/          # REST API controllers (Auth, Rooms, AI, Attendance, Tasks, 2FA...)
│   ├── sockets/              # chatSocket, signalingSocket (WebRTC + WSS Relay), sshSocket
│   └── db/                   # SQLite schema & queries
├── electron/                 # Electron main process, preload, Cloudflare Tunnel Watchdog
├── android/                  # Capacitor 6 Android project (ForegroundService, MediaProjection...)
└── docs/assets/              # Animated GIFs illustrating system architecture & workflows
```

---

## 👥 Authors
- **Vietnam Aviation Academy** — Faculty of Information Technology — **Network Programming**
- **Group 02**: Phan Minh Nhut • Tran Minh Khoa
