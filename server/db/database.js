"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = void 0;
exports.initDatabase = initDatabase;
exports.addAuditLog = addAuditLog;
exports.addSshCommandLog = addSshCommandLog;
exports.getUserById = getUserById;
exports.getUserByUsername = getUserByUsername;
exports.getAllUsers = getAllUsers;
exports.getRooms = getRooms;
exports.getRoomById = getRoomById;
exports.getRoomPermissions = getRoomPermissions;
exports.getUserRoomPermission = getUserRoomPermission;
exports.getAuditLogs = getAuditLogs;
exports.getSshCommandLogs = getSshCommandLogs;
exports.getFeedPosts = getFeedPosts;
exports.getMessages = getMessages;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const DB_PATH = process.env.DB_PATH || path_1.default.resolve(process.cwd(), 'workspace.db');
const SCHEMA_PATH = path_1.default.resolve(__dirname, 'schema.sql');
exports.db = new better_sqlite3_1.default(DB_PATH);
// Initialize schema and seed default data
function initDatabase() {
    exports.db.pragma('journal_mode = WAL');
    exports.db.pragma('foreign_keys = ON');
    // Read and run schema.sql
    const schemaSql = fs_1.default.readFileSync(SCHEMA_PATH, 'utf-8');
    exports.db.exec(schemaSql);
    // Seed default SERVER_ADMIN if not present
    const adminUser = exports.db.prepare('SELECT * FROM users WHERE username = ?').get('admin');
    let adminId = 'user_admin_root';
    if (!adminUser) {
        const salt = bcryptjs_1.default.genSaltSync(10);
        const hash = bcryptjs_1.default.hashSync('Server@123456', salt);
        exports.db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, role, department, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(adminId, 'admin', hash, 'Root Server Administrator', 'SERVER_ADMIN', 'Executive Board');
        // Log creation
        addAuditLog(adminId, 'admin', 'SERVER_ADMIN', 'SYSTEM_INIT', JSON.stringify({ message: 'Default SERVER_ADMIN provisioned' }), '127.0.0.1', 'LOW');
    }
    else {
        adminId = adminUser.id;
    }
    // Seed default Global Broadcast room if not present
    const globalRoom = exports.db.prepare('SELECT * FROM rooms WHERE is_global = 1').get();
    if (!globalRoom) {
        const globalRoomId = 'room_global_broadcast';
        const roomPasswordHash = bcryptjs_1.default.hashSync('Global@123', 10);
        exports.db.prepare(`
      INSERT INTO rooms (id, room_code, room_name, room_password_hash, owner_id, is_global)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(globalRoomId, 'GLOBAL', 'Kênh Truyền Chung Toàn Công Ty', roomPasswordHash, adminId);
        // Give admin ALLOWED permission
        exports.db.prepare(`
      INSERT OR REPLACE INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
      VALUES (?, ?, 'ALLOWED', 0, 1, ?)
    `).run(globalRoomId, adminId, adminId);
        // Initial broadcast post
        exports.db.prepare(`
      INSERT INTO feed_posts (id, room_id, author_id, title, content, media_files, ai_summary)
      VALUES (?, NULL, ?, ?, ?, '[]', ?)
    `).run('post_welcome_global', adminId, 'Chào mừng tới Không Gian Làm Việc Số Bảo Mật Zero-Trust', 'Hệ thống kết nối từ xa đa mạng và không gian làm việc an toàn đã được kích hoạt thành công. Mọi kênh truyền thông nội bộ, bảng tin phòng ban và phiên điều khiển đều được mã hóa và kiểm toán chặt chẽ.', 'Khởi tạo thành công hệ thống Zero-Trust Workspace bảo mật toàn diện.');
    }
    console.log(`[Database] SQLite initialized successfully at ${DB_PATH} with WAL mode.`);
}
// DAO Helpers
function addAuditLog(actorId, actorUsername, actorRole, actionType, targetDetails, ipAddress = '127.0.0.1', riskLevel = 'LOW') {
    const stmt = exports.db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_username, actor_role, action_type, target_details, ip_address, risk_level)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
    return stmt.run(actorId, actorUsername, actorRole, actionType, targetDetails, ipAddress, riskLevel);
}
function addSshCommandLog(sessionId, operatorId, targetClientId, roomId, commandText, wasBlocked = 0, riskLevel = 'LOW') {
    const stmt = exports.db.prepare(`
    INSERT INTO ssh_command_logs (session_id, operator_id, target_client_id, room_id, command_text, was_blocked, risk_level)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
    return stmt.run(sessionId, operatorId, targetClientId, roomId, commandText, wasBlocked, riskLevel);
}
function getUserById(id) {
    return exports.db.prepare('SELECT id, username, full_name, role, department, is_active, created_at FROM users WHERE id = ?').get(id);
}
function getUserByUsername(username) {
    return exports.db.prepare('SELECT * FROM users WHERE username = ?').get(username);
}
function getAllUsers() {
    return exports.db.prepare('SELECT id, username, full_name, role, department, is_active, created_at FROM users ORDER BY created_at DESC').all();
}
function getRooms() {
    return exports.db.prepare(`
    SELECT r.*, u.full_name as owner_name, u.username as owner_username,
      (SELECT COUNT(*) FROM room_permissions rp WHERE rp.room_id = r.id AND rp.status = 'ALLOWED') as member_count
    FROM rooms r
    JOIN users u ON r.owner_id = u.id
    ORDER BY r.is_global DESC, r.created_at ASC
  `).all();
}
function getRoomById(id) {
    return exports.db.prepare(`
    SELECT r.*, u.full_name as owner_name 
    FROM rooms r 
    JOIN users u ON r.owner_id = u.id 
    WHERE r.id = ?
  `).get(id);
}
function getRoomPermissions(roomId) {
    return exports.db.prepare(`
    SELECT rp.*, u.username, u.full_name, u.role, u.department
    FROM room_permissions rp
    JOIN users u ON rp.user_id = u.id
    WHERE rp.room_id = ?
  `).all(roomId);
}
function getUserRoomPermission(roomId, userId) {
    return exports.db.prepare(`
    SELECT * FROM room_permissions
    WHERE room_id = ? AND user_id = ?
  `).get(roomId, userId);
}
function getAuditLogs(limit = 100, offset = 0) {
    return exports.db.prepare(`
    SELECT * FROM audit_logs
    ORDER BY id DESC
    LIMIT ? OFFSET ?
  `).all(limit, offset);
}
function getSshCommandLogs(limit = 100, offset = 0) {
    return exports.db.prepare(`
    SELECT l.*, op.full_name as operator_name, op.username as operator_username,
           cl.full_name as target_client_name, cl.username as target_client_username
    FROM ssh_command_logs l
    JOIN users op ON l.operator_id = op.id
    JOIN users cl ON l.target_client_id = cl.id
    ORDER BY l.id DESC
    LIMIT ? OFFSET ?
  `).all(limit, offset);
}
function getFeedPosts(roomId = null) {
    if (roomId) {
        return exports.db.prepare(`
      SELECT p.*, u.full_name as author_name, u.role as author_role
      FROM feed_posts p
      JOIN users u ON p.author_id = u.id
      WHERE p.room_id = ?
      ORDER BY p.created_at DESC
    `).all(roomId);
    }
    else {
        // Global Channel
        return exports.db.prepare(`
      SELECT p.*, u.full_name as author_name, u.role as author_role
      FROM feed_posts p
      JOIN users u ON p.author_id = u.id
      WHERE p.room_id IS NULL
      ORDER BY p.created_at DESC
    `).all();
    }
}
function getMessages(roomId, userA, userB) {
    if (roomId) {
        return exports.db.prepare(`
      SELECT m.*, u.full_name as sender_name, u.username as sender_username
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.room_id = ?
      ORDER BY m.created_at ASC
    `).all(roomId);
    }
    else if (userA && userB) {
        return exports.db.prepare(`
      SELECT m.*, u.full_name as sender_name, u.username as sender_username
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.room_id IS NULL AND (
        (m.sender_id = ? AND m.receiver_id = ?) OR
        (m.sender_id = ? AND m.receiver_id = ?)
      )
      ORDER BY m.created_at ASC
    `).all(userA, userB, userB, userA);
    }
    return [];
}
// Auto-run if executed directly
if (require.main === module) {
    initDatabase();
    console.log('Database verification successful.');
}
