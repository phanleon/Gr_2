import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { initDatabase, getAllUsers } from './db/database';
import { authenticateToken, requireRole } from './middleware/authMiddleware';
import { auditLoggerMiddleware } from './middleware/auditLogger';
import { ipShieldMiddleware } from './middleware/securityShield';
import {
  login,
  getCurrentUser,
  createUser,
  listUsers,
  toggleUserStatus,
  fetchAuditLogs,
  fetchSshCommandLogs,
  changePassword,
  resetUserPassword,
  exportAuditLogs,
} from './controllers/adminController';
import {
  createRoom,
  getLobbyRooms,
  getRoomMembers,
  requestRoomAccess,
  enterRoom,
  joinRoomByCode,
  moderateRoom,
  getRoomManagementData,
  updateRoom,
  deleteRoom,
  addMemberToRoom,
  setRoomSocketIO,
} from './controllers/roomController';
import {
  createFeedPost,
  getGlobalFeed,
  getDepartmentFeed,
  setFeedSocketIO,
  voteOnPoll,
  getWorkspaceDriveFiles,
  createPostComment,
  getPostCommentsHandler,
  getAllFeedPostsAdmin,
  deleteFeedPost,
} from './controllers/feedController';
import { handleChunkUpload } from './controllers/uploadController';
import { summarizePost, sshCopilot, analyzeSecurityLogs, chatWithAi, synthesizeVietnameseTts, officeAiAssist, convertOfficeToPpt } from './controllers/aiCopilotController';
import { getEventsList, createNewEvent, removeEvent } from './controllers/eventController';
import { getNotificationsList, markRead, markAllRead } from './controllers/notificationController';
import { listApprovals, submitApproval, processApprovalDecision } from './controllers/approvalController';
import { listProjectTasks, createNewTask, changeTaskStatus, assignTask, removeTask } from './controllers/taskController';
import {
  getMyTodayStatus,
  handleCheckIn,
  handleCheckOut,
  listAttendanceHistory,
  exportAttendanceCsv,
} from './controllers/attendanceController';
import {
  getMyFaceProfileStatus,
  enrollMyFaceProfile,
  resetUserFaceProfile,
  listEnrolledFaceUserIds,
} from './controllers/faceAttendanceController';
import { listVaultItems, addVaultItem, removeVaultItem } from './controllers/vaultController';
import {
  getExecutiveMetrics,
  generateAiDigest,
  listExecutiveReports,
  removeExecutiveReport,
} from './controllers/analyticsController';
import {
  listWhiteboards,
  saveWhiteboard,
  getWhiteboard,
  removeWhiteboard,
} from './controllers/whiteboardController';
import { getSystemDiagnostics, pingServer } from './controllers/systemController';
import {
  listHardwareAssets,
  createHardwareAsset,
  updateHardwareAsset,
  removeHardwareAsset,
  listLicenses,
  createLicense,
  removeLicense,
  exportAssetInventoryCsv,
} from './controllers/assetController';
import {
  listArticles,
  getArticle,
  createArticle,
  updateArticle,
  removeArticle,
  summarizeArticle,
} from './controllers/wikiController';
import {
  createBackup,
  listBackups,
  downloadBackup,
  removeBackup,
  restoreBackup,
} from './controllers/backupController';
import {
  get2FaStatus,
  setup2Fa,
  verifyAndEnable2Fa,
  disable2Fa,
  authenticate2Fa,
} from './controllers/twoFactorController';
import {
  listRoomPolls,
  createRoomPoll,
  voteOnPoll as voteOnRoomPoll,
  closeRoomPoll,
  deleteRoomPoll,
  exportPollCsv,
} from './controllers/pollController';
import {
  getMyUltraCredentials,
  refreshUltraPassword,
  verifyPartnerCredentials,
} from './controllers/ultraViewerController';
import { registerChatSocket, connectedUserSockets } from './sockets/chatSocket';
import { registerSshSocket } from './sockets/sshSocket';
import { registerSignalingSocket } from './sockets/signalingSocket';

