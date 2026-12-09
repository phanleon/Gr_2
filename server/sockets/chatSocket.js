"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectedUserSockets = void 0;
exports.registerChatSocket = registerChatSocket;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const authMiddleware_1 = require("../middleware/authMiddleware");
const database_1 = require("../db/database");
// Map of userId -> Set of active socket instances
exports.connectedUserSockets = new Map();
function registerChatSocket(io) {
    // Socket.io JWT Authentication Middleware
    io.use((socket, next) => {
        const token = socket.handshake.auth?.token || socket.handshake.query?.token;
        if (!token) {
            return next(new Error('Authentication token required'));
        }
        try {
            const decoded = jsonwebtoken_1.default.verify(token, authMiddleware_1.JWT_SECRET);
            const user = (0, database_1.getUserById)(decoded.id);
            if (!user || user.is_active === 0) {
                return next(new Error('User inactive or invalid'));
            }
            socket.user = user;
            next();
        }
        catch (err) {
            next(new Error('Invalid token'));
        }
    });
    io.on('connection', (socket) => {
        const user = socket.user;
        if (!user)
            return socket.disconnect();
        // Register active user socket
        if (!exports.connectedUserSockets.has(user.id)) {
            exports.connectedUserSockets.set(user.id, new Set());
        }
        exports.connectedUserSockets.get(user.id).add(socket);
        // Broadcast online presence
        broadcastPresence(io);
        console.log(`[ChatSocket] User connected: ${user.username} (${user.role}) - Socket ID: ${socket.id}`);
        // Join Room
        socket.on('chat:join_room', ({ roomId }) => {
            const room = (0, database_1.getRoomById)(roomId);
            if (!room) {
                return socket.emit('chat:error', { message: 'Phòng không tồn tại' });
            }
            // If not global, verify permission
            if (room.is_global !== 1 && user.role !== 'SERVER_ADMIN' && room.owner_id !== user.id) {
                const perm = (0, database_1.getUserRoomPermission)(roomId, user.id);
                if (!perm || perm.status !== 'ALLOWED') {
                    return socket.emit('chat:error', { message: 'Bạn không có quyền tham gia phòng này' });
                }
            }
            socket.join(`room_${roomId}`);
            console.log(`[ChatSocket] ${user.username} joined room_${roomId}`);
            // Send recent message history
            const history = (0, database_1.getMessages)(roomId);
            socket.emit('chat:history', { roomId, messages: history });
        });
        // Leave Room
        socket.on('chat:leave_room', ({ roomId }) => {
            socket.leave(`room_${roomId}`);
            console.log(`[ChatSocket] ${user.username} left room_${roomId}`);
        });
        // Send Room Message (Group Chat)
        socket.on('chat:send_room_message', ({ roomId, content, fileMetadata }) => {
            const room = (0, database_1.getRoomById)(roomId);
            if (!room)
                return;
            // Check Mute state
            if (room.is_global !== 1 && user.role !== 'SERVER_ADMIN' && room.owner_id !== user.id) {
                const perm = (0, database_1.getUserRoomPermission)(roomId, user.id);
                if (perm?.is_muted === 1) {
                    return socket.emit('chat:error', { message: 'Bạn đã bị Trưởng phòng tắt tiếng (Muted)' });
                }
            }
            const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            const fileMetaJson = fileMetadata ? JSON.stringify(fileMetadata) : null;
            database_1.db.prepare(`
        INSERT INTO messages (id, room_id, sender_id, receiver_id, content, file_metadata)
        VALUES (?, ?, ?, NULL, ?, ?)
      `).run(msgId, roomId, user.id, content || '', fileMetaJson);
            const messagePayload = {
                id: msgId,
                room_id: roomId,
                sender_id: user.id,
                sender_name: user.full_name,
                sender_username: user.username,
                sender_role: user.role,
                content: content || '',
                file_metadata: fileMetadata || null,
                created_at: new Date().toISOString(),
            };
            io.to(`room_${roomId}`).emit('chat:room_message', messagePayload);
        });
        // Send 1-on-1 Direct Message
        socket.on('chat:send_direct_message', ({ receiverId, content, fileMetadata }) => {
            const targetUser = (0, database_1.getUserById)(receiverId);
            if (!targetUser) {
                return socket.emit('chat:error', { message: 'Người nhận không tồn tại' });
            }
            const msgId = `msg_dm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            const fileMetaJson = fileMetadata ? JSON.stringify(fileMetadata) : null;
            database_1.db.prepare(`
        INSERT INTO messages (id, room_id, sender_id, receiver_id, content, file_metadata)
        VALUES (?, NULL, ?, ?, ?, ?)
      `).run(msgId, user.id, receiverId, content || '', fileMetaJson);
            const messagePayload = {
                id: msgId,
                room_id: null,
                sender_id: user.id,
                sender_name: user.full_name,
                sender_username: user.username,
                receiver_id: receiverId,
                content: content || '',
                file_metadata: fileMetadata || null,
                created_at: new Date().toISOString(),
            };
            // Deliver to recipient's sockets
            const recipientSockets = exports.connectedUserSockets.get(receiverId);
            if (recipientSockets) {
                for (const s of recipientSockets) {
                    s.emit('chat:direct_message', messagePayload);
                }
            }
            // Echo back to sender
            socket.emit('chat:direct_message', messagePayload);
        });
        // Get Chat History
        socket.on('chat:get_history', ({ roomId, peerId }) => {
            if (roomId) {
                const history = (0, database_1.getMessages)(roomId);
                socket.emit('chat:history', { roomId, messages: history });
            }
            else if (peerId) {
                const history = (0, database_1.getMessages)(null, user.id, peerId);
                socket.emit('chat:history', { peerId, messages: history });
            }
        });
        // Disconnect
        socket.on('disconnect', () => {
            const userSockets = exports.connectedUserSockets.get(user.id);
            if (userSockets) {
                userSockets.delete(socket);
                if (userSockets.size === 0) {
                    exports.connectedUserSockets.delete(user.id);
                }
            }
            broadcastPresence(io);
            console.log(`[ChatSocket] User disconnected: ${user.username}`);
        });
    });
}
function broadcastPresence(io) {
    const onlineUserIds = Array.from(exports.connectedUserSockets.keys());
    io.emit('presence:update', { onlineUserIds });
}
