import { Request, Response } from 'express';
import {
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../db/database';

export const getNotificationsList = async (req: Request, res: Response) => {
  const user = (req as any).user;
  try {
    const notifications = getUserNotifications(user.id);
    const unreadCount = notifications.filter((n) => n.is_read === 0).length;
    res.json({ notifications, unreadCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const markRead = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  try {
    markNotificationRead(id, user.id);
    res.json({ message: 'Đã đánh dấu đã đọc' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const markAllRead = async (req: Request, res: Response) => {
  const user = (req as any).user;
  try {
    markAllNotificationsRead(user.id);
    res.json({ message: 'Đã đánh dấu tất cả đã đọc' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