const PORT = parseInt(process.env.PORT || '8080', 10);
const app = express();
const server = http.createServer(app);

// Initialize Socket.io with permissive CORS for desktop client & ultra-low-latency WebRTC/WSS media relay
export const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  perMessageDeflate: false, // Zero zlib compression delay for real-time binary audio/video relay frames
  maxHttpBufferSize: 25 * 1024 * 1024, // 25MB for chunked uploads
});

// Pass io to controllers & register socket modules
setRoomSocketIO(io);
setFeedSocketIO(io);
registerChatSocket(io);
registerSshSocket(io);
registerSignalingSocket(io);

// Middleware
app.use(cors());
app.use(ipShieldMiddleware);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(auditLoggerMiddleware);

// Uploads storage directory
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use('/uploads', express.static(UPLOADS_DIR));

// 1. Health & Status
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    online: true,
    server: 'Zero-Trust Secure Workspace',
    timestamp: new Date().toISOString(),
  });
});

// 1b. Dynamic WebRTC ICE / TURN Configuration (supports runtime TURN credentials via env)
app.get('/api/webrtc/ice-servers', authenticateToken, (_req, res) => {
  const iceServers: any[] = [
    {
      urls: [
        'stun:stun.cloudflare.com:3478',
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
    },
  ];
  const turnUrls = process.env.TURN_URL || process.env.VITE_TURN_URL;
  if (turnUrls) {
    iceServers.push({
      urls: turnUrls.split(',').map((s) => s.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME || process.env.VITE_TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || process.env.VITE_TURN_CREDENTIAL || undefined,
    });
  }
  res.json({ iceServers });
});

// Optional Android UltraViewer Host Add-on APK download (after user logs in)
app.get('/api/downloads/remote-host-apk', (_req, res) => {
  const candidates = [
    path.resolve(process.cwd(), 'release-client/SecureWorkspace_RemoteHost_Addon.apk'),
    path.resolve(__dirname, '../../release-client/SecureWorkspace_RemoteHost_Addon.apk'),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    return res.status(404).json({ error: 'Gói mở rộng UltraViewer Host chưa có trên máy chủ.' });
  }
  return res.download(found, 'SecureWorkspace_RemoteHost_Addon.apk');
});

app.get('/api/status', (req, res) => {
  let publicUrl: string | null = null;
  try {
    const discoveryPath = path.resolve(process.cwd(), 'discovery.json');
    if (fs.existsSync(discoveryPath)) {
      const parsed = JSON.parse(fs.readFileSync(discoveryPath, 'utf8'));
      if (parsed.serverUrl && parsed.serverUrl.startsWith('http')) {
        publicUrl = parsed.serverUrl;
      }
    }
  } catch (e) {}

  res.json({
    status: 'ONLINE',
    version: '1.0.0',
    mode: 'Zero-Trust Secure Workspace',
    publicUrl,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// 2. Auth Routes
app.post('/api/auth/login', login);
app.get('/api/auth/me', authenticateToken, getCurrentUser);
app.post('/api/auth/change-password', authenticateToken, changePassword);
app.get('/api/auth/2fa/status', authenticateToken, get2FaStatus);
app.post('/api/auth/2fa/setup', authenticateToken, setup2Fa);
app.post('/api/auth/2fa/verify-and-enable', authenticateToken, verifyAndEnable2Fa);
app.post('/api/auth/2fa/disable', authenticateToken, disable2Fa);
app.post('/api/auth/2fa/authenticate', authenticate2Fa);

// 3. Admin Routes (Strictly SERVER_ADMIN)
app.post('/api/admin/users', authenticateToken, requireRole('SERVER_ADMIN'), createUser);
app.get('/api/admin/users', authenticateToken, requireRole('SERVER_ADMIN'), listUsers);
app.patch('/api/admin/users/:id/status', authenticateToken, requireRole('SERVER_ADMIN'), toggleUserStatus);
app.post('/api/admin/users/:id/reset-password', authenticateToken, requireRole('SERVER_ADMIN'), resetUserPassword);
app.get('/api/admin/audit-logs', authenticateToken, requireRole('SERVER_ADMIN'), fetchAuditLogs);
app.get('/api/admin/audit-logs/export', authenticateToken, requireRole('SERVER_ADMIN'), exportAuditLogs);
app.get('/api/admin/ssh-logs', authenticateToken, requireRole('SERVER_ADMIN'), fetchSshCommandLogs);

// 4. Room Routes (Dual-Lock & Moderation & Real-time Management)
app.post('/api/rooms', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), createRoom);
app.get('/api/rooms/lobby', authenticateToken, getLobbyRooms);
app.get('/api/rooms/management', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), getRoomManagementData);
app.post('/api/rooms/join-by-code', authenticateToken, joinRoomByCode);
app.put('/api/rooms/:id', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), updateRoom);
app.delete('/api/rooms/:id', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), deleteRoom);
app.post('/api/rooms/:id/members', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), addMemberToRoom);
app.get('/api/rooms/:id/members', authenticateToken, getRoomMembers);
app.post('/api/rooms/:id/request-access', authenticateToken, requestRoomAccess);
app.post('/api/rooms/:id/enter', authenticateToken, enterRoom);
app.post('/api/rooms/:id/moderate', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), moderateRoom);

