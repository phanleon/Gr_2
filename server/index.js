"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.io = void 0;
exports.startServer = startServer;
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const cors_1 = __importDefault(require("cors"));
const socket_io_1 = require("socket.io");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const database_1 = require("./db/database");
const authMiddleware_1 = require("./middleware/authMiddleware");
const auditLogger_1 = require("./middleware/auditLogger");
const adminController_1 = require("./controllers/adminController");
const roomController_1 = require("./controllers/roomController");
const feedController_1 = require("./controllers/feedController");
const uploadController_1 = require("./controllers/uploadController");
const aiCopilotController_1 = require("./controllers/aiCopilotController");
const chatSocket_1 = require("./sockets/chatSocket");
const sshSocket_1 = require("./sockets/sshSocket");
const signalingSocket_1 = require("./sockets/signalingSocket");
const PORT = parseInt(process.env.PORT || '8080', 10);
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
// Initialize Socket.io with permissive CORS for desktop client & WebRTC signaling
exports.io = new socket_io_1.Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 25 * 1024 * 1024, // 25MB for chunked uploads
});
// Pass io to controllers & register socket modules
(0, roomController_1.setRoomSocketIO)(exports.io);
(0, feedController_1.setFeedSocketIO)(exports.io);
(0, chatSocket_1.registerChatSocket)(exports.io);
(0, sshSocket_1.registerSshSocket)(exports.io);
(0, signalingSocket_1.registerSignalingSocket)(exports.io);
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '50mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: '50mb' }));
app.use(auditLogger_1.auditLoggerMiddleware);
// Uploads storage directory
const UPLOADS_DIR = path_1.default.resolve(process.cwd(), 'uploads');
if (!fs_1.default.existsSync(UPLOADS_DIR)) {
    fs_1.default.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use('/uploads', express_1.default.static(UPLOADS_DIR));
// 1. Health & Status
app.get('/api/status', (req, res) => {
    res.json({
        status: 'ONLINE',
        version: '1.0.0',
        mode: 'Zero-Trust Secure Workspace',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
    });
});
// 2. Auth Routes
app.post('/api/auth/login', adminController_1.login);
app.get('/api/auth/me', authMiddleware_1.authenticateToken, adminController_1.getCurrentUser);
// 3. Admin Routes (Strictly SERVER_ADMIN)
app.post('/api/admin/users', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN'), adminController_1.createUser);
app.get('/api/admin/users', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN'), adminController_1.listUsers);
app.patch('/api/admin/users/:id/status', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN'), adminController_1.toggleUserStatus);
app.get('/api/admin/audit-logs', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN'), adminController_1.fetchAuditLogs);
app.get('/api/admin/ssh-logs', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN'), adminController_1.fetchSshCommandLogs);
// 4. Room Routes (Dual-Lock & Moderation)
app.post('/api/rooms', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN', 'ROOM_OWNER'), roomController_1.createRoom);
app.get('/api/rooms/lobby', authMiddleware_1.authenticateToken, roomController_1.getLobbyRooms);
app.get('/api/rooms/:id/members', authMiddleware_1.authenticateToken, roomController_1.getRoomMembers);
app.post('/api/rooms/:id/request-access', authMiddleware_1.authenticateToken, roomController_1.requestRoomAccess);
app.post('/api/rooms/:id/enter', authMiddleware_1.authenticateToken, roomController_1.enterRoom);
app.post('/api/rooms/:id/moderate', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN', 'ROOM_OWNER'), roomController_1.moderateRoom);
// 5. Scoped Workplace Feed Routes
app.post('/api/feed', authMiddleware_1.authenticateToken, feedController_1.createFeedPost);
app.get('/api/feed/global', authMiddleware_1.authenticateToken, feedController_1.getGlobalFeed);
app.get('/api/feed/:roomId', authMiddleware_1.authenticateToken, feedController_1.getDepartmentFeed);
// 6. Chunked Upload Routes (Bypass Cloudflare 100MB free limits)
app.post('/api/upload/chunk', authMiddleware_1.authenticateToken, uploadController_1.handleChunkUpload);
// 7. Local AI Copilot & Security Guard (Ollama / Embedded Heuristics)
app.post('/api/ai/summarize-post', authMiddleware_1.authenticateToken, aiCopilotController_1.summarizePost);
app.post('/api/ai/ssh-copilot', authMiddleware_1.authenticateToken, aiCopilotController_1.sshCopilot);
app.post('/api/ai/analyze-security-logs', authMiddleware_1.authenticateToken, (0, authMiddleware_1.requireRole)('SERVER_ADMIN'), aiCopilotController_1.analyzeSecurityLogs);
// Start Server helper
function startServer(port = PORT) {
    return new Promise((resolve) => {
        (0, database_1.initDatabase)();
        server.listen(port, '0.0.0.0', () => {
            console.log(`[Zero-Trust Server] Express & Socket.io listening on http://0.0.0.0:${port}`);
            resolve(server);
        });
    });
}
if (require.main === module) {
    startServer(PORT);
}
