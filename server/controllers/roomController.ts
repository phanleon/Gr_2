import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { db, getRooms, getRoomById, getRoomPermissions, getUserRoomPermission } from '../db/database';
import { logActivity } from '../middleware/auditLogger';
import { connectedUserSockets } from '../sockets/chatSocket';

// Reference to Socket.io server instance for broadcasting events
let ioInstance: any = null;
export function setRoomSocketIO(io: any) {
  ioInstance = io;
}

// 1. Create Room (SERVER_ADMIN or ROOM_OWNER)
export function createRoom(req: AuthenticatedRequest, res: Response) {
  const { room_name, room_code, room_password } = req.body;
  const user = req.user!;

  if (!room_name || !room_code || !room_password) {
    return res.status(400).json({ error: 'Vui lòng cung cấp: room_name, room_code, room_password' });
  }

  const cleanCode = room_code.trim().toUpperCase();

  // Check code uniqueness
  const existing = db.prepare('SELECT id FROM rooms WHERE room_code = ?').get(cleanCode);
  if (existing) {
    return res.status(409).json({ error: `Mã phòng '${cleanCode}' đã được sử dụng` });
  }

  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(room_password, salt);
  const roomId = `room_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  db.prepare(`
    INSERT INTO rooms (id, room_code, room_name, room_password_hash, owner_id, is_global, provisioned_password)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(roomId, cleanCode, room_name, passwordHash, user.id, room_password);

  // Automatically grant creator full ALLOWED permissions with SSH access
  db.prepare(`
    INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
    VALUES (?, ?, 'ALLOWED', 0, 1, ?)
  `).run(roomId, user.id, user.id);

  logActivity(
    user,
    'ROOM_CREATED',
    { roomId, room_name, room_code: cleanCode },
    req.ip,
    'LOW'
  );

  if (ioInstance) {
    ioInstance.emit('room:created', {
      roomId,
      room_name,
      room_code: cleanCode,
      owner_name: user.full_name,
    });
    ioInstance.emit('room:updated', { roomId });
  }

  return res.status(201).json({
    message: 'Phòng ban đã được tạo thành công',
    room: {
      id: roomId,
      room_code: cleanCode,
      room_name,
      owner_id: user.id,
      is_global: 0,
      provisioned_password: room_password,
    },
  });
}

// 2. Room Lobby Listing with permission state
export function getLobbyRooms(req: AuthenticatedRequest, res: Response) {
  const user = req.user!;
  const allRooms = getRooms();

  const lobbyRooms = allRooms.map((room) => {
    const isOwner = room.owner_id === user.id;
    const isAdmin = user.role === 'SERVER_ADMIN';
    const isGlobal = room.is_global === 1;

    let permission = getUserRoomPermission(room.id, user.id);
    let status: 'ALLOWED' | 'PENDING' | 'KICKED' | 'NONE' = 'NONE';
    let isMuted = 0;
    let canSsh = 0;

    if (isGlobal || isAdmin || isOwner) {
      status = 'ALLOWED';
      canSsh = 1;
    } else if (permission) {
      status = permission.status;
      isMuted = permission.is_muted;
      canSsh = permission.can_ssh;
    }

    return {
      id: room.id,
      room_code: room.room_code,
      room_name: room.room_name,
      owner_name: room.owner_name,
      owner_username: room.owner_username,
      owner_id: room.owner_id,
      is_global: room.is_global,
      member_count: room.member_count,
      created_at: room.created_at,
      provisioned_password: (isAdmin || isOwner) ? room.provisioned_password : undefined,
      user_access: {
        status,
        is_muted: isMuted === 1,
        can_ssh: canSsh === 1,
        can_moderate: isAdmin || isOwner,
      },
    };
  });

  return res.json({ rooms: lobbyRooms });
}