// 5. Scoped Workplace Feed Routes & Polls
app.post('/api/feed', authenticateToken, createFeedPost);
app.get('/api/feed/global', authenticateToken, getGlobalFeed);
app.get('/api/feed/:roomId', authenticateToken, getDepartmentFeed);
app.post('/api/feed/polls/:pollId/vote', authenticateToken, voteOnPoll);
app.post('/api/feed/posts/:postId/comments', authenticateToken, createPostComment);
app.get('/api/feed/posts/:postId/comments', authenticateToken, getPostCommentsHandler);
app.delete('/api/feed/posts/:postId', authenticateToken, deleteFeedPost);
app.get('/api/admin/feed/posts', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), getAllFeedPostsAdmin);

// 6. Company Events & Scheduled Meetings
app.get('/api/events', authenticateToken, getEventsList);
app.post('/api/events', authenticateToken, createNewEvent);
app.delete('/api/events/:id', authenticateToken, removeEvent);

// 7. In-App Notifications & Alerts
app.get('/api/notifications', authenticateToken, getNotificationsList);
app.post('/api/notifications/:id/read', authenticateToken, markRead);
app.post('/api/notifications/read-all', authenticateToken, markAllRead);

// 8. Workspace File Drive
app.get('/api/drive/files', authenticateToken, getWorkspaceDriveFiles);

// 9. Internal E-Approval & Proposal Workflows
app.get('/api/approvals', authenticateToken, listApprovals);
app.post('/api/approvals', authenticateToken, submitApproval);
app.post('/api/approvals/:id/decide', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), processApprovalDecision);

// 10. Agile Project Tasks & Kanban
app.get('/api/tasks', authenticateToken, listProjectTasks);
app.post('/api/tasks', authenticateToken, createNewTask);
app.patch('/api/tasks/:id/status', authenticateToken, changeTaskStatus);
app.patch('/api/tasks/:id/assign', authenticateToken, assignTask);
app.delete('/api/tasks/:id', authenticateToken, removeTask);

