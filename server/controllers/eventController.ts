import { Request, Response } from 'express';
import {
  getAllEvents,
  createEvent,
  deleteEvent,
  addAuditLog,
  broadcastNotification,
} from '../db/database';
import { getIo } from '../sockets/chatSocket';

export const getEventsList = async (req: Request, res: Response) => {
  try {
    const events = getAllEvents();
    res.json({ events });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const createNewEvent = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { title, description, event_date, location_room_id, category, is_important } = req.body;

  if (!title || !event_date) {
    res.status(400).json({ error: 'Tiêu đề và thời gian diễn ra sự kiện là bắt buộc.' });
    return;
  }

  // Only SERVER_ADMIN or ROOM_OWNER can create company events
  if (user.role !== 'SERVER_ADMIN' && user.role !== 'ROOM_OWNER') {
    res.status(403).json({ error: 'Chỉ Quản trị viên hoặc Trưởng phòng mới có quyền tạo lịch sự kiện.' });
    return;
  }

  try {
    const eventId = `event_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    createEvent(
      eventId,
      title,
      description || '',
      event_date,
      location_room_id || null,
      user.id,
      category || 'EVENT',
      is_important !== undefined ? (is_important ? 1 : 0) : 1
    );

    // Broadcast system notification to all users
    broadcastNotification(
      `🎉 Sự kiện mới: ${title}`,
      description || 'Ban quản trị vừa công bố một sự kiện/cuộc họp quan trọng mới trên lịch công ty.',
      'EVENT',
      'calendar',
      eventId
    );

    // Emit live socket event to all connected clients
    const io = getIo();
    if (io) {
      io.emit('calendar:new_event', {
        id: eventId,
        title,
        description,
        event_date,
        location_room_id,
        creator_name: user.full_name,
        category,
        is_important,
      });
      io.emit('notification:refresh', { type: 'EVENT' });
    }

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'CREATE_EVENT',
      JSON.stringify({ eventId, title, event_date }),
      req.ip || '127.0.0.1',
      'LOW'
    );

    res.status(201).json({ message: 'Tạo sự kiện thành công!', eventId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const removeEvent = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  try {
    deleteEvent(id);

    const io = getIo();
    if (io) {
      io.emit('calendar:delete_event', { id });
    }

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'DELETE_EVENT',
      JSON.stringify({ eventId: id }),
      req.ip || '127.0.0.1',
      'LOW'
    );

    res.json({ message: 'Đã xóa sự kiện thành công!' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