// 3. Request Room Whitelist Access
export function requestRoomAccess(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const user = req.user!;

  const room = getRoomById(id);
  if (!room) {
    return res.status(404).json({ error: 'Không tìm thấy phòng ban' });
  }

  const existing = getUserRoomPermission(id, user.id);
  if (existing) {
    if (existing.status === 'ALLOWED') {
      return res.json({ message: 'Bạn đã có trong danh sách được phép vào phòng' });
    }
    if (existing.status === 'KICKED') {
      return res.status(403).json({ error: 'Bạn đã bị mời ra khỏi phòng bởi điều hành viên' });
    }
    return res.json({ message: 'Yêu cầu vào phòng đang chờ duyệt' });
  }

  db.prepare(`
    INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
    VALUES (?, ?, 'PENDING', 0, 0, NULL)
  `).run(id, user.id);

  logActivity(user, 'ROOM_ACCESS_REQUESTED', { roomId: id, room_code: room.room_code }, req.ip, 'LOW');

  if (ioInstance) {
    ioInstance.to(`room_${id}`).emit('room:access_requested', {
      roomId: id,
      user: { id: user.id, username: user.username, full_name: user.full_name },
    });
  }

  return res.json({ message: 'Đã gửi yêu cầu vào phòng tới Trưởng phòng' });
}

// 4. Enter Room (Direct entry if allowed, or Unlock & Save Permission if password provided)
export function enterRoom(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { room_password } = req.body;
  const user = req.user!;

  const room = getRoomById(id);
  if (!room) {
    return res.status(404).json({ error: 'Phòng không tồn tại' });
  }

  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;
  const isGlobal = room.is_global === 1;

  const permission = getUserRoomPermission(id, user.id);

  // If already allowed, owner, admin or global room -> pass directly without asking password!
  if (isGlobal || isAdmin || isOwner || (permission && permission.status === 'ALLOWED')) {
    return res.json({
      success: true,
      message: 'Tham gia phòng ban thành công.',
      room: {
        id: room.id,
        room_code: room.room_code,
        room_name: room.room_name,
        owner_id: room.owner_id,
        owner_name: room.owner_name,
        is_global: room.is_global,
      },
      user_state: {
        is_muted: permission?.is_muted === 1,
        can_ssh: isAdmin || isOwner || permission?.can_ssh === 1,
        is_moderator: isAdmin || isOwner,
      },
    });
  }

  if (permission && permission.status === 'KICKED') {
    return res.status(403).json({ error: 'Bạn đã bị mời ra khỏi phòng ban này bởi Trưởng phòng.' });
  }

  // Not yet allowed -> Must provide room password
  if (!room_password) {
    return res.status(400).json({ error: 'Vui lòng nhập mật khẩu phòng để mở khóa.' });
  }

  const isPassValid =
    bcrypt.compareSync(room_password, room.room_password_hash) ||
    (room.provisioned_password && room.provisioned_password === room_password);

  if (!isPassValid) {
    logActivity(user, 'ROOM_ENTRY_REJECTED', { roomId: id, reason: 'Invalid room password' }, req.ip, 'MEDIUM');
    return res.status(401).json({
      error: 'Mật khẩu phòng ban không chính xác.',
    });
  }

  // Dual-Lock Passed: SAVE PERMISSION PERMANENTLY FOR THIS ACCOUNT!
  db.prepare(`
    INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
    VALUES (?, ?, 'ALLOWED', 0, 0, ?)
    ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'ALLOWED'
  `).run(id, user.id, user.id);

  logActivity(user, 'ROOM_ENTRY_SUCCESS', { roomId: id, room_code: room.room_code }, req.ip, 'LOW');

  if (ioInstance) {
    ioInstance.emit('room:member_joined', {
      roomId: room.id,
      userId: user.id,
      username: user.username,
      full_name: user.full_name,
    });
    ioInstance.emit('room:updated', { roomId: room.id });
  }

  const updatedPerm = getUserRoomPermission(id, user.id);
  return res.json({
    success: true,
    message: 'Mở khóa thành công! Quyền truy cập phòng đã được lưu vĩnh viễn cho tài khoản của bạn.',
    room: {
      id: room.id,
      room_code: room.room_code,
      room_name: room.room_name,
      owner_id: room.owner_id,
      owner_name: room.owner_name,
      is_global: room.is_global,
    },
    user_state: {
      is_muted: updatedPerm?.is_muted === 1,
      can_ssh: isAdmin || isOwner || updatedPerm?.can_ssh === 1,
      is_moderator: isAdmin || isOwner,
    },
  });
}