// 2b. Colleagues Directory (All active staff & departments with live online presence)
app.get('/api/colleagues', authenticateToken, (_req, res) => {
  try {
    const allUsers = getAllUsers();
    const colleagues = allUsers
      .filter((u: any) => u.is_active !== 0)
      .map((u: any) => ({
        id: u.id,
        username: u.username,
        full_name: u.full_name,
        role: u.role,
        department: u.department || 'Toàn Công Ty',
        is_online: connectedUserSockets.has(u.id) && (connectedUserSockets.get(u.id)?.size || 0) > 0,
      }));
    res.json({ colleagues });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Remote Attendance & Work Shift Records + Biometric Face ID
app.get('/api/attendance/today', authenticateToken, getMyTodayStatus);
app.post('/api/attendance/check-in', authenticateToken, handleCheckIn);
app.post('/api/attendance/check-out', authenticateToken, handleCheckOut);
app.get('/api/attendance/history', authenticateToken, listAttendanceHistory);
app.get('/api/attendance/export', authenticateToken, exportAttendanceCsv);
app.get('/api/attendance/face/status', authenticateToken, getMyFaceProfileStatus);
app.post('/api/attendance/face/enroll', authenticateToken, enrollMyFaceProfile);
app.get('/api/attendance/face/enrolled-users', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), listEnrolledFaceUserIds);
app.delete('/api/attendance/face/:userId', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), resetUserFaceProfile);

// 12. Enterprise Shared Secrets & Password Vault
app.get('/api/vault', authenticateToken, listVaultItems);
app.post('/api/vault', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), addVaultItem);
app.delete('/api/vault/:id', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), removeVaultItem);

// 13. Executive Productivity Analytics & AI Briefing
app.get('/api/analytics/metrics', authenticateToken, getExecutiveMetrics);
app.post('/api/analytics/generate-digest', authenticateToken, generateAiDigest);
app.get('/api/analytics/reports', authenticateToken, listExecutiveReports);
app.delete('/api/analytics/reports/:id', authenticateToken, requireRole('SERVER_ADMIN'), removeExecutiveReport);

// 14. Collaborative Real-Time Whiteboard
app.get('/api/whiteboard', authenticateToken, listWhiteboards);
app.post('/api/whiteboard/save', authenticateToken, saveWhiteboard);
app.get('/api/whiteboard/:id', authenticateToken, getWhiteboard);
app.delete('/api/whiteboard/:id', authenticateToken, removeWhiteboard);

// 15. Live System Diagnostics & Network Latency Ping
app.get('/api/system/diagnostics', authenticateToken, getSystemDiagnostics);
app.post('/api/system/ping', authenticateToken, pingServer);

// 16. IT Assets & Software License Management
app.get('/api/assets/hardware', authenticateToken, listHardwareAssets);
app.post('/api/assets/hardware', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), createHardwareAsset);
app.patch('/api/assets/hardware/:id', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), updateHardwareAsset);
app.delete('/api/assets/hardware/:id', authenticateToken, requireRole('SERVER_ADMIN'), removeHardwareAsset);
app.get('/api/assets/licenses', authenticateToken, listLicenses);
app.post('/api/assets/licenses', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), createLicense);
app.delete('/api/assets/licenses/:id', authenticateToken, requireRole('SERVER_ADMIN'), removeLicense);
app.get('/api/assets/export', authenticateToken, exportAssetInventoryCsv);

// 17. Internal Knowledge Base & Wiki/Docs
app.get('/api/wiki/articles', authenticateToken, listArticles);
app.get('/api/wiki/articles/:id', authenticateToken, getArticle);
app.post('/api/wiki/articles', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), createArticle);
app.put('/api/wiki/articles/:id', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), updateArticle);
app.delete('/api/wiki/articles/:id', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), removeArticle);
app.post('/api/wiki/articles/:id/ai-summarize', authenticateToken, summarizeArticle);

// 18. Automated Database Backup & Disaster Recovery (Admin Only)
app.post('/api/admin/backup/create', authenticateToken, requireRole('SERVER_ADMIN'), createBackup);
app.get('/api/admin/backup/list', authenticateToken, requireRole('SERVER_ADMIN'), listBackups);
app.get('/api/admin/backup/download/:filename', authenticateToken, requireRole('SERVER_ADMIN'), downloadBackup);
app.delete('/api/admin/backup/:filename', authenticateToken, requireRole('SERVER_ADMIN'), removeBackup);
app.post('/api/admin/backup/restore', authenticateToken, requireRole('SERVER_ADMIN'), restoreBackup);

