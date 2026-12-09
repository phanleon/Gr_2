"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.getCurrentUser = getCurrentUser;
exports.createUser = createUser;
exports.listUsers = listUsers;
exports.toggleUserStatus = toggleUserStatus;
exports.fetchAuditLogs = fetchAuditLogs;
exports.fetchSshCommandLogs = fetchSshCommandLogs;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const authMiddleware_1 = require("../middleware/authMiddleware");
const database_1 = require("../db/database");
const auditLogger_1 = require("../middleware/auditLogger");
// 1. Authentication (Login & Profile)
async function login(req, res) {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password required' });
    }
    const user = (0, database_1.getUserByUsername)(username);
    if (!user) {
        (0, auditLogger_1.logActivity)(null, 'LOGIN_FAILED', { username, reason: 'User not found' }, req.ip, 'MEDIUM');
        return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác' });
    }
    if (user.is_active === 0) {
        (0, auditLogger_1.logActivity)({ id: user.id, username: user.username, role: user.role }, 'LOGIN_BLOCKED', { reason: 'Account deactivated' }, req.ip, 'MEDIUM');
        return res.status(403).json({ error: 'Tài khoản đã bị vô hiệu hóa bởi Quản trị viên' });
    }
    const isMatch = bcryptjs_1.default.compareSync(password, user.password_hash);
    if (!isMatch) {
        (0, auditLogger_1.logActivity)({ id: user.id, username: user.username, role: user.role }, 'LOGIN_FAILED', { reason: 'Bad credentials' }, req.ip, 'MEDIUM');
        return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác' });
    }
    const token = (0, authMiddleware_1.generateToken)(user);
    (0, auditLogger_1.logActivity)({ id: user.id, username: user.username, role: user.role }, 'LOGIN_SUCCESS', { role: user.role }, req.ip, 'LOW');
    return res.json({
        token,
        user: {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            role: user.role,
            department: user.department,
            created_at: user.created_at,
        },
    });
}
function getCurrentUser(req, res) {
    if (!req.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    const user = (0, database_1.getUserById)(req.user.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user });
}
// 2. User Management (Only SERVER_ADMIN)
function createUser(req, res) {
    const { username, password, full_name, role, department } = req.body;
    if (!username || !password || !full_name || !role) {
        return res.status(400).json({ error: 'Vui lòng cung cấp đầy đủ: username, password, full_name, role' });
    }
    if (!['ROOM_OWNER', 'CLIENT'].includes(role)) {
        return res.status(400).json({ error: 'Chỉ được phép tạo tài khoản có quyền ROOM_OWNER hoặc CLIENT' });
    }
    const existing = (0, database_1.getUserByUsername)(username);
    if (existing) {
        return res.status(409).json({ error: `Tài khoản '${username}' đã tồn tại trong hệ thống` });
    }
    const salt = bcryptjs_1.default.genSaltSync(10);
    const passwordHash = bcryptjs_1.default.hashSync(password, salt);
    const userId = `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    database_1.db.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, role, department, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(userId, username, passwordHash, full_name, role, department || 'General');
    (0, auditLogger_1.logActivity)(req.user, 'USER_PROVISIONED', { newUserId: userId, newUsername: username, role, department }, req.ip, 'LOW');
    return res.status(201).json({
        message: 'Tài khoản người dùng đã được cấp thành công',
        user: {
            id: userId,
            username,
            full_name,
            role,
            department,
            is_active: 1,
        },
    });
}
function listUsers(req, res) {
    const users = (0, database_1.getAllUsers)();
    return res.json({ users });
}
function toggleUserStatus(req, res) {
    const { id } = req.params;
    const { is_active } = req.body;
    const user = (0, database_1.getUserById)(id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    if (user.role === 'SERVER_ADMIN') {
        return res.status(400).json({ error: 'Không thể vô hiệu hóa tài khoản SERVER_ADMIN gốc' });
    }
    const nextStatus = is_active !== undefined ? (is_active ? 1 : 0) : (user.is_active === 1 ? 0 : 1);
    database_1.db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(nextStatus, id);
    (0, auditLogger_1.logActivity)(req.user, 'USER_STATUS_TOGGLED', { targetUserId: id, username: user.username, nextStatus }, req.ip, 'MEDIUM');
    return res.json({ message: 'Trạng thái tài khoản đã được cập nhật', is_active: nextStatus });
}
// 3. Centralized Audit Logs & SSH Logs
function fetchAuditLogs(req, res) {
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;
    const logs = (0, database_1.getAuditLogs)(limit, offset);
    return res.json({ logs });
}
function fetchSshCommandLogs(req, res) {
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;
    const logs = (0, database_1.getSshCommandLogs)(limit, offset);
    return res.json({ logs });
}