// 4b. Join Room by Code and Password
export function joinRoomByCode(req: AuthenticatedRequest, res: Response) {
  const { room_code, room_password } = req.body;
  const user = req.user!;

  if (!room_code || !room_password) {
    return res.status(400).json({ error: 'Vui lòng nhập Mã phòng và Mật khẩu phòng' });
  }

  const cleanCode = room_code.trim().toUpperCase();
  const room = db.prepare(`
    SELECT r.*, u.full_name as owner_name, u.username as owner_username
    FROM rooms r
    JOIN users u ON r.owner_id = u.id
    WHERE r.room_code = ? OR r.id = ?
  `).get(cleanCode, cleanCode) as any;

  if (!room) {
    return res.status(404).json({ error: `Không tìm thấy phòng ban với mã '${cleanCode}'` });
  }

  const perm = getUserRoomPermission(room.id, user.id);
  if (perm && perm.status === 'KICKED') {
    return res.status(403).json({ error: 'Bạn đã bị mời ra khỏi phòng ban này bởi Trưởng phòng.' });
  }

  const isPassValid =
    bcrypt.compareSync(room_password, room.room_password_hash) ||
    (room.provisioned_password && room.provisioned_password === room_password);

  if (!isPassValid) {
    logActivity(user, 'ROOM_JOIN_BY_CODE_REJECTED', { room_code: cleanCode }, req.ip, 'MEDIUM');
    return res.status(401).json({ error: 'Mật khẩu phòng ban không chính xác.' });
  }

  // Save permission permanently
  db.prepare(`
    INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
    VALUES (?, ?, 'ALLOWED', 0, 0, ?)
    ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'ALLOWED'
  `).run(room.id, user.id, user.id);

  logActivity(user, 'ROOM_JOIN_BY_CODE_SUCCESS', { roomId: room.id, room_code: room.room_code }, req.ip, 'LOW');

  if (ioInstance) {
    ioInstance.emit('room:member_joined', {
      roomId: room.id,
      userId: user.id,
      username: user.username,
      full_name: user.full_name,
    });
    ioInstance.emit('room:updated', { roomId: room.id });
  }

  const updatedPerm = getUserRoomPermission(room.id, user.id);
  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;

  return res.json({
    success: true,
    message: `Đã kết nối và lưu quyền vào phòng '${room.room_name}' thành công!`,
    room: {
      id: room.id,
      room_code: room.room_code,
      room_name: room.room_name,
      owner_id: room.owner_id,
      owner_name: room.owner_name,
      is_global: room.is_global,
    },
    user_state: {
      is_muted: updatedPerm?.is_muted === 1,
      can_ssh: isAdmin || isOwner || updatedPerm?.can_ssh === 1,
      is_moderator: isAdmin || isOwner,
    },
  });
}