// Phase 17: Real-time Room Polls & Voting
app.get('/api/rooms/:roomId/polls', authenticateToken, listRoomPolls);
app.post('/api/rooms/:roomId/polls', authenticateToken, createRoomPoll);
app.post('/api/polls/:id/vote', authenticateToken, voteOnRoomPoll);
app.post('/api/polls/:id/close', authenticateToken, closeRoomPoll);
app.delete('/api/polls/:id', authenticateToken, deleteRoomPoll);
app.get('/api/polls/:id/export', authenticateToken, exportPollCsv);

// 20. UltraViewer Remote Control ID & Password Authentication
app.get('/api/ultraviewer/me', authenticateToken, getMyUltraCredentials);
app.post('/api/ultraviewer/refresh-pass', authenticateToken, refreshUltraPassword);
app.post('/api/ultraviewer/verify', authenticateToken, verifyPartnerCredentials);

// 19. Chunked Upload Routes (Bypass Cloudflare 100MB free limits)
app.post('/api/upload/chunk', authenticateToken, handleChunkUpload);

// 12. Local AI Copilot & Security Guard (Ollama / Embedded Heuristics)
app.post('/api/ai/summarize-post', authenticateToken, summarizePost);
app.post('/api/ai/ssh-copilot', authenticateToken, sshCopilot);
app.post('/api/ai/analyze-security-logs', authenticateToken, requireRole('SERVER_ADMIN', 'ROOM_OWNER'), analyzeSecurityLogs);
app.post('/api/ai/chat', authenticateToken, chatWithAi);
app.post('/api/ai/tts', authenticateToken, synthesizeVietnameseTts);
app.post('/api/ai/office-assist', authenticateToken, officeAiAssist);
app.post('/api/ai/office-to-ppt', authenticateToken, convertOfficeToPpt);

// 13. Serve Web Frontend + OTA Live Auto-Update Manifest
const DIST_DIR = fs.existsSync(path.resolve(__dirname, '../../dist'))
  ? path.resolve(__dirname, '../../dist')
  : path.resolve(process.cwd(), 'dist');

const getLiveBuildManifest = () => {
  let pkgVersion = '1.0.0';
  try {
    const pkgPath = fs.existsSync(path.resolve(__dirname, '../../package.json'))
      ? path.resolve(__dirname, '../../package.json')
      : path.resolve(process.cwd(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      pkgVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')).version || '1.0.0';
    }
  } catch {}

  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    return { version: pkgVersion, buildId: 'no-dist', builtAt: null, hasFrontend: false };
  }

  const stat = fs.statSync(indexHtmlPath);
  const content = fs.readFileSync(indexHtmlPath, 'utf-8');
  // Lightweight deterministic hash of index.html (changes on every Vite bundle hash change)
  let hash = 2166136261;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const buildId = `${pkgVersion}-${(hash >>> 0).toString(16)}`;
  return {
    version: pkgVersion,
    buildId,
    builtAt: stat.mtime.toISOString(),
    hasFrontend: true,
  };
};

app.get('/api/app-version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json(getLiveBuildManifest());
});

if (fs.existsSync(DIST_DIR)) {
  console.log(`[Zero-Trust Server] Serving Web Frontend from: ${DIST_DIR}`);
  app.use(
    express.static(DIST_DIR, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  console.warn(`[Zero-Trust Server] Web Frontend 'dist' directory not found! Run 'npm run build:vite' to generate it.`);
}

// Start Server helper
export function startServer(port: number = PORT): Promise<http.Server> {
  return new Promise((resolve, reject) => {
    try {
      initDatabase();
      server.once('error', (err: any) => {
        console.error(`[Zero-Trust Server] Server listen error on port ${port}:`, err);
        reject(err);
      });
      server.listen(port, '0.0.0.0', () => {
        console.log(`[Zero-Trust Server] Express & Socket.io listening on http://0.0.0.0:${port}`);
        resolve(server);
      });
    } catch (e) {
      reject(e);
    }
  });
}

if (require.main === module) {
  startServer(PORT);
}
