<div align="center">

# 🛡️ Secure Remote Workspace

**Không gian làm việc & Điều khiển từ xa bảo mật đa nền tảng**  
*(Desktop Electron • Web • Android APK)*

![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-Desktop-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-WebSocket-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-P2P%20UDP-333333?style=for-the-badge&logo=webrtc&logoColor=white)
![Capacitor](https://img.shields.io/badge/Android-Capacitor%206-3DDC84?style=for-the-badge&logo=android&logoColor=white)

</div>

---

## 📌 Giới thiệu

**Secure Remote Workspace** là hệ thống cộng tác và điều khiển thiết bị từ xa áp dụng kiến trúc mạng **Hybrid (Client–Server + Peer-to-Peer WebRTC)** kết hợp **Cloudflare Tunnel TLS 1.3** và bảo mật **Zero-Trust (JWT + 2FA TOTP + RBAC)**.

Hệ thống giải quyết trọn vẹn các bài toán cốt lõi của **Lập trình Mạng**:
- Truyền hình ảnh/âm thanh độ trễ siêu thấp (**WebRTC UDP/SRTP**).
- Vượt tường lửa NAT & mạng 4G CGNAT (**ICE/STUN/TURN + WSS Binary Media Relay**).
- Giao tiếp song công toàn phần (**WebSocket Full-Duplex**) cho Chat, Kanban, Lịch, và **Zero-Trust SSH WebTerminal**.
- Đưa máy chủ nội bộ ra Internet an toàn với chi phí `$0` không cần mở port router (**Cloudflare Outbound TLS 1.3 Tunnel**).

---

## 🎬 Hoạt Ảnh Mô Tả Luồng Hoạt Động Các Chức Năng Nổi Bật

### 1. Kiến trúc mạng Hybrid (Client–Server + P2P WebRTC + Cloudflare TLS 1.3)
> Kết hợp **HTTPS/WSS (TCP)** cho dữ liệu toàn vẹn 100%, **WebRTC P2P (UDP)** cho độ trễ `< 40ms` và **Cloudflare Tunnel** tự động chuyển mạch 3 tầng (LAN → Cloudflare → Dự phòng).

![Kiến trúc mạng Hybrid](docs/assets/anim_architecture.gif)

---

### 2. Video Call 1-1 & Chuyển mạch thông minh `[ Wi-Fi | 4G ]` + Chạy nền Android
> - **Nút `Wi-Fi` (Mặc định)**: Ưu tiên kết nối thẳng **WebRTC P2P (UDP)** (~35–60ms), hỗ trợ đổi Camera Trước/Sau nóng (`sender.replaceTrack()`), bố cục PiP / Chia đôi 50-50, và thu nhỏ thành **Bong bóng gọi nổi**.
> - **Nút `4G`**: Khi gọi qua mạng 4G/5G CGNAT, bật ngay **WSS Binary Media Relay (PCM16 16kHz + JPEG 12 FPS `volatile`)** đi xuyên cổng `443` đảm bảo 100% có hình & tiếng cả 2 bên.
> - **Chạy nền trên Android**: `OngoingCallForegroundService` (`microphone`) + `PARTIAL_WAKE_LOCK` + `WIFI_MODE_FULL_HIGH_PERF` giữ cuộc gọi sống khi thoát ứng dụng.

![Video Call Wi-Fi và 4G](docs/assets/anim_videocall_4g.gif)

---

### 3. UltraViewer Pro — Điều khiển thiết bị từ xa (`PC ↔ PC` & `Phone ↔ Phone`)
> Chia sẻ màn hình thời gian thực qua **WebRTC UDP** và gửi thao tác chuột/phím/chạm ở tần số **60Hz** qua **UDP `RTCDataChannel`** (`ordered: false, maxRetransmits: 0`) kèm **ACK Backpressure** chống nghẽn mạng.

![UltraViewer Pro](docs/assets/anim_ultraviewer.gif)

---

### 4. Hệ sinh thái Realtime: Socket.IO • Zero-Trust SSH • Face ID Edge AI • Office AI & 6 Ngôn ngữ
> - **Socket.IO**: Định tuyến **Broadcast** (`io.emit`), **Multicast** (`io.to(roomId)`), **Unicast** (`io.to(socketId)`).
> - **Zero-Trust SSH WebTerminal**: Dòng lệnh song công qua WSS không cần mở Port 22, tích hợp **Regex Command Firewall** & **Live Audit Logs**.
> - **Face ID 68 điểm (Edge AI)**: Xử lý so khớp khuôn mặt ngay tại Client, chỉ gửi JSON `< 2 KB` (tiết kiệm `> 95%` băng thông).
> - **Office AI & 6 Ngôn ngữ**: Soạn thảo Word (`.docx`), Excel (`.xlsx`), PowerPoint (`.pptx`) trực tiếp + chuyển đổi tức thì **6 ngôn ngữ** (`🇻🇳 VI • 🇬🇧 EN • 🇩🇪 DE • 🇨🇳 ZH • 🇯🇵 JA • 🇰🇷 KO`) đồng bộ AI & giọng đọc TTS.

![Hệ sinh thái Realtime](docs/assets/anim_realtime_suite.gif)

---

## 💻 Hướng Dẫn Cài Đặt Chi Tiết Trên 2 Hệ Điều Hành

### Yêu cầu chung
- **Node.js**: phiên bản `v20.x LTS` trở lên (khuyên dùng `v20` hoặc `v22`).
- **Git**: để clone mã nguồn.

---

### 🐧 1. Cài đặt trên Linux (Ubuntu / Debian / Arch)

#### Bước 1: Cài đặt công cụ hệ thống & Node.js
```bash
# Trên Ubuntu / Debian
sudo apt update
sudo apt install -y git curl build-essential python3 xdotool

# Cài Node.js 20 LTS (qua NodeSource)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Kiểm tra phiên bản
node -v && npm -v
```
> *Ghi chú: `xdotool` giúp hỗ trợ giả lập chuột/bàn phím cho chức năng UltraViewer trên Linux.*

#### Bước 2: Clone mã nguồn & Cài đặt thư viện
```bash
git clone https://github.com/phanleon/Gr_2.git
cd Gr_2
npm install
```

#### Bước 3: Chạy ứng dụng trên Linux
```bash
# Cách 1: Chạy chế độ phát triển (Vite + Backend Server + Electron)
npm run dev

# Cách 2: Build & chạy bản Production
npm run build
npm run start
```

#### Bước 4: Đóng gói file cài đặt Linux (`.AppImage` / `.deb`)
```bash
npm run build
npx electron-builder --config electron-builder.client.json --linux
npx electron-builder --config electron-builder.server.json --linux
```

---

### 🪟 2. Cài đặt trên Windows (Windows 10 / 11)

#### Bước 1: Cài đặt phần mềm nền tảng
1. Tải và cài đặt **Node.js 20 LTS** tại: https://nodejs.org/ *(khi cài nhớ tick chọn **"Automatically install the necessary tools"** nếu cần biên dịch `better-sqlite3`)*.
2. Tải và cài đặt **Git for Windows** tại: https://git-scm.com/download/win.
3. Mở **PowerShell** hoặc **Command Prompt (CMD)** và kiểm tra:
```powershell
node -v
npm -v
git --version
```

#### Bước 2: Clone mã nguồn & Cài đặt thư viện
```powershell
git clone https://github.com/phanleon/Gr_2.git
cd Gr_2
npm install
```

#### Bước 3: Chạy ứng dụng trên Windows
```powershell
# Cách 1: Chạy chế độ phát triển (Web + Server + Electron)
npm run dev

# Cách 2: Build & chạy bản Production
npm run build
npm run start
```

#### Bước 4: Đóng gói file chạy Windows (`.exe` Portable / `.zip`)
```powershell
npm run build
npx electron-builder --config electron-builder.client.json --win
npx electron-builder --config electron-builder.server.json --win
```
> File đóng gói xuất ra trong thư mục `dist-release/`.

---

### 📱 (Tùy chọn) Build ứng dụng Android APK (Capacitor 6)
Yêu cầu cài đặt **JDK 17** và **Android SDK**:
```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleRelease
```

---

## ⚙️ Cấu Hình Biến Môi Trường (`.env` — Tùy chọn)

Tạo file `.env` ở thư mục gốc dự án nếu muốn kích hoạt thêm Cloud AI hoặc máy chủ TURN riêng *(tuyệt đối không commit file `.env` lên Git)*:

```env
PORT=8080
JWT_SECRET=thay_bang_chuoi_bi_mat_cua_ban

# Tùy chọn: Cloud AI (nếu không điền, hệ thống dùng bộ NLP/Pollinations mặc định)
GEMINI_API_KEY=
GROQ_API_KEY=

# Tùy chọn: Máy chủ TURN riêng (nếu không điền, hệ thống dùng WSS Media Relay 4G tích hợp sẵn)
TURN_URL=
TURN_USERNAME=
TURN_CREDENTIAL=
```

---

## 📁 Cấu Trúc Thư Mục Mã Nguồn

```text
Gr_2/
├── src/                      # Frontend React 18 + TypeScript + Tailwind
│   ├── components/           # Các module: VideoCallGrid, UltraViewer, Office, SSH, Kanban, Calendar...
│   ├── context/              # AuthContext, SocketContext, ThemeContext, LanguageContext
│   ├── i18n/                 # Hệ thống đa ngôn ngữ 6 thứ tiếng (VI, EN, DE, ZH, JA, KO)
│   └── utils/                # wssMediaRelay, audioNoiseReducer, officeExporters, mochiVoiceEngine...
├── server/                   # Backend Node.js + Express + Socket.IO + SQLite
│   ├── controllers/          # REST API Controllers (Auth, Rooms, AI, Attendance, Tasks, 2FA...)
│   ├── sockets/              # chatSocket, signalingSocket (WebRTC + WSS Relay), sshSocket
│   └── db/                   # SQLite schema & queries
├── electron/                 # Desktop Electron main process, preload, Cloudflare Tunnel Watchdog
├── android/                  # Dự án Android Capacitor 6 (ForegroundService, MediaProjection...)
└── docs/assets/              # Hoạt ảnh GIF minh họa luồng hoạt động hệ thống
```

---

## 👥 Nhóm Thực Hiện
- **Học viện Hàng không Việt Nam** — Khoa Công nghệ Thông tin — Môn **Lập Trình Mạng**
- **Nhóm 02**: Phan Minh Nhựt • Trần Minh Khoa