// 5. Room Moderation (Approve, Kick, Force Mute, Grant SSH)
export function moderateRoom(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { target_user_id, action } = req.body;
  const user = req.user!;

  const room = getRoomById(id);
  if (!room) {
    return res.status(404).json({ error: 'Phòng không tồn tại' });
  }

  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;

  if (!isAdmin && !isOwner) {
    return res.status(403).json({ error: 'Chỉ Trưởng phòng hoặc Quản trị viên mới có quyền điều hành phòng này' });
  }

  if (!target_user_id || !action) {
    return res.status(400).json({ error: 'Vui lòng cung cấp: target_user_id, action' });
  }

  switch (action) {
    case 'ALLOW': {
      db.prepare(`
        INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
        VALUES (?, ?, 'ALLOWED', 0, 0, ?)
        ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'ALLOWED', granted_by = ?
      `).run(id, target_user_id, user.id, user.id);
      break;
    }
    case 'KICK': {
      db.prepare(`
        INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
        VALUES (?, ?, 'KICKED', 0, 0, ?)
        ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'KICKED'
      `).run(id, target_user_id, user.id);

      if (ioInstance) {
        ioInstance.to(`room_${id}`).emit('room:kicked', { roomId: id, userId: target_user_id });
      }
      break;
    }
    case 'MUTE': {
      db.prepare(`
        UPDATE room_permissions SET is_muted = 1 WHERE room_id = ? AND user_id = ?
      `).run(id, target_user_id);

      if (ioInstance) {
        ioInstance.to(`room_${id}`).emit('room:force_mute', { roomId: id, userId: target_user_id, isMuted: true });
      }
      break;
    }
    case 'UNMUTE': {
      db.prepare(`
        UPDATE room_permissions SET is_muted = 0 WHERE room_id = ? AND user_id = ?
      `).run(id, target_user_id);

      if (ioInstance) {
        ioInstance.to(`room_${id}`).emit('room:force_mute', { roomId: id, userId: target_user_id, isMuted: false });
      }
      break;
    }
    case 'GRANT_SSH': {
      db.prepare(`
        UPDATE room_permissions SET can_ssh = 1 WHERE room_id = ? AND user_id = ?
      `).run(id, target_user_id);
      break;
    }
    case 'REVOKE_SSH': {
      db.prepare(`
        UPDATE room_permissions SET can_ssh = 0 WHERE room_id = ? AND user_id = ?
      `).run(id, target_user_id);
      break;
    }
    default:
      return res.status(400).json({ error: `Hành động không hợp lệ: ${action}` });
  }

  logActivity(
    user,
    'ROOM_MODERATION',
    { roomId: id, target_user_id, action },
    req.ip,
    action === 'KICK' ? 'MEDIUM' : 'LOW'
  );

  if (ioInstance) {
    ioInstance.to(`room_${id}`).emit('room:permission_updated', {
      roomId: id,
      targetUserId: target_user_id,
      action,
    });
    ioInstance.emit('room:updated', { roomId: id });
  }

  return res.json({ message: `Đã thực hiện thao tác '${action}' thành công.` });
}

// 6. Get Room Permissions / Whitelist
export function getRoomMembers(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;

  const room = getRoomById(id);
  if (!room) {
    return res.status(404).json({ error: 'Phòng không tồn tại' });
  }

  const permissions = getRoomPermissions(id);
  const permissionsWithOnline = permissions.map((m) => ({
    ...m,
    is_online: connectedUserSockets.has(m.user_id),
    is_owner: m.user_id === room.owner_id,
  }));

  return res.json({ members: permissionsWithOnline });
}

// 7. Get Complete Room Management Data (For Server Admin & Room Owners)
export function getRoomManagementData(req: AuthenticatedRequest, res: Response) {
  const user = req.user!;
  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = user.role === 'ROOM_OWNER';

  if (!isAdmin && !isOwner) {
    return res.status(403).json({ error: 'Chỉ Quản trị viên hoặc Trưởng phòng mới có quyền xem Quản lý phòng ban' });
  }

  const allRooms = getRooms();
  const visibleRooms = isAdmin ? allRooms : allRooms.filter((r) => r.owner_id === user.id);

  const roomsData = visibleRooms.map((room) => {
    // Fetch all members for this room
    const members = db.prepare(`
      SELECT rp.user_id, rp.status, rp.is_muted, rp.can_ssh, rp.granted_by, rp.updated_at,
             u.username, u.full_name, u.role, u.department, u.created_at as user_created_at
      FROM room_permissions rp
      JOIN users u ON rp.user_id = u.id
      WHERE rp.room_id = ?
      ORDER BY CASE WHEN rp.user_id = ? THEN 0 ELSE 1 END, u.full_name ASC
    `).all(room.id, room.owner_id) as any[];

    const membersWithOnline = members.map((m) => ({
      ...m,
      is_online: connectedUserSockets.has(m.user_id),
      is_owner: m.user_id === room.owner_id,
    }));

    return {
      id: room.id,
      room_code: room.room_code,
      room_name: room.room_name,
      owner_id: room.owner_id,
      owner_name: room.owner_name,
      owner_username: room.owner_username,
      owner_role: room.owner_role,
      is_owner_online: connectedUserSockets.has(room.owner_id),
      is_global: room.is_global,
      provisioned_password: room.provisioned_password || (room.is_global === 1 ? 'Global@123' : '********'),
      created_at: room.created_at,
      member_count: room.member_count,
      members: membersWithOnline,
    };
  });

  return res.json({ rooms: roomsData });
}

