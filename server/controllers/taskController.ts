import { Request, Response } from 'express';
import {
  getProjectTasks,
  getProjectTaskById,
  createProjectTask,
  updateTaskStatus,
  assignProjectTask,
  deleteProjectTask,
  addAuditLog,
  createNotification,
} from '../db/database';
import { getIo } from '../sockets/chatSocket';

export const listProjectTasks = async (req: Request, res: Response) => {
  const { roomId } = req.query;
  try {
    const tasks = getProjectTasks(roomId as string | undefined);
    res.json({ tasks });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const createNewTask = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { title, description, room_id, assignee_id, priority, due_date } = req.body;

  if (!title) {
    res.status(400).json({ error: 'Tiêu đề nhiệm vụ không được để trống.' });
    return;
  }

  try {
    const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    createProjectTask(
      taskId,
      room_id || null,
      user.id,
      assignee_id || null,
      title.trim(),
      description || '',
      priority || 'MEDIUM',
      due_date || null
    );

    // Notify assignee if specified
    if (assignee_id && assignee_id !== user.id) {
      createNotification(
        assignee_id,
        `🎯 Bạn được giao nhiệm vụ mới: ${title}`,
        `${user.full_name} vừa phân công cho bạn công việc mới trong bảng dự án.`,
        'POST',
        'tasks',
        taskId
      );
    }

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'CREATE_TASK',
      JSON.stringify({ taskId, title, assignee_id }),
      req.ip || '127.0.0.1',
      'LOW'
    );

    const io = getIo();
    if (io) {
      io.emit('task:new', {
        id: taskId,
        title,
        priority,
        creator_name: user.full_name,
        room_id,
      });
      io.emit('notification:refresh', { type: 'TASK' });
    }

    res.status(201).json({ message: 'Tạo nhiệm vụ thành công!', taskId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const changeTaskStatus = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;
  const { status } = req.body;

  if (!['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'].includes(status)) {
    res.status(400).json({ error: 'Trạng thái nhiệm vụ không hợp lệ.' });
    return;
  }

  try {
    updateTaskStatus(id, status);

    const io = getIo();
    if (io) {
      io.emit('task:status_changed', { id, status, updated_by: user.full_name });
    }

    res.json({ message: 'Cập nhật trạng thái nhiệm vụ thành công!', id, status });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const assignTask = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;
  const { assignee_id, due_date } = req.body;

  try {
    const existing = getProjectTaskById(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy nhiệm vụ.' });
      return;
    }

    const nextAssigneeId = assignee_id === undefined ? user.id : assignee_id || null;
    assignProjectTask(id, nextAssigneeId, due_date);
    const updated = getProjectTaskById(id);

    if (nextAssigneeId && nextAssigneeId !== user.id) {
      createNotification(
        nextAssigneeId,
        `🎯 Bạn được phân công nhiệm vụ: ${existing.title}`,
        `${user.full_name} vừa gán nhiệm vụ này cho bạn.`,
        'POST',
        'tasks',
        id
      );
    }

    const io = getIo();
    if (io) {
      io.emit('task:updated', {
        id,
        assignee_id: nextAssigneeId,
        assignee_name: updated?.assignee_name || null,
        due_date: updated?.due_date || null,
        updated_by: user.full_name,
      });
      if (nextAssigneeId && nextAssigneeId !== user.id) {
        io.emit('notification:refresh', { type: 'TASK' });
      }
    }

    res.json({ message: 'Cập nhật người phụ trách thành công!', task: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const removeTask = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  try {
    deleteProjectTask(id);

    const io = getIo();
    if (io) {
      io.emit('task:deleted', { id });
    }

    res.json({ message: 'Đã xóa nhiệm vụ thành công!' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

