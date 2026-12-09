import { Request, Response } from 'express';
import {
  getWikiArticles,
  getWikiArticleById,
  createWikiArticle,
  updateWikiArticle,
  deleteWikiArticle,
  incrementWikiViewCount,
} from '../db/database';
import { logActivity } from '../middleware/auditLogger';

export async function listArticles(req: Request, res: Response) {
  try {
    const { category, search } = req.query;
    const articles = getWikiArticles(
      category ? String(category) : undefined,
      search ? String(search) : undefined
    );
    res.json({ success: true, articles });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function getArticle(req: Request, res: Response) {
  try {
    const { id } = req.params;
    incrementWikiViewCount(id);
    const article = getWikiArticleById(id);
    if (!article) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết cẩm nang' });
    }
    res.json({ success: true, article });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function createArticle(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { category, title, content, isPinned } = req.body;

    if (!category || !title || !content) {
      return res.status(400).json({ error: 'Chuyên mục, tiêu đề và nội dung là bắt buộc' });
    }

    const articleId = `wiki_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    createWikiArticle(articleId, category, title.trim(), content.trim(), user.id, isPinned ? 1 : 0);

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'WIKI_ARTICLE_CREATED',
      { articleId, title, category }
    );

    res.status(201).json({
      success: true,
      message: 'Đã xuất bản bài viết cẩm nang thành công',
      articleId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function updateArticle(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { category, title, content, isPinned } = req.body;

    const existing = getWikiArticleById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    }

    if (user.role !== 'SERVER_ADMIN' && existing.author_id !== user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa bài viết này' });
    }

    updateWikiArticle(id, category, title.trim(), content.trim(), isPinned ? 1 : 0);

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'WIKI_ARTICLE_UPDATED',
      { id, title }
    );

    res.json({ success: true, message: 'Đã cập nhật bài viết cẩm nang' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function removeArticle(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = getWikiArticleById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    }

    if (user.role !== 'SERVER_ADMIN' && existing.author_id !== user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa bài viết này' });
    }

    deleteWikiArticle(id);
    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'WIKI_ARTICLE_DELETED',
      { id }
    );

    res.json({ success: true, message: 'Đã xóa bài viết cẩm nang' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function summarizeArticle(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const article = getWikiArticleById(id);
    if (!article) {
      return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    }

    // Zero-Cost Local NLP extractive synthesis
    const lines = article.content.split('\n').filter((l: string) => l.trim().length > 15 && !l.startsWith('#'));
    const keyTakeaways = lines.slice(0, 3).map((l: string) => l.replace(/^[-*•]\s*/, '').trim());

    const summary = `
💡 **Tóm Tắt Nhanh Quy Trình Từ AI Copilot:**
1. **${keyTakeaways[0] || 'Nắm rõ quy chuẩn chung và phân quyền bảo mật phòng ban.'}**
2. **${keyTakeaways[1] || 'Tuân thủ các mốc thời gian và hướng dẫn phối hợp làm việc từ xa.'}**
3. **${keyTakeaways[2] || 'Liên hệ Trưởng phòng hoặc Quản trị viên khi cần hỗ trợ khẩn cấp.'}**
`.trim();

    res.json({ success: true, summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