// 8. Update Room (Change Name, Password, or Owner)
export function updateRoom(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { room_name, room_password, owner_id } = req.body;
  const user = req.user!;

  const room = getRoomById(id);
  if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng ban' });

  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;
  if (!isAdmin && !isOwner) {
    return res.status(403).json({ error: 'Không có quyền cập nhật phòng này' });
  }

  if (room_name && room_name.trim()) {
    db.prepare('UPDATE rooms SET room_name = ? WHERE id = ?').run(room_name.trim(), id);
  }

  if (room_password && room_password.trim()) {
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(room_password.trim(), salt);
    db.prepare('UPDATE rooms SET room_password_hash = ?, provisioned_password = ? WHERE id = ?').run(hash, room_password.trim(), id);
  }

  if (owner_id && isAdmin) {
    db.prepare('UPDATE rooms SET owner_id = ? WHERE id = ?').run(owner_id, id);
    // Ensure new owner has ALLOWED in room_permissions
    db.prepare(`
      INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
      VALUES (?, ?, 'ALLOWED', 0, 1, ?)
      ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'ALLOWED', can_ssh = 1
    `).run(id, owner_id, user.id);
  }

  logActivity(user, 'ROOM_UPDATED', { roomId: id, room_name, hasPasswordUpdate: !!room_password }, req.ip, 'LOW');

  if (ioInstance) {
    ioInstance.emit('room:updated', { roomId: id });
  }

  return res.json({ message: 'Cập nhật thông tin phòng thành công' });
}

// 9. Delete Room
export function deleteRoom(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const user = req.user!;

  const room = getRoomById(id);
  if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng ban' });
  if (room.is_global === 1) return res.status(400).json({ error: 'Không thể xóa kênh truyền toàn công ty' });

  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;
  if (!isAdmin && !isOwner) return res.status(403).json({ error: 'Không có quyền xóa phòng ban này' });

  db.prepare('DELETE FROM room_permissions WHERE room_id = ?').run(id);
  db.prepare('DELETE FROM feed_posts WHERE room_id = ?').run(id);
  db.prepare('DELETE FROM messages WHERE room_id = ?').run(id);
  db.prepare('DELETE FROM rooms WHERE id = ?').run(id);

  logActivity(user, 'ROOM_DELETED', { roomId: id, room_code: room.room_code, room_name: room.room_name }, req.ip, 'MEDIUM');

  if (ioInstance) {
    ioInstance.emit('room:deleted', { roomId: id });
    ioInstance.emit('room:updated', { roomId: id });
  }

  return res.json({ message: `Đã xóa phòng ban '${room.room_name}' thành công` });
}

// 10. Add Member directly to Room
export function addMemberToRoom(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { user_id } = req.body;
  const user = req.user!;

  const room = getRoomById(id);
  if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng ban' });

  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;
  if (!isAdmin && !isOwner) return res.status(403).json({ error: 'Không có quyền thêm thành viên vào phòng này' });
  if (!user_id) return res.status(400).json({ error: 'Vui lòng cung cấp user_id' });

  db.prepare(`
    INSERT INTO room_permissions (room_id, user_id, status, is_muted, can_ssh, granted_by)
    VALUES (?, ?, 'ALLOWED', 0, 0, ?)
    ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'ALLOWED', granted_by = ?
  `).run(id, user_id, user.id, user.id);

  logActivity(user, 'ROOM_MEMBER_ADDED', { roomId: id, target_user_id: user_id }, req.ip, 'LOW');

  if (ioInstance) {
    ioInstance.emit('room:member_joined', { roomId: id, userId: user_id });
    ioInstance.emit('room:updated', { roomId: id });
  }

  return res.json({ message: 'Đã thêm thành viên vào phòng thành công' });
}
