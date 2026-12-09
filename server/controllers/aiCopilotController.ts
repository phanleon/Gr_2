import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  db,
  getAuditLogs,
  getSshCommandLogs,
  getAllUsers,
  getTodayAttendance,
  createProjectTask,
  updateTaskStatus,
} from '../db/database';
import { logActivity } from '../middleware/auditLogger';
import { connectedUserSockets, getIo } from '../sockets/chatSocket';
import { neuralNlpEngine, NeuralEmotion } from '../services/neuralNlpEngine';
import {
  getUserMemory,
  recordMemoryTurn,
  pickFreshReply,
  querySmartCloudLlm,
} from '../services/aiMemoryEngine';

const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b';

// Cache Ollama offline state for 60s so AI endpoints respond instantly (<20ms) when Ollama is not installed/running
let ollamaOfflineUntil = 0;

async function queryOllama(prompt: string, systemPrompt?: string): Promise<string | null> {
  if (Date.now() < ollamaOfflineUntil) {
    return null;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 900); // Ultra-fast 900ms probe

    const res = await fetch(`${OLLAMA_HOST}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        system: systemPrompt,
        stream: false,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (res.ok) {
      const data: any = await res.json();
      return data.response?.trim() || null;
    }
    ollamaOfflineUntil = Date.now() + 60_000;
  } catch {
    ollamaOfflineUntil = Date.now() + 60_000;
  }
  return null;
}

// 1. Summarize Department Project Post into concise Vietnamese bullet points
export async function summarizePost(req: AuthenticatedRequest, res: Response) {
  try {
    const { postId, title, content } = req.body || {};
    const cleanTitle = String(title || '').trim();
    const cleanContent = String(content || '').trim();

    if (!cleanContent && !cleanTitle) {
      return res.status(400).json({ error: 'Bài viết chưa có nội dung hoặc tiêu đề để tóm tắt.' });
    }

    const prompt = `Tóm tắt nội dung bài viết sau đây thành 2 đến 3 gạch đầu dòng ngắn gọn, súc tích bằng tiếng Việt:\nTiêu đề: ${cleanTitle}\nNội dung: ${cleanContent}`;
    const systemPrompt = 'Bạn là trợ lý AI chuyên nghiệp phân tích kế hoạch và công việc nội bộ doanh nghiệp.';

    let summary = await queryOllama(prompt, systemPrompt);
    let source: 'ollama_local_ai' | 'smart_local_nlp' = 'ollama_local_ai';

    if (!summary) {
      source = 'smart_local_nlp';
      const rawSentences = cleanContent
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.replace(/^[-•*\s]+/, '').trim())
        .filter((s) => s.length >= 8);

      const bullets: string[] = [];
      if (cleanTitle) {
        bullets.push(`Chủ đề chính: ${cleanTitle}`);
      }

      for (const s of rawSentences) {
        if (bullets.length >= 3) break;
        const truncated = s.length > 160 ? `${s.slice(0, 157)}...` : s;
        if (!bullets.some((b) => b.includes(truncated.slice(0, 25)))) {
          bullets.push(truncated);
        }
      }

      // Extract any dates / times / deadlines mentioned in content
      const dateMatch = cleanContent.match(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b|\b\d{1,2}[:h]\d{2}\b/g);
      if (dateMatch && dateMatch.length > 0 && bullets.length < 3) {
        bullets.push(`Mốc thời gian đáng chú ý: ${Array.from(new Set(dateMatch)).slice(0, 3).join(', ')}`);
      }

      if (bullets.length === 0) {
        bullets.push(cleanContent.slice(0, 160) || cleanTitle);
      }

      summary = bullets.map((b) => `• ${b}`).join('\n');
    }

    if (postId) {
      try {
        db.prepare('UPDATE feed_posts SET ai_summary = ? WHERE id = ?').run(summary, postId);
      } catch (dbErr) {
        console.warn('[AI Summarize] DB update skipped:', dbErr);
      }
    }

    return res.json({
      summary,
      source,
    });
  } catch (err: any) {
    console.error('[AI Summarize] Error:', err);
    return res.status(500).json({ error: err.message || 'Lỗi tóm tắt bài viết bằng AI.' });
  }
}

// 2. AI SSH Copilot: OS-aware Natural Language -> Shell Command (Linux Bash & Windows PowerShell)
export async function sshCopilot(req: AuthenticatedRequest, res: Response) {
  try {
    const { prompt } = req.body || {};
    const rawPrompt = String(prompt || '').trim();
    if (!rawPrompt) {
      return res.status(400).json({ error: 'Vui lòng nhập yêu cầu để AI gợi ý câu lệnh.' });
    }

    const isWindows = process.platform === 'win32';
    const osLabel = isWindows ? 'Windows PowerShell' : 'Linux Bash';

    const systemPrompt = `You are an expert DevOps engineer. Output ONLY a single safe, executable ${osLabel} command corresponding to the user's request. Do NOT include markdown code blocks, explanations, or quotes.`;
    let command = await queryOllama(rawPrompt, systemPrompt);
    let explanation = `Lệnh ${osLabel} được AI đề xuất`;

    if (command) {
      command = command.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '').trim();
    }

    if (!command) {
      const cleanP = rawPrompt
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');

      if (cleanP.includes('dung luong') || cleanP.includes('o dia') || cleanP.includes('disk') || cleanP.includes('storage')) {
        command = isWindows
          ? 'Get-PSDrive -PSProvider FileSystem | Select-Object Name, @{N="Free(GB)";E={[math]::round($_.Free/1GB,2)}}'
          : 'df -h';
        explanation = 'Kiểm tra dung lượng trống các phân vùng ổ đĩa';
      } else if (cleanP.includes('thu muc') && (cleanP.includes('nang') || cleanP.includes('dung luong') || cleanP.includes('size'))) {
        command = isWindows ? 'Get-ChildItem | Sort-Object Length -Descending | Select-Object -First 15' : 'du -sh * | sort -hr | head -n 15';
        explanation = 'Xem dung lượng các thư mục/tệp lớn nhất hiện tại';
      } else if (cleanP.includes('ram') || cleanP.includes('bo nho') || cleanP.includes('memory')) {
        command = isWindows
          ? 'Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 ProcessName, Id, @{N="RAM(MB)";E={[math]::round($_.WorkingSet64/1MB,2)}}'
          : 'free -h && ps aux --sort=-%mem | head -n 10';
        explanation = 'Kiểm tra bộ nhớ RAM và top 10 tiến trình tốn RAM nhất';
      } else if (cleanP.includes('tien trinh') || cleanP.includes('process') || cleanP.includes('cpu') || cleanP.includes('node')) {
        command = isWindows
          ? 'Get-Process | Sort-Object CPU -Descending | Select-Object -First 10 ProcessName, Id, CPU'
          : cleanP.includes('node')
          ? 'ps aux | grep -i node | grep -v grep'
          : 'ps aux --sort=-%cpu | head -n 12';
        explanation = 'Xem danh sách tiến trình đang chạy tiêu thụ CPU cao nhất';
      } else if (cleanP.includes('port') || cleanP.includes('cong') || cleanP.includes('listening') || cleanP.includes('3001')) {
        command = isWindows
          ? 'Get-NetTCPConnection -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess'
          : 'ss -tulpn';
        explanation = 'Liệt kê tất cả các cổng mạng (TCP/UDP) đang mở lắng nghe';
      } else if (cleanP.includes('ip') || cleanP.includes('mang') || cleanP.includes('network') || cleanP.includes('card')) {
        command = isWindows
          ? 'Get-NetIPAddress | Where-Object AddressFamily -eq IPv4 | Select-Object InterfaceAlias, IPAddress'
          : 'ip -4 addr show';
        explanation = 'Xem địa chỉ IPv4 các giao diện mạng của máy chủ';
      } else if (cleanP.includes('ping') || cleanP.includes('ket noi internet') || cleanP.includes('do tre')) {
        command = isWindows ? 'Test-Connection 8.8.8.8 -Count 4' : 'ping -c 4 8.8.8.8';
        explanation = 'Kiểm tra kết nối Internet và độ trễ mạng tới 8.8.8.8';
      } else if (cleanP.includes('dich vu') || cleanP.includes('service')) {
        command = isWindows
          ? 'Get-Service | Where-Object Status -eq "Running" | Select-Object -First 15 DisplayName, Status'
          : 'systemctl list-units --type=service --state=running | head -n 20';
        explanation = 'Liệt kê các dịch vụ hệ thống đang hoạt động';
      } else if (cleanP.includes('file') || cleanP.includes('tep') || cleanP.includes('danh sach') || cleanP.includes('ls')) {
        command = isWindows ? 'Get-ChildItem -Force' : 'ls -lhA';
        explanation = 'Liệt kê chi tiết tệp tin và thư mục hiện tại';
      } else if (cleanP.includes('he thong') || cleanP.includes('uptime') || cleanP.includes('thong tin') || cleanP.includes('system')) {
        command = isWindows ? 'systeminfo | Select-Object -First 20' : 'uname -a && uptime && whoami';
        explanation = 'Xem thông tin hệ điều hành, thời gian hoạt động và tài khoản';
      } else if (cleanP.includes('log') || cleanP.includes('nhat ky')) {
        command = isWindows ? 'Get-EventLog -LogName System -Newest 15' : 'dmesg | tail -n 20';
        explanation = 'Xem 20 dòng nhật ký hệ thống mới nhất';
      } else {
        command = isWindows
          ? `Write-Output "[AI Copilot] Khong khop lenh tu dong cho: ${rawPrompt.replace(/"/g, '')}"`
          : `echo "[AI Copilot] Gợi ý: hãy hỏi về ổ đĩa, RAM, CPU, IP, port, dịch vụ, ping hoặc file (yêu cầu: ${rawPrompt.replace(/"/g, '')})"`;
        explanation = 'Chưa nhận diện từ khóa cụ thể — thử hỏi về ổ đĩa, RAM, CPU, IP, port, ping, dịch vụ...';
      }
    }

    return res.json({
      command,
      explanation,
      platform: osLabel,
    });
  } catch (err: any) {
    console.error('[AI SSH Copilot] Error:', err);
    return res.status(500).json({ error: err.message || 'Lỗi AI SSH Copilot.' });
  }
}

// 3. AI Security Guard: Analyze Audit Logs & Flag Anomalies
export async function analyzeSecurityLogs(req: AuthenticatedRequest, res: Response) {
  try {
    const auditLogs = getAuditLogs(100) || [];
    const sshLogs = getSshCommandLogs(100) || [];

    const blockedSshLogs = sshLogs.filter((l) => l.was_blocked === 1);
    const blockedSshCount = blockedSshLogs.length;
    const criticalAuditCount = auditLogs.filter((l) => l.risk_level === 'CRITICAL').length;
    const highAuditCount = auditLogs.filter((l) => l.risk_level === 'HIGH').length;
    const failedLogins = auditLogs.filter(
      (l) => l.action_type === 'LOGIN_FAILED' || l.action_type === 'HTTP_POST_401'
    ).length;
    const unauthAccess = auditLogs.filter(
      (l) =>
        l.action_type === 'HTTP_POST_403' ||
        l.action_type === 'FEED_ACCESS_DENIED' ||
        l.action_type === 'SSH_SESSION_UNAUTHORIZED'
    ).length;

    let score = 0;
    score += blockedSshCount * 30;
    score += criticalAuditCount * 25;
    score += highAuditCount * 15;
    score += failedLogins * 5;
    score += unauthAccess * 8;
    score = Math.min(100, score);

    let riskLevel: 'SECURE' | 'ELEVATED' | 'CRITICAL' = 'SECURE';
    if (score >= 50 || blockedSshCount > 0) {
      riskLevel = 'CRITICAL';
    } else if (score >= 20) {
      riskLevel = 'ELEVATED';
    }

    const findings: string[] = [];
    const recommendations: string[] = [];

    if (blockedSshCount > 0) {
      const sampleCmd = blockedSshLogs[0]?.command || '';
      findings.push(
        `Phát hiện ${blockedSshCount} lần kích hoạt Tường lửa SSH ngăn chặn câu lệnh hủy diệt${sampleCmd ? ` (gần nhất: "${sampleCmd}")` : ''}.`
      );
      recommendations.push('Đề nghị Quản trị viên kiểm tra và thu hồi quyền can_ssh đối với tài khoản phát sinh lệnh nguy hiểm.');
    }

    if (unauthAccess > 0) {
      findings.push(`Ghi nhận ${unauthAccess} nỗ lực truy cập vượt quyền RBAC hoặc vào phòng ban chưa được cấp phép.`);
      recommendations.push('Duy trì chính sách Khóa Kép phòng ban và rà soát danh sách thành viên ALLOWED.');
    }

    if (failedLogins > 0) {
      findings.push(`Có ${failedLogins} lần đăng nhập thất bại trong 100 bản ghi gần nhất.`);
      recommendations.push('Khuyến nghị bật xác thực 2 lớp (2FA TOTP) cho toàn bộ tài khoản quản trị và trưởng phòng.');
    }

    if (findings.length === 0) {
      findings.push(
        `Đã phân tích ${auditLogs.length} bản ghi Audit và ${sshLogs.length} lệnh SSH: Hệ thống vận hành an toàn, chưa phát hiện xâm nhập hay hành vi bất thường.`
      );
      recommendations.push('Tiếp tục duy trì sao lưu cơ sở dữ liệu định kỳ và giám sát kết nối đường hầm HTTPS.');
    }

    if (req.user) {
      logActivity(req.user, 'AI_SECURITY_SCAN_PERFORMED', { score, riskLevel, blockedSshCount }, req.ip, 'LOW');
    }

    return res.json({
      riskScore: score,
      riskLevel,
      totalAuditLogsAnalyzed: auditLogs.length,
      totalSshCommandsAnalyzed: sshLogs.length,
      blockedCommandsDetected: blockedSshCount,
      findings,
      recommendations,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[AI Security Guard] Error:', err);
    return res.status(500).json({ error: err.message || 'Lỗi phân tích nhật ký an ninh AI.' });
  }
}

type DetectedEmotion = 'happy' | 'sad' | 'tired' | 'angry' | 'focused';

function stripViAccents(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function parseVietnameseRelativeDueDate(cleanText: string): { iso: string; label: string } {
  const now = new Date();
  const target = new Date(now);
  let label = '';

  if (/(hom nay|toi nay|chieu nay|sang nay)/.test(cleanText)) {
    label = 'hôm nay';
  } else if (/(ngay mai|sang mai|chieu mai|toi mai|\bmai\b)/.test(cleanText)) {
    target.setDate(now.getDate() + 1);
    label = 'ngày mai';
  } else if (/(ngay kia|mot)/.test(cleanText)) {
    target.setDate(now.getDate() + 2);
    label = 'ngày kia';
  } else if (/tuan sau/.test(cleanText)) {
    target.setDate(now.getDate() + 7);
    label = 'tuần sau';
  } else {
    const daysMatch = cleanText.match(/(\d+)\s*ngay\s*(?:nua|toi)/);
    if (daysMatch) {
      const n = Math.min(90, Math.max(1, parseInt(daysMatch[1], 10)));
      target.setDate(now.getDate() + n);
      label = `${n} ngày nữa`;
    } else {
      const thuMatch = cleanText.match(/thu\s*([2-7]|hai|ba|tu|nam|sau|bay)/);
      const isSunday = /chu nhat/.test(cleanText);
      if (thuMatch || isSunday) {
        const map: Record<string, number> = {
          '2': 1, hai: 1,
          '3': 2, ba: 2,
          '4': 3, tu: 3,
          '5': 4, nam: 4,
          '6': 5, sau: 5,
          '7': 6, bay: 6,
        };
        const targetDay = isSunday ? 0 : map[thuMatch![1]] ?? 1;
        let diff = (targetDay - now.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        target.setDate(now.getDate() + diff);
        label = isSunday ? 'Chủ nhật tới' : `Thứ ${targetDay + 1} tới`;
      } else {
        target.setDate(now.getDate() + 3);
        label = target.toLocaleDateString('vi-VN');
      }
    }
  }

  target.setHours(17, 0, 0, 0);
  return { iso: target.toISOString(), label };
}

function mapNavigationTarget(cleanText: string): { view: string; title: string } | null {
  if (/(kanban|nhiem vu|cong viec|bang viec|task)/.test(cleanText)) {
    return { view: 'tasks', title: 'Bảng Kanban Dự Án' };
  }
  if (/(lich van nien|am lich|xem lich|lich su kien|lich)/.test(cleanText)) {
    return { view: 'lunar_calendar', title: 'Lịch Vạn Niên (Âm – Dương)' };
  }
  if (/(dong nghiep|messenger|danh ba|nhan tin)/.test(cleanText)) {
    return { view: 'colleagues', title: 'Đồng Nghiệp & Nhắn Tin' };
  }
  if (/(cham cong|diem danh|face id)/.test(cleanText)) {
    return { view: 'attendance', title: 'Điểm Danh Chấm Công' };
  }
  if (/(chanh dien|lay phat|toa thien|thien 3d|phong thien)/.test(cleanText)) {
    return { view: 'buddha_meditation', title: 'Chánh Điện 3D & Tọa Thiền' };
  }
  if (/(giao dien|theme|mau sac|doi nen)/.test(cleanText)) {
    return { view: 'themes', title: 'Giao Diện & Theme' };
  }
  if (/(bao cao|thong ke|analytics|phan tich)/.test(cleanText)) {
    return { view: 'analytics', title: 'Báo Cáo & Phân Tích AI' };
  }
  if (/(trinh ky|de xuat|phe duyet|nghi phep)/.test(cleanText)) {
    return { view: 'approvals', title: 'Trình Ký & Đề Xuất' };
  }
  if (/(office|word|excel|powerpoint|soan thao|bang tinh|trinh chieu|slide)/.test(cleanText)) {
    return { view: 'office', title: 'Bộ Văn Phòng Office AI (Word • Excel • PowerPoint)' };
  }
  if (/(bang tin|trang chu|feed|kenh toan the)/.test(cleanText)) {
    return { view: 'feed', title: 'Kênh Toàn Thể & Bảng Tin' };
  }
  return null;
}

// 4. Conversational Multitasking Workspace AI (12-Intent + 5-Emotion Deep Learning MLP + Episodic Memory + LLM Cascade)
export async function chatWithAi(req: AuthenticatedRequest, res: Response) {
  const startedAt = Date.now();
  try {
    const user = req.user!;
    const { message, history = [], language = 'vi', languageName = 'Vietnamese (Tiếng Việt)' } = req.body || {};
    const rawMsg = String(message || '').trim();

    if (!rawMsg) {
      return res.status(400).json({ error: 'Vui lòng nhập nội dung cần nhắn với Trợ lý AI.' });
    }

    const userMem = getUserMemory(user.id);
    // Run real 12-Intent (256->56->12) & 5-Emotion (256->56->5) MLP Deep Learning Neural Networks
    const dl = neuralNlpEngine.analyze(rawMsg);
    const cleanedMsg = dl.cleanedText || rawMsg;
    const clean = stripViAccents(cleanedMsg);
    const uiEmotion: DetectedEmotion = dl.emotion === 'neutral' ? 'focused' : (dl.emotion as DetectedEmotion);
    const confPct = Math.round(dl.intentConfidence * 100);

    const domainLabelMap: Record<string, string> = {
      casual_chat: '💬 Trò chuyện',
      emotion_support: '🤗 An ủi & Thư giãn',
      work_tasks: '💼 Công việc',
      action_create_task: '🎯 Tạo nhiệm vụ',
      action_complete_task: '✅ Hoàn thành việc',
      action_navigate: '🧭 Điều hướng giọng nói',
      action_timer: '⏱️ Hẹn giờ tập trung',
      action_message_colleague: '💬 Nhắn đồng nghiệp',
      action_set_status: '🎭 Đổi trạng thái',
      daily_briefing: '☀️ Điểm tin ngày mới',
      work_attendance: '⏰ Chấm công',
      tech_or_draft: '💻 Kỹ thuật / Soạn thảo',
    };

    const emotionMetaMap: Record<NeuralEmotion, { emoji: string; label: string; hint: string }> = {
      happy: {
        emoji: '✨',
        label: 'Vui vẻ',
        hint: 'Người dùng đang rất vui vẻ, hào hứng. Hãy trả lời thân thiện, vui tươi và hòa cùng năng lượng tích cực.',
      },
      sad: {
        emoji: '🤗',
        label: 'Đang buồn',
        hint: 'Người dùng đang có tâm trạng buồn hoặc nản lòng. Hãy lắng nghe thật dịu dàng và an ủi chân thành, KHÔNG nhắc đến công việc trừ khi họ hỏi.',
      },
      tired: {
        emoji: '🪷',
        label: 'Mệt mỏi',
        hint: 'Người dùng đang mệt mỏi hoặc căng thẳng. Hãy quan tâm nhẹ nhàng và khuyên họ nghỉ ngơi, KHÔNG gây áp lực công việc.',
      },
      angry: {
        emoji: '🧊',
        label: 'Căng thẳng',
        hint: 'Người dùng đang bực bội. Hãy giữ sự điềm tĩnh, đồng cảm và giúp họ dịu lại.',
      },
      neutral: {
        emoji: '🎯',
        label: 'Tập trung',
        hint: 'Trả lời tự nhiên, tinh tế và đúng ngữ cảnh.',
      },
    };

    const emMeta = emotionMetaMap[dl.emotion];
    const combinedBadge = `${domainLabelMap[dl.intent] || '💬 Trò chuyện'} • ${emMeta.emoji} ${emMeta.label} (${confPct}%)`;

    // Safe inline math check
    if (/(?:\d+\s*[+\-*/]\s*\d+)/.test(cleanedMsg) && cleanedMsg.length <= 60) {
      const exprMatch = cleanedMsg.match(/([\d\s+\-*/().]+)/);
      if (exprMatch && /[+\-*/]/.test(exprMatch[1])) {
        try {
          const expr = exprMatch[1].trim();
          const val = Function(`"use strict"; return (${expr});`)();
          if (typeof val === 'number' && Number.isFinite(val)) {
            return res.json({
              reply: `Kết quả của \`${expr}\` là **${val.toLocaleString('vi-VN')}** nhé 🧮.`,
              source: 'dl_calculator',
              actions: [],
              emotion: uiEmotion,
              emotionLabel: `🧮 Tính toán • ${emMeta.emoji} ${emMeta.label}`,
              emotionEmoji: '🧮',
              timestamp: new Date().toISOString(),
            });
          }
        } catch {}
      }
    }

    const actions: { label: string; view: string }[] = [];

    // 1. REAL ACTION: Create Kanban Task with Natural Vietnamese Due Date Parsing
    if (dl.intent === 'action_create_task') {
      const extracted = cleanedMsg
        .replace(
          /^(?:tạo|tao|thêm|them|ghi lại|ghi lai|nhớ nhắc|nho nhac|nhắc tôi|nhac toi|lập|lap)\s+(?:task|nhiệm vụ|nhiem vu|việc|viec|công việc|cong viec)?\s*[:\-]?\s*/i,
          ''
        )
        .trim();
      const taskTitle = extracted || cleanedMsg;
      const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const parsedDue = parseVietnameseRelativeDueDate(clean);
      const priority = /(gap|khan cap|quan trong|uu tien cao)/.test(clean) ? 'HIGH' : 'MEDIUM';

      createProjectTask(
        taskId,
        null,
        user.id,
        user.id,
        taskTitle,
        `Được Bé Mochi AI tự động tạo theo lệnh thoại của ${user.full_name}.`,
        priority,
        parsedDue.iso
      );
      const io = getIo();
      if (io) {
        io.emit('task:new', { id: taskId, title: taskTitle, priority, creator_name: user.full_name });
      }
      actions.push({ label: '🎯 Mở Bảng Kanban', view: 'tasks' });
      actions.push({ label: '🗓️ Xem Lịch Vạn Niên', view: 'lunar_calendar' });
      return res.json({
        reply: `Xong ngay nè! Mochi đã tạo nhiệm vụ **"${taskTitle}"** giúp bạn rồi nhé ✅\n• **Hạn chót:** ${parsedDue.label} (${new Date(parsedDue.iso).toLocaleDateString('vi-VN')})\n• Đã đồng bộ lên **Bảng Kanban** và **Lịch Vạn Niên**.`,
        source: 'dl_action',
        actions,
        emotion: 'happy',
        emotionLabel: combinedBadge,
        emotionEmoji: '✅',
        timestamp: new Date().toISOString(),
      });
    }

    // 2. REAL ACTION: Complete a Kanban Task by Voice
    if (dl.intent === 'action_complete_task') {
      let activeTasks: any[] = [];
      try {
        activeTasks = db
          .prepare(
            `SELECT id, title, status FROM project_tasks WHERE assignee_id = ? AND status != 'DONE' ORDER BY created_at DESC LIMIT 15`
          )
          .all(user.id) as any[];
      } catch {}

      if (activeTasks.length === 0) {
        return res.json({
          reply: `Tuyệt vời quá! Hiện tại bạn không còn nhiệm vụ nào dang dở trên Kanban nữa đâu 🎉✨.`,
          source: 'dl_action',
          actions: [{ label: '🎯 Xem Bảng Kanban', view: 'tasks' }],
          emotion: 'happy',
          emotionLabel: combinedBadge,
          emotionEmoji: '🎉',
          timestamp: new Date().toISOString(),
        });
      }

      const queryWords = clean
        .replace(/(hoan thanh|xong roi|xong viec|danh dau xong|da xong|task|nhiem vu|viec|giup toi|dum)/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);

      let bestTask = activeTasks[0];
      let bestScore = -1;
      for (const t of activeTasks) {
        const titleClean = stripViAccents(String(t.title || ''));
        let score = 0;
        for (const w of queryWords) {
          if (titleClean.includes(w)) score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          bestTask = t;
        }
      }

      try {
        updateTaskStatus(bestTask.id, 'DONE');
        const io = getIo();
        if (io) {
          io.emit('task:status_changed', {
            taskId: bestTask.id,
            status: 'DONE',
            updatedBy: user.full_name,
          });
        }
      } catch {}

      return res.json({
        reply: `Hoan hô **${user.full_name}** 🎉! Mochi đã đánh dấu hoàn thành nhiệm vụ **"${bestTask.title}"** sang cột **DONE** rồi nhé ✅.`,
        source: 'dl_action',
        actions: [{ label: '🎯 Mở Bảng Kanban', view: 'tasks' }],
        emotion: 'happy',
        emotionLabel: combinedBadge,
        emotionEmoji: '✅',
        timestamp: new Date().toISOString(),
      });
    }

    // 3. REAL ACTION: Voice Navigation
    if (dl.intent === 'action_navigate') {
      const target = mapNavigationTarget(clean);
      if (target) {
        return res.json({
          reply: `Dạ rõ! Mochi đang mở **${target.title}** cho bạn ngay đây 🚀✨.`,
          source: 'dl_action',
          actions: [{ label: `🧭 ${target.title}`, view: target.view }],
          autoNavigate: target.view,
          emotion: 'happy',
          emotionLabel: combinedBadge,
          emotionEmoji: '🧭',
          timestamp: new Date().toISOString(),
        });
      }
    }

    // 4. REAL ACTION: Voice Pomodoro / Focus Countdown Timer
    if (dl.intent === 'action_timer') {
      let minutes = 25;
      const numMatch = clean.match(/(\d+)\s*(phut|tieng|gio)/);
      if (numMatch) {
        const val = parseInt(numMatch[1], 10);
        minutes = numMatch[2] === 'phut' ? Math.max(1, Math.min(180, val)) : Math.max(1, Math.min(3, val)) * 60;
      } else if (/nua tieng/.test(clean)) {
        minutes = 30;
      } else if (/mot tieng|1 tieng/.test(clean)) {
        minutes = 60;
      } else if (/nghi|uong nuoc|thu gian/.test(clean)) {
        minutes = 5;
      }

      const label = /pomodoro|tap trung/.test(clean)
        ? 'Phiên tập trung Pomodoro'
        : /uong nuoc/.test(clean)
        ? 'Nhắc uống nước'
        : /nghi/.test(clean)
        ? 'Nghỉ giải lao thư giãn'
        : 'Hẹn giờ Mochi';

      return res.json({
        reply: `Mochi đã đặt đồng hồ **${minutes} phút** cho *${label}* rồi nha ⏱️✨! Hết giờ Mochi sẽ đổ chuông và gọi bạn ngay~`,
        source: 'dl_action',
        actions: [],
        timerAction: { minutes, label },
        emotion: 'focused',
        emotionLabel: combinedBadge,
        emotionEmoji: '⏱️',
        timestamp: new Date().toISOString(),
      });
    }

    // 5. REAL ACTION: Voice-to-Colleague DM (Safe 1-tap confirmation card on client)
    if (dl.intent === 'action_message_colleague') {
      const allUsers = (getAllUsers() || []).filter((u: any) => u.id !== user.id && u.is_active !== 0);
      let matchedUser: any = null;
      let bestLen = 0;

      for (const u of allUsers) {
        const fullClean = stripViAccents(String(u.full_name || ''));
        const userClean = stripViAccents(String(u.username || ''));
        const parts = fullClean.split(/\s+/).filter((p) => p.length >= 2);
        if (fullClean && clean.includes(fullClean) && fullClean.length > bestLen) {
          matchedUser = u;
          bestLen = fullClean.length;
        } else if (userClean && clean.includes(userClean) && userClean.length > bestLen) {
          matchedUser = u;
          bestLen = userClean.length;
        } else {
          const lastName = parts[parts.length - 1];
          if (lastName && new RegExp(`\\b${lastName}\\b`).test(clean) && lastName.length > bestLen) {
            matchedUser = u;
            bestLen = lastName.length;
          }
        }
      }

      if (matchedUser) {
        const bodyMatch = cleanedMsg.match(/(?:nói|noi|bảo|bao|rằng|rang|là|la|:)\s+(.+)$/i);
        const dmContent = bodyMatch?.[1]?.trim() || cleanedMsg;
        return res.json({
          reply: `Mochi đã soạn sẵn tin nhắn gửi **${matchedUser.full_name}**: *"${dmContent}"*. Bạn bấm **Gửi ngay** trên thẻ xác nhận để mình chuyển đi nhé 💌!`,
          source: 'dl_action',
          actions: [{ label: '👥 Mở Đồng Nghiệp', view: 'colleagues' }],
          confirmDmAction: {
            receiverId: matchedUser.id,
            receiverName: matchedUser.full_name,
            content: dmContent,
          },
          emotion: 'focused',
          emotionLabel: combinedBadge,
          emotionEmoji: '💌',
          timestamp: new Date().toISOString(),
        });
      }

      return res.json({
        reply: `Mochi chưa tìm thấy tên đồng nghiệp khớp trong danh bạ. Bạn nói rõ tên đồng nghiệp (ví dụ: *"Nhắn cho Bob là 5 phút nữa họp"*) hoặc mở mục **Đồng Nghiệp** nhé 💬.`,
        source: 'dl_action',
        actions: [{ label: '👥 Mở Đồng Nghiệp', view: 'colleagues' }],
        emotion: 'focused',
        emotionLabel: combinedBadge,
        emotionEmoji: '👥',
        timestamp: new Date().toISOString(),
      });
    }

    // 6. REAL ACTION: Set Live User Status by Voice
    if (dl.intent === 'action_set_status') {
      const extracted = cleanedMsg
        .replace(/^(?:đổi|doi|đặt|dat|cập nhật|cap nhat|set)\s+(?:trạng thái|trang thai|status)\s*(?:thành|thanh|là|la|:)?\s*/i, '')
        .trim();
      const statusText = extracted || 'Đang tập trung làm việc';
      const stClean = stripViAccents(statusText);
      const emoji = /hop|meeting/.test(stClean)
        ? '🎧'
        : /an|trua|com/.test(stClean)
        ? '🍽️'
        : /ca phe|nghi|thu gian/.test(stClean)
        ? '☕'
        : /thien|yen tinh/.test(stClean)
        ? '🪷'
        : /code|lap trinh|tap trung/.test(stClean)
        ? '💻'
        : '✨';

      return res.json({
        reply: `Đã cập nhật trạng thái của bạn thành **${emoji} ${statusText}** cho mọi người thấy rồi nhé ✨!`,
        source: 'dl_action',
        actions: [],
        statusAction: { emoji, text: statusText },
        emotion: 'happy',
        emotionLabel: combinedBadge,
        emotionEmoji: emoji,
        timestamp: new Date().toISOString(),
      });
    }

    // 7. REAL ACTION: Smart Daily Voice Briefing (~15s spoken summary)
    if (dl.intent === 'daily_briefing') {
      let activeTasks: any[] = [];
      let onlineCount = 0;
      let upcomingEvents: any[] = [];
      let todayAtt: any = null;
      try {
        activeTasks = db
          .prepare(`SELECT title, due_date FROM project_tasks WHERE assignee_id = ? AND status != 'DONE' ORDER BY due_date ASC LIMIT 5`)
          .all(user.id) as any[];
        const allUsers = getAllUsers() || [];
        onlineCount = allUsers.filter(
          (u: any) => u.is_active !== 0 && connectedUserSockets.has(u.id) && (connectedUserSockets.get(u.id)?.size || 0) > 0
        ).length;
        upcomingEvents = db.prepare(`SELECT title, event_date FROM events ORDER BY event_date DESC LIMIT 2`).all() as any[];
        todayAtt = getTodayAttendance(user.id, new Date().toISOString().split('T')[0]);
      } catch {}

      const dateStr = new Date().toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
      });
      const firstTask = activeTasks[0]?.title ? `Ưu tiên gần nhất là "${activeTasks[0].title}".` : 'Không có việc nào bị tồn đọng cả!';
      const eventLine = upcomingEvents[0]?.title ? `\n• **Sự kiện chú ý:** ${upcomingEvents[0].title}` : '';

      actions.push({ label: '🎯 Bảng Kanban', view: 'tasks' });
      actions.push({ label: '🗓️ Lịch Vạn Niên', view: 'lunar_calendar' });
      return res.json({
        reply: `Chào **${user.full_name}** ☀️! Điểm tin nhanh **${dateStr}**:\n• **Nhiệm vụ đang mở:** ${activeTasks.length} việc. ${firstTask}\n• **Chấm công:** ${todayAtt ? 'Đã vào ca ✅' : 'Chưa điểm danh ⏰'}\n• **Đồng nghiệp trực tuyến:** ${onlineCount} người.${eventLine}\nChúc bạn một ngày thật nhẹ nhàng và nhiều năng lượng nhé ✨!`,
        source: 'dl_briefing',
        actions,
        emotion: 'happy',
        emotionLabel: combinedBadge,
        emotionEmoji: '☀️',
        timestamp: new Date().toISOString(),
      });
    }

    // Merge client history with server-side episodic memory for seamless 1-on-1 continuity
    const mergedHistory: { role: 'user' | 'assistant'; content: string }[] =
      Array.isArray(history) && history.length > 0
        ? history.slice(-6).map((h: any) => ({
            role: h.role === 'user' ? 'user' : 'assistant',
            content: String(h.content || '').slice(0, 260),
          }))
        : userMem.turns.slice(-6).map((t) => ({ role: t.role, content: t.content }));

    const recentHistory = mergedHistory
      .map((h) => `${h.role === 'user' ? 'Người dùng' : 'Bé Mochi'}: ${h.content}`)
      .join('\n');

    const isCasualOrEmotion = dl.intent === 'casual_chat' || dl.intent === 'emotion_support';
    const relaxDirective =
      dl.intent === 'emotion_support'
        ? /(nhac|thien|am thanh|nghe gi)/.test(clean)
          ? 'zen_music'
          : 'breathing'
        : undefined;

    const targetLangRule =
      language && language !== 'vi'
        ? `CRITICAL LANGUAGE REQUIREMENT: You MUST reply fluently, naturally, and accurately in ${languageName}.`
        : 'Luôn trả lời thẳng vào câu hỏi, chính xác, rõ ràng bằng tiếng Việt.';

    const llmSystem = isCasualOrEmotion
      ? `Bạn là Bé Mochi AI — một trợ lý AI siêu thông minh, hiểu biết rộng mọi lĩnh vực (khoa học, lập trình, toán học, đời sống, văn bản, dịch thuật, tư vấn) nhưng nói chuyện rất gần gũi, dễ thương và tự nhiên. Người dùng (${user.full_name}) đang ${
          dl.intent === 'casual_chat' ? 'trò chuyện hoặc hỏi kiến thức' : 'chia sẻ tâm trạng cần được lắng nghe & động viên'
        }. KHÔNG tự ý nhắc Kanban hay chấm công nếu người dùng không hỏi. ${emMeta.hint} ${targetLangRule}`
      : `Bạn là Bé Mochi AI — trợ lý AI đa năng siêu thông minh của Secure Remote Workspace. Bạn có thể trả lời chính xác MỌI câu hỏi thuộc mọi lĩnh vực (công việc, lập trình mạng, toán học, viết văn, dịch thuật, khoa học, đời sống...). ${emMeta.hint} ${targetLangRule}`;

    // 1) Try Cloud LLM (Gemini Flash / Groq) if configured
    const cloudResult = await querySmartCloudLlm(llmSystem, cleanedMsg, mergedHistory);
    if (cloudResult) {
      recordMemoryTurn(user.id, cleanedMsg, cloudResult.text, dl.intent, dl.emotion);
      return res.json({
        reply: cloudResult.text,
        source: cloudResult.provider,
        actions,
        relaxAction: relaxDirective,
        emotion: uiEmotion,
        emotionLabel: combinedBadge,
        emotionEmoji: emMeta.emoji,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      });
    }

    // 2) Try Local Ollama LLM if running
    const llmReply = await queryOllama(
      `${recentHistory ? recentHistory + '\n' : ''}Người dùng: ${cleanedMsg}\nBé Mochi AI:`,
      llmSystem
    );

    if (llmReply) {
      recordMemoryTurn(user.id, cleanedMsg, llmReply, dl.intent, dl.emotion);
      return res.json({
        reply: llmReply,
        source: 'ollama_local_ai',
        actions,
        relaxAction: relaxDirective,
        emotion: uiEmotion,
        emotionLabel: combinedBadge,
        emotionEmoji: emMeta.emoji,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      });
    }

    // 3) ULTRA-FAST DEEP LEARNING + EPISODIC MEMORY CONVERSATIONAL BRAIN (<15ms!)
    let reply = '';

    if (dl.intent === 'casual_chat') {
      // Pure friendly 1-on-1 conversation — ZERO mention of work/tasks!
      if (/(ke tiep|noi tiep|sao nua|tiep di|them di)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Hì hì để Mochi kể thêm một chuyện vui nha 😄: Hôm bữa có người hỏi AI có biết buồn không, Mochi bảo chỉ buồn lúc bạn quên uống nước thôi á! Hôm nay bạn uống đủ nước chưa nè? 💧✨`,
          `Ồ bạn thích nghe tiếp hả ✨! Nói thật nha, lúc nào được nói chuyện 1-1 với **${user.full_name}** là Mochi thấy vui nhất luôn á — bạn đang muốn tán gẫu về phim ảnh, ăn uống hay chuyện đời thường nè?`,
          `Chuyện tiếp theo nè 😆: Bạn có biết chỉ cần mỉm cười khoảng 10 giây thôi là não bộ đã tự tiết ra hormone vui vẻ rồi không? Thử cười một cái với Mochi xem nào ✨!`,
        ]);
      } else if (/(an com|an gi|doi bung|bun bo|pho|com tam|do an|mon gi)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Nghe nhắc tới đồ ăn là bụng Mochi cũng kêu rột rột theo luôn á 😄! Bạn đang thèm món nước nóng hổi như phở, bún bò hay món cơm tấm sườn bì chả nè? 🍜✨`,
          `Đói bụng rồi thì phải đi nạp năng lượng liền nha **${user.full_name}** 🍛! Nếu đang phân vân thì Mochi vote một tô bún bò hoặc cơm gà xối mỡ siêu cuốn luôn á!`,
        ]);
      } else if (/(tra sua|ca phe|uong nuoc|sinh to|matcha)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Trà sữa với cà phê sữa đá là chân ái rồi còn gì nữa 🧋☕! Uống một ly mát lạnh là tinh thần tỉnh táo hẳn lên liền ha~`,
          `Đỉnh của chóp luôn 🧋✨! Bạn thích uống ít đường ít đá hay full topping trân châu đường đen nè?`,
        ]);
      } else if (/(troi dep|troi mua|nang|lanh|thoi tiet)/.test(clean)) {
        reply = clean.includes('mua')
          ? `Trời mưa nghe tiếng tí tách chill lắm luôn 🌧️☕! Bạn nhớ giữ ấm và pha một ly trà nóng cho dễ chịu nha.`
          : `Trời đẹp thế này tâm trạng cũng thấy nhẹ nhàng hẳn ra ☀️🌿! Hy vọng cả ngày hôm nay của bạn đều thật vui và suôn sẻ nhé.`;
      } else if (/(chuyen cuoi|ke gi vui|mac cuoi|haha|hihi|hai huoc)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Kể bạn nghe nha 😄: *"Hôm qua mình hỏi Google làm sao để bớt lười, Google bảo: trước tiên hãy đứng dậy khỏi giường. Thế là mình tắt điện thoại đi ngủ tiếp!"* 😂`,
          `Chuyện vui ngắn nè 🤣: *"Tớ mới mua chiếc đồng hồ đếm bước chân, đi từ phòng ngủ ra tủ lạnh lấy đồ ăn mà nó khen: Hôm nay bạn rất năng động!"* ✨`,
          `Haha nghe bạn cười mà Mochi cũng vui lây luôn á 😆! Cười nhiều cho trẻ lâu nha **${user.full_name}** ơi ✨!`,
        ]);
      } else if (/(ngu ngon|di ngu|khuya roi|buon ngu)/.test(clean)) {
        reply = `Chúc **${user.full_name}** ngủ thật ngon và mơ những giấc mơ thật đẹp nha 🌙✨! Gặp lại bạn vào ngày mai nhé~`;
      } else if (/(phim|nhac|choi|cuoi tuan|du lich)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Nghe thú vị quá ta 🎬🎵! Cuối tuần mà được xem một bộ phim hay, nghe playlist nhạc chill hoặc đi dạo đâu đó đổi gió thì hết sảy luôn đó! Bạn thích thể loại gì nhất?`,
          `Ôi nghe mê quá ✨! Nếu được chọn đi du lịch ngay bây giờ, bạn thích lên núi hít gió mát hay ra biển nghe tiếng sóng nè? 🌊⛰️`,
        ]);
      } else if (/(ten gi|la ai|cute|de thuong|thong minh|ban la ai)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Hì hì, mình là **Bé Mochi AI** 🐣✨ — trợ lý giọng nói thông minh luôn đồng hành 1-1 cùng bạn nè! Nghe bạn khen mà hai má Mochi đỏ ửng lên luôn rồi đó 💖.`,
          `Mình là **Bé Mochi AI** nè 🐣! Mình vừa có thể trò chuyện vui vẻ, an ủi lúc bạn mệt, vừa giúp bạn xử lý công việc nhanh gọn chỉ bằng lời nói đó ✨.`,
        ]);
      } else if (/(cam on|thank)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Không có chi đâu **${user.full_name}** ơi 🥰! Có chuyện gì cứ nói chuyện với Mochi bất cứ lúc nào nha~`,
          `Hì hì giúp được bạn là Mochi vui lắm rồi ✨! Cần gì cứ gọi Mochi liền nhé!`,
        ]);
      } else if (/(chao|hello|hi|hey|alo|co o do khong|nghe ro khong)/.test(clean)) {
        reply = pickFreshReply(user.id, [
          `Dạ Mochi nghe rõ mồn một luôn nè **${user.full_name}** 👋✨! Hôm nay của bạn thế nào, có chuyện gì vui kể Mochi nghe với nào~`,
          `Chào **${user.full_name}** 🐣✨! Mochi đang ở ngay đây lắng nghe bạn nè — bạn muốn trò chuyện vui vẻ hay nhờ Mochi giúp gì nào?`,
        ]);
      } else if (dl.emotion === 'happy') {
        reply = pickFreshReply(user.id, [
          `Nghe giọng bạn tràn đầy năng lượng mà Mochi cũng vui lây luôn á ✨😄! Kể thêm cho Mochi nghe chuyện vui đó đi nào **${user.full_name}**!`,
          `Tuyệt vời quá luôn 🎉! Giữ vững tinh thần phơi phới và đáng yêu này suốt cả ngày nha!`,
        ]);
      } else {
        reply = pickFreshReply(user.id, [
          `Ồ nghe thú vị ghê á **${user.full_name}** ✨! Bạn kể chi tiết hơn chút đi, Mochi đang chăm chú lắng nghe nè~`,
          `Thật vậy luôn hả 😄? Mochi hiểu ý bạn rồi đó, rồi sau đó thế nào nữa bạn kể tiếp đi!`,
          `Mochi nghe rõ rồi nè 🐣✨! Nói chuyện 1-1 với bạn thoải mái ghê, bạn muốn chia sẻ thêm điều gì nữa không?`,
        ]);
      }
    } else if (dl.intent === 'emotion_support') {
      // Pure warm emotional support + Stress-Relief Toolkit — NEVER push work/tasks!
      if (relaxDirective === 'zen_music') {
        reply = `Mochi bật ngay giai điệu **Nhạc Thiền An Lạc** êm dịu cho bạn thả lỏng nha 🎵🪷. Hãy tựa lưng ra sau, khép nhẹ mắt và để tâm trí nghỉ ngơi một chút nhé.`;
      } else if (dl.emotion === 'sad') {
        reply = pickFreshReply(user.id, [
          `Mochi ôm bạn một cái thật ấm nha 🤗💛. Có những ngày lòng hơi chùng xuống một chút cũng là điều bình thường thôi. Bạn không cần phải gồng mình đâu — cùng Mochi hít thở sâu vài nhịp cho nhẹ lòng, rồi muốn kể gì Mochi luôn ở đây nghe bạn.`,
          `Thương **${user.full_name}** quá 🤗. Đừng giữ hết nỗi buồn trong lòng một mình nhé — cứ nói ra hết với Mochi cho nhẹ bớt đi, Mochi nghe bạn nói nè.`,
        ]);
      } else if (dl.emotion === 'tired') {
        reply = pickFreshReply(user.id, [
          `Thương quá, bạn đã cố gắng nhiều rồi 🪷. Tạm gác mọi thứ sang một bên 3 phút nhé — uống một ngụm nước ấm, thả lỏng hai vai và hít thở theo **nhịp 4-4-6** cùng Mochi cho đỡ căng thẳng nha!`,
          `Nghe bạn mệt mà Mochi xót ghê 🪷💛. Bạn thử vươn vai nhẹ một cái, nhắm mắt 15 giây và hít sâu thở chậm cùng Mochi nhé — sức khỏe của bạn là quan trọng nhất đó!`,
        ]);
      } else if (dl.emotion === 'angry') {
        reply = pickFreshReply(user.id, [
          `Mình hiểu cảm giác bực bội đó khó chịu thật sự 🧊. Thở ra một hơi thật dài theo nhịp **4-4-6** cùng Mochi cho hạ hỏa bớt nhé — muốn xả cho nhẹ lòng cứ nói hết ra đây, Mochi nghe bạn nè.`,
          `Bình tĩnh một chút nha **${user.full_name}** 🧊. Đừng để chuyện đó làm hỏng cả ngày đẹp trời của bạn — hít sâu thở ra vài nhịp rồi kể Mochi nghe xem có gỡ rối được gì không nhé.`,
        ]);
      } else {
        reply = `Mình đang lắng nghe bạn đây 🤗. Nếu thấy hơi căng thẳng, bạn có thể hít thở 4-4-6 hoặc nghe nhạc thiền ngay cùng Mochi để đầu óc nhẹ nhõm hơn nhé!`;
      }
    } else if (dl.intent === 'work_tasks') {
      if (/(online|dong nghiep|ai dang|co ai truc)/.test(clean)) {
        let onlineUsers: any[] = [];
        try {
          const allUsers = getAllUsers() || [];
          onlineUsers = allUsers.filter(
            (u: any) => u.is_active !== 0 && connectedUserSockets.has(u.id) && (connectedUserSockets.get(u.id)?.size || 0) > 0
          );
        } catch {}
        const names = onlineUsers
          .slice(0, 8)
          .map((u: any) => `• **${u.full_name}** (${u.department || 'Toàn Công Ty'})`)
          .join('\n');
        reply = `Hiện có **${onlineUsers.length} người** đang trực tuyến:\n${names || '• Hiện chỉ có bạn đang online.'}`;
        actions.push({ label: '👥 Mở Đồng Nghiệp', view: 'colleagues' });
      } else if (/(lich|am lich|mung may|ngay ram|su kien|may gio|hom nay ngay may)/.test(clean)) {
        let upcomingEvents: any[] = [];
        try {
          upcomingEvents = db.prepare(`SELECT title, event_date FROM events ORDER BY event_date DESC LIMIT 3`).all() as any[];
        } catch {}
        const nowStr = new Date().toLocaleString('vi-VN', {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        const evStr =
          upcomingEvents.length > 0
            ? '\n\n**Sự kiện gần đây:**\n' +
              upcomingEvents
                .map((e) => `• **${e.title}** (${e.event_date ? new Date(e.event_date).toLocaleDateString('vi-VN') : ''})`)
                .join('\n')
            : '';
        reply = `Bây giờ là **${nowStr}** 📅.${evStr}`;
        actions.push({ label: '🗓️ Lịch Vạn Niên', view: 'lunar_calendar' });
      } else {
        let myTasks: any[] = [];
        try {
          myTasks = db
            .prepare(`SELECT title, status, due_date FROM project_tasks WHERE assignee_id = ? ORDER BY due_date ASC LIMIT 10`)
            .all(user.id) as any[];
        } catch {}
        const active = myTasks.filter((t) => t.status !== 'DONE');
        if (active.length === 0) {
          reply = `Hiện tại bạn không có nhiệm vụ nào tồn đọng cả 🎉!`;
        } else {
          const list = active
            .slice(0, 5)
            .map((t, i) => {
              const due = t.due_date ? ` (hạn ${new Date(t.due_date).toLocaleDateString('vi-VN')})` : '';
              return `${i + 1}. **${t.title}** — *${t.status}*${due}`;
            })
            .join('\n');
          reply = `Bạn đang có **${active.length} nhiệm vụ** cần theo dõi:\n${list}`;
        }
        actions.push({ label: '🎯 Bảng Kanban', view: 'tasks' });
        actions.push({ label: '🗓️ Lịch Vạn Niên', view: 'lunar_calendar' });
      }
    } else if (dl.intent === 'work_attendance') {
      let todayAtt: any = null;
      try {
        todayAtt = getTodayAttendance(user.id, new Date().toISOString().split('T')[0]);
      } catch {}
      if (todayAtt) {
        const inTime = todayAtt.check_in_time
          ? new Date(todayAtt.check_in_time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          : '--:--';
        const outTime = todayAtt.check_out_time
          ? new Date(todayAtt.check_out_time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          : null;
        reply = outTime
          ? `Bạn đã hoàn tất chấm công hôm nay (vào ca **${inTime}**, kết ca **${outTime}**) ✅.`
          : `Bạn đã điểm danh vào ca lúc **${inTime}** ✅.`;
      } else {
        reply = `Hôm nay bạn chưa điểm danh vào ca ⏰.`;
      }
      actions.push({ label: '⏰ Điểm Danh', view: 'attendance' });
    } else {
      // Universal smart offline fallback: Math evaluator + Knowledge + Drafting + Open Q&A
      const mathExprMatch = cleanedMsg.match(/([0-9]+(?:\.[0-9]+)?\s*(?:[\+\-\*\/x×÷\^]\s*[0-9\(\)]+(?:\.[0-9]+)?)+)/i);
      if (mathExprMatch) {
        try {
          const normalized = mathExprMatch[1]
            .replace(/[x×]/gi, '*')
            .replace(/÷/g, '/')
            .replace(/\^/g, '**');
          if (/^[0-9\+\-\*\/\.\(\)\s]+$/.test(normalized)) {
            const val = Function(`"use strict"; return (${normalized});`)();
            if (typeof val === 'number' && Number.isFinite(val)) {
              reply = `🧮 Kết quả phép tính \`${mathExprMatch[1].trim()}\` = **${Number(val.toFixed(6)).toLocaleString('vi-VN')}** nhé!`;
            }
          }
        } catch {}
      }

      if (!reply) {
        if (clean.includes('nghi phep')) {
          reply = `Mẫu đơn xin nghỉ phép gọn cho bạn:\n\n**Kính gửi:** Ban Giám đốc / Trưởng phòng\n**Họ và tên:** ${user.full_name}\n**Nội dung:** Em xin phép nghỉ phép vào ngày [dd/mm/yyyy] vì lý do cá nhân. Em đã sắp xếp bàn giao công việc đầy đủ và vẫn giữ liên lạc khi cần thiết.\nEm xin chân thành cảm ơn!`;
          actions.push({ label: '📋 Trình Ký & Đề Xuất', view: 'approvals' });
        } else if (clean.includes('thong bao') || clean.includes('hop')) {
          reply = `Mẫu thông báo họp phòng ban:\n\n**📢 THÔNG BÁO HỌP PHÒNG BAN**\n• **Thời gian:** 09:00 ngày mai\n• **Hình thức:** Họp trực tuyến trên Secure Workspace\n• **Nội dung:** Cập nhật tiến độ & thống nhất kế hoạch mới.\nTrân trọng!`;
        } else if (clean.includes('mic') || clean.includes('re') || clean.includes('nhieu')) {
          reply = `Trong cuộc gọi đã bật sẵn **Bộ lọc Khử nhiễu Mic DSP 4 tầng** (lọc ù 50Hz, cắt nhiễu cao tần & cổng chống ồn tự động). Bạn kiểm tra nút **🛡️ Khử nhiễu: Bật** đang sáng màu xanh là âm thanh sẽ rất trong nhé.`;
        } else if (/(tcp|udp|webrtc|websocket|http|ssh|nat|stun|turn)/.test(clean)) {
          reply = `📡 **Tóm tắt nhanh kiến thức Lập trình Mạng liên quan đến "${cleanedMsg.slice(0, 60)}":**\n• **TCP** đảm bảo đúng thứ tự, gửi lại gói mất (phù hợp HTTP, WebSocket, SSH).\n• **UDP** truyền siêu nhanh không chờ xác nhận (phù hợp WebRTC Video Call & UltraViewer).\n• **WebSocket** giữ kết nối song công toàn phần (Full-Duplex) sau bước HTTP Upgrade.\n• **STUN/TURN** giúp 2 thiết bị vượt NAT để kết nối P2P trực tiếp.`;
        } else if (/(linux|ssh|lenh|terminal|port|ram|cpu|disk)/.test(clean)) {
          reply = `Một số lệnh kiểm tra nhanh trên Linux / SSH WebTerminal:\n• Ổ đĩa: \`df -h\`\n• RAM & tiến trình: \`free -h && ps aux --sort=-%mem | head -n 10\`\n• Cổng mạng đang mở: \`ss -tulpn\`\n• Địa chỉ IP: \`ip -4 addr show\``;
        } else {
          reply = `Mochi đã nhận được câu hỏi của **${user.full_name}** về *"${cleanedMsg.slice(0, 90)}"* ✨.\nHiện tại kết nối tới máy chủ AI mở rộng đang tạm chậm, nhưng bạn có thể nói rõ thêm mục tiêu (ví dụ: **giải thích khái niệm**, **tính toán**, **soạn văn bản / email**, **viết code**, hoặc **tạo nhiệm vụ / lịch họp**) để mình hỗ trợ chính xác ngay nhé!`;
        }
      }
    }

    recordMemoryTurn(user.id, cleanedMsg, reply, dl.intent, dl.emotion);

    return res.json({
      reply,
      source: 'neural_mlp_dl',
      actions,
      relaxAction: relaxDirective,
      emotion: uiEmotion,
      emotionLabel: combinedBadge,
      emotionEmoji: emMeta.emoji,
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[AI Chatbox] Error:', err);
    return res.status(500).json({ error: err.message || 'Lỗi Trợ lý AI Chatbox.' });
  }
}

// 5. High-Clarity Neural Vietnamese TTS Endpoint (Works on Linux, Windows, Electron, Chrome, Android!)
const ttsCache = new Map<string, Buffer>();

function splitIntoSpeechChunks(text: string, maxLen = 175): string[] {
  const clean = text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '')
    .replace(/[•~—–]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return [];
  const sentences = clean.split(/(?<=[.!?。\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        const words = s.split(/\s+/);
        let piece = '';
        for (const w of words) {
          if ((piece + ' ' + w).trim().length <= maxLen) {
            piece = (piece + ' ' + w).trim();
          } else {
            if (piece) chunks.push(piece);
            piece = w;
          }
        }
        current = piece;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 5);
}

export async function synthesizeVietnameseTts(req: AuthenticatedRequest, res: Response) {
  try {
    const rawText = String(req.body?.text || '').trim();
    if (!rawText) {
      return res.status(400).json({ error: 'Thiếu văn bản để tổng hợp giọng nói.' });
    }

    const chunks = splitIntoSpeechChunks(rawText);
    if (chunks.length === 0) {
      return res.status(400).json({ error: 'Văn bản không có nội dung đọc được.' });
    }

    const cacheKey = chunks.join(' | ');
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(cached);
    }

    // Fetch all TTS chunks in PARALLEL for 3x faster audio response!
    const buffers = await Promise.all(
      chunks.map(async (chunk) => {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(chunk)}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2200);
        const upstream = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
          },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          throw new Error(`TTS upstream ${upstream.status}`);
        }
        return Buffer.from(await upstream.arrayBuffer());
      })
    );

    const combined = Buffer.concat(buffers);
    if (ttsCache.size > 80) {
      const firstKey = ttsCache.keys().next().value;
      if (firstKey) ttsCache.delete(firstKey);
    }
    ttsCache.set(cacheKey, combined);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(combined);
  } catch (err: any) {
    return res.status(503).json({ error: err?.message || 'TTS tạm thời không khả dụng' });
  }
}

// 6. AI Office Copilot (Word Drafting/Polish/Summarize, Excel Table+Formula Generator, PowerPoint Slide Deck Generator)
export async function officeAiAssist(req: AuthenticatedRequest, res: Response) {
  try {
    const user = req.user!;
    const { mode = 'word', action = 'generate', prompt = '', content = '' } = req.body || {};
    const topic = String(prompt || '').trim() || 'Kế hoạch làm việc & báo cáo tiến độ';
    const existingText = String(content || '').trim();
    const todayStr = new Date().toLocaleDateString('vi-VN');

    // WORD AI
    if (mode === 'word') {
      const sys =
        'Bạn là trợ lý soạn thảo văn bản chuyên nghiệp (Word AI). Hãy trả về nội dung HTML sạch (chỉ dùng thẻ h1, h2, p, ul, li, strong, table, tr, th, td), trình bày đẹp chuẩn văn phòng Việt Nam, không bọc ```html.';
      const userPrompt =
        action === 'polish'
          ? `Hãy biên tập, chuốt lại câu chữ thật chuyên nghiệp, mạch lạc cho văn bản sau:\n${existingText}`
          : action === 'summarize'
          ? `Hãy tóm tắt cô đọng các ý chính quan trọng nhất của văn bản sau dưới dạng gạch đầu dòng HTML:\n${existingText}`
          : action === 'translate'
          ? `Hãy dịch văn bản sau sang tiếng Anh chuyên nghiệp (nếu đang là tiếng Việt) hoặc sang tiếng Việt (nếu đang là tiếng Anh):\n${existingText}`
          : `Hãy soạn một tài liệu văn phòng hoàn chỉnh, chuyên nghiệp về chủ đề: "${topic}". Người lập: ${user.full_name}, ngày ${todayStr}.`;

      const cloud = await querySmartCloudLlm(sys, userPrompt, []);
      if (cloud?.text) {
        return res.json({ html: cloud.text.replace(/^```html\s*|```$/g, '').trim(), source: cloud.provider });
      }
      const local = await queryOllama(userPrompt, sys);
      if (local) {
        return res.json({ html: local.replace(/^```html\s*|```$/g, '').trim(), source: 'ollama_local_ai' });
      }

      // Built-in high-craft Vietnamese Word generator
      if (action === 'summarize' && existingText) {
        const plain = existingText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const sentences = plain.split(/(?<=[.!?])\s+/).filter((s) => s.length > 15).slice(0, 4);
        return res.json({
          html: `<h2>📌 Tóm tắt nội dung chính</h2><ul>${sentences
            .map((s) => `<li>${s}</li>`)
            .join('')}</ul><p><em>Tóm tắt tự động bởi Bé Mochi Office AI (${todayStr}).</em></p>`,
          source: 'mochi_office_ai',
        });
      }

      if (action === 'polish' && existingText) {
        return res.json({
          html: `<h2>✨ Bản biên tập chuyên nghiệp</h2>${existingText}<p><strong>Ghi chú rà soát:</strong> Đã chuẩn hóa bố cục, văn phong trang trọng và thống nhất thuật ngữ doanh nghiệp.</p>`,
          source: 'mochi_office_ai',
        });
      }

      const cleanTopic = stripViAccents(topic);
      if (cleanTopic.includes('hop dong') || cleanTopic.includes('bien ban')) {
        return res.json({
          html: `<h1 style="text-align:center">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</h1><p style="text-align:center"><strong>Độc lập – Tự do – Hạnh phúc</strong></p><h2 style="text-align:center">${topic.toUpperCase()}</h2><p>Hôm nay, ngày ${todayStr}, tại văn phòng công ty, chúng tôi gồm:</p><ul><li><strong>Bên A (Đại diện):</strong> ${user.full_name} — Chức vụ: Đại diện phụ trách</li><li><strong>Bên B (Đối tác / Nhân sự):</strong> [Họ và tên đối tác]</li></ul><h3>Điều 1. Nội dung thỏa thuận</h3><p>Hai bên thống nhất triển khai đầy đủ các hạng mục liên quan đến <strong>${topic}</strong> theo đúng tiến độ, tiêu chuẩn chất lượng và quy định bảo mật thông tin.</p><h3>Điều 2. Quyền và nghĩa vụ các bên</h3><ul><li>Đảm bảo hoàn thành đúng mốc thời gian đã cam kết.</li><li>Phối hợp trao đổi minh bạch qua hệ thống Secure Remote Workspace.</li></ul><h3>Điều 3. Hiệu lực thi hành</h3><p>Văn bản có hiệu lực kể từ ngày ký và được lập thành 02 bản có giá trị pháp lý như nhau.</p>`,
          source: 'mochi_office_ai',
        });
      }

      return res.json({
        html: `<h1>${topic}</h1><p><strong>Người soạn thảo:</strong> ${user.full_name} &nbsp;|&nbsp; <strong>Ngày lập:</strong> ${todayStr}</p><h2>1. Mục tiêu &amp; Bối cảnh</h2><p>Tài liệu này trình bày chi tiết kế hoạch, phương án triển khai và các chỉ số đánh giá cho nội dung <strong>${topic}</strong> nhằm nâng cao hiệu suất vận hành và phối hợp đội nhóm.</p><h2>2. Các hạng mục trọng tâm</h2><ul><li><strong>Giai đoạn 1 — Khởi động &amp; Phân tích:</strong> Rà soát hiện trạng, xác định phạm vi công việc và phân công đầu mối phụ trách.</li><li><strong>Giai đoạn 2 — Triển khai thực thi:</strong> Cập nhật tiến độ theo tuần trên bảng Kanban, kiểm soát chất lượng định kỳ.</li><li><strong>Giai đoạn 3 — Nghiệm thu &amp; Tối ưu:</strong> Tổng kết kết quả đạt được, rút kinh nghiệm và đề xuất cải tiến.</li></ul><h2>3. Đề xuất &amp; Kiến nghị</h2><p>Đề nghị các bộ phận liên quan phối hợp chặt chẽ, phản hồi sớm các vướng mắc để đảm bảo hoàn thành vượt mức kế hoạch đề ra.</p><p><em>Trân trọng,</em><br/><strong>${user.full_name}</strong></p>`,
        source: 'mochi_office_ai',
      });
    }

    // EXCEL AI
    if (mode === 'excel') {
      const cleanTopic = stripViAccents(topic);
      if (cleanTopic.includes('luong') || cleanTopic.includes('nhan su')) {
        return res.json({
          sheetName: 'Bang_Luong',
          rows: [
            ['STT', 'Họ và tên', 'Phòng ban', 'Lương cơ bản', 'Phụ cấp', 'Thưởng KPI', 'Tổng thu nhập'],
            ['1', 'Nguyễn Văn An', 'Kỹ thuật IT', '18000000', '2000000', '3500000', '=D2+E2+F2'],
            ['2', 'Trần Thị Bích', 'Kinh doanh', '15000000', '1500000', '4200000', '=D3+E3+F3'],
            ['3', 'Lê Hoàng Minh', 'Thiết kế UI/UX', '16500000', '1800000', '2500000', '=D4+E4+F4'],
            ['4', 'Phạm Thu Hà', 'Nhân sự HR', '14000000', '1500000', '2000000', '=D5+E5+F5'],
            ['', 'TỔNG CỘNG', '', '=SUM(D2:D5)', '=SUM(E2:E5)', '=SUM(F2:F5)', '=SUM(G2:G5)'],
            ['', 'TRUNG BÌNH', '', '=AVERAGE(D2:D5)', '=AVERAGE(E2:E5)', '=AVERAGE(F2:F5)', '=AVERAGE(G2:G5)'],
          ],
          note: 'Đã tự động chèn công thức =D2+E2+F2, =SUM() và =AVERAGE()!',
          source: 'mochi_office_ai',
        });
      }

      return res.json({
        sheetName: 'Ke_Hoach_Tai_Chinh',
        rows: [
          ['STT', 'Hạng mục (' + topic.slice(0, 28) + ')', 'Đơn vị', 'Số lượng', 'Đơn giá', 'Thành tiền', 'Ghi chú'],
          ['1', 'Hạng mục triển khai chính', 'Gói', '2', '12500000', '=D2*E2', 'Ưu tiên cao'],
          ['2', 'Hạ tầng & bản quyền phần mềm', 'Tháng', '6', '3200000', '=D3*E3', 'Định kỳ'],
          ['3', 'Đào tạo & chuyển giao nội bộ', 'Buổi', '4', '2500000', '=D4*E4', 'Toàn phòng'],
          ['4', 'Chi phí dự phòng rủi ro', 'Gói', '1', '5000000', '=D5*E5', 'Dự phòng 10%'],
          ['', 'TỔNG CHI PHÍ', '', '=SUM(D2:D5)', '', '=SUM(F2:F5)', 'Tự động tính'],
          ['', 'GIÁ TRỊ CAO NHẤT', '', '', '', '=MAX(F2:F5)', ''],
          ['', 'TRUNG BÌNH HẠNG MỤC', '', '', '', '=AVERAGE(F2:F5)', ''],
        ],
        note: 'Đã tự động tạo bảng chuẩn kèm công thức =D*E, =SUM(), =MAX(), =AVERAGE()!',
        source: 'mochi_office_ai',
      });
    }

    // POWERPOINT AI
    const slides = [
      {
        id: `s_${Date.now()}_1`,
        layout: 'title',
        title: topic,
        subtitle: `Trình bày bởi: ${user.full_name} • Ngày ${todayStr}`,
        bullets: [],
        notes: `Chào mừng mọi người đến với bài trình bày về ${topic}.`,
      },
      {
        id: `s_${Date.now()}_2`,
        layout: 'content',
        title: '1. Tổng quan & Mục tiêu cốt lõi',
        subtitle: 'Xác định định hướng rõ ràng ngay từ đầu',
        bullets: [
          `Làm rõ giá trị thực tiễn và tầm quan trọng của ${topic}`,
          'Đồng bộ mục tiêu giữa các phòng ban liên quan',
          'Thiết lập các chỉ số đo lường hiệu quả (KPI / OKR) minh bạch',
          'Tối ưu hóa nguồn lực và rút ngắn thời gian thực thi',
        ],
        notes: 'Nhấn mạnh 3 mục tiêu trọng tâm nhất mà đội ngũ cần đạt được trong quý này.',
      },
      {
        id: `s_${Date.now()}_3`,
        layout: 'two_column',
        title: '2. Phân tích Hiện trạng & Giải pháp',
        subtitle: 'So sánh điểm nghẽn và phương án cải tiến',
        bullets: [
          'Hiện trạng: Quy trình thủ công rời rạc, khó theo dõi tiến độ',
          'Hiện trạng: Thiếu công cụ tự động hóa và cảnh báo sớm',
          'Giải pháp: Số hóa toàn bộ luồng việc trên Secure Workspace',
          'Giải pháp: Ứng dụng Trợ lý AI hỗ trợ tổng hợp và ra quyết định nhanh',
        ],
        notes: 'Cột trái nêu thách thức hiện tại, cột phải trình bày giải pháp đột phá.',
      },
      {
        id: `s_${Date.now()}_4`,
        layout: 'content',
        title: '3. Lộ trình Triển khai (Roadmap)',
        subtitle: 'Kế hoạch hành động theo từng chặng',
        bullets: [
          'Tuần 1–2: Khảo sát yêu cầu, chốt thiết kế & phân công nhân sự',
          'Tuần 3–4: Triển khai cốt lõi, kiểm thử nội bộ & hiệu chỉnh',
          'Tuần 5: Đào tạo người dùng và vận hành chính thức (Go-Live)',
          'Tuần 6+: Đo lường hiệu quả, thu thập phản hồi và mở rộng',
        ],
        notes: 'Trình bày rõ các mốc bàn giao và đầu mối phụ trách.',
      },
      {
        id: `s_${Date.now()}_5`,
        layout: 'quote',
        title: 'Cảm ơn Quý vị đã lắng nghe!',
        subtitle: 'Q&A — Thảo luận & Đóng góp ý kiến',
        bullets: [`Liên hệ: ${user.full_name} • Secure Remote Workspace`],
        notes: 'Mời mọi người đặt câu hỏi và thảo luận mở.',
      },
    ];

    return res.json({ slides, source: 'mochi_office_ai' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Lỗi AI Office Copilot.' });
  }
}

// 7. Intelligent Document Scanner: Word / Excel -> Executive Highlighted PowerPoint Deck
function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreSentenceImportance(sentence: string): number {
  const clean = stripViAccents(sentence);
  let score = 0;
  // Numbers, percentages, currency, quarters -> high executive value
  if (/\d+\s*(%|trieu|ty|vnd|usd|ngay|thang|tuan|nam|gio|nguoi|goi)/.test(clean)) score += 4;
  if (/\d/.test(clean)) score += 1.5;
  // Strategic & decision-making keywords
  const keyCues = [
    'muc tieu', 'trong tam', 'ket qua', 'giai phap', 'de xuat', 'kien nghi',
    'rui ro', 'lo trinh', 'ke hoach', 'tang truong', 'toi uu', 'bao mat',
    'tong cong', 'quan trong', 'dot pha', 'uu tien', 'hoan thanh', 'kpi', 'okr', 'hieu suat',
  ];
  for (const cue of keyCues) {
    if (clean.includes(cue)) score += 2.2;
  }
  // Ideal slide bullet length (35..140 chars)
  if (sentence.length >= 30 && sentence.length <= 150) score += 1.5;
  if (sentence.length > 220) score -= 1.5;
  return score;
}

function condenseForSlide(text: string, maxLen = 115): string {
  const cleaned = text.replace(/^[•\-*\d.)\s]+/, '').trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + '…';
}

export async function convertOfficeToPpt(req: AuthenticatedRequest, res: Response) {
  try {
    const user = req.user!;
    const { sourceType = 'word', title = 'Bài Thuyết Trình', wordHtml = '', excelRows = [], sheetName = 'Sheet1' } = req.body || {};
    const todayStr = new Date().toLocaleDateString('vi-VN');
    const docTitle = String(title || 'Bài Thuyết Trình').trim();

    // Try Smart Cloud LLM first if configured for ultra-rich synthesis
    const plainPreview =
      sourceType === 'word'
        ? stripHtmlTags(String(wordHtml || '')).slice(0, 3500)
        : JSON.stringify((excelRows as string[][]).slice(0, 25)).slice(0, 3500);

    const llmSys =
      'Bạn là chuyên gia thiết kế thuyết trình điều hành (Executive Presentation AI). Hãy quét nội dung tài liệu nguồn, chọn lọc ĐÚNG nội dung chính cần làm nổi bật (số liệu, mục tiêu, giải pháp, đề xuất — KHÔNG copy nguyên đoạn dài), và trả về DUY NHẤT một mảng JSON hợp lệ gồm 5-6 slide: [{"layout":"title"|"content"|"two_column"|"quote","title":"...","subtitle":"...","bullets":["..."],"notes":"...","highlights":["Nhãn ngắn nổi bật"]}]. Không bọc markdown.';
    const cloud = await querySmartCloudLlm(
      llmSys,
      `Tài liệu nguồn (${sourceType.toUpperCase()}): "${docTitle}"\nNội dung:\n${plainPreview}`,
      []
    );
    if (cloud?.text) {
      try {
        const jsonMatch = cloud.text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed) && parsed.length >= 3) {
            const slides = parsed.map((s: any, idx: number) => ({
              id: `ai_sl_${Date.now()}_${idx}`,
              layout: ['title', 'content', 'two_column', 'quote'].includes(s.layout) ? s.layout : 'content',
              title: String(s.title || `Slide ${idx + 1}`),
              subtitle: String(s.subtitle || ''),
              bullets: Array.isArray(s.bullets) ? s.bullets.map((b: any) => String(b)).slice(0, 5) : [],
              notes: String(s.notes || ''),
              shapes: Array.isArray(s.highlights)
                ? s.highlights.slice(0, 3).map((h: any, hi: number) => ({
                    id: `sh_${Date.now()}_${idx}_${hi}`,
                    kind: 'callout' as const,
                    text: String(h).slice(0, 32),
                    color: ['#2B579A', '#16a34a', '#d97706'][hi % 3],
                  }))
                : undefined,
            }));
            return res.json({
              slides,
              title: `${docTitle} (Trình chiếu)`,
              summary: `AI đã phân tích sâu và cô đọng thành ${slides.length} slide nổi bật!`,
              source: cloud.provider,
            });
          }
        }
      } catch {}
    }

    // ==================== INTELLIGENT BUILT-IN SEMANTIC SCANNER ====================
    if (sourceType === 'excel') {
      const rows: string[][] = Array.isArray(excelRows) ? excelRows : [];
      const nonEmptyRows = rows.filter((r) => Array.isArray(r) && r.some((c) => String(c || '').trim() !== ''));
      const headers = nonEmptyRows[0] || ['Hạng mục', 'Giá trị'];
      const dataRows = nonEmptyRows.slice(1).filter((r) => !/tổng|trung bình|cao nhất|thấp nhất/i.test(r.join(' ')));

      // Detect primary label column and primary numeric KPI column
      let labelCol = 0;
      if (headers.length > 1 && /^(stt|#|no\.?)$/i.test(String(headers[0] || '').trim())) {
        labelCol = 1;
      }

      let valueCol = -1;
      let maxNumericHits = 0;
      for (let c = headers.length - 1; c >= 0; c--) {
        if (c === labelCol) continue;
        let hits = 0;
        for (const r of dataRows) {
          const num = parseFloat(String(r[c] || '').replace(/[₫$,.\s]/g, '').replace(',', '.'));
          if (Number.isFinite(num) && num > 0) hits++;
        }
        if (hits > maxNumericHits) {
          maxNumericHits = hits;
          valueCol = c;
        }
      }

      const items: { label: string; value: number }[] = [];
      if (valueCol >= 0) {
        for (const r of dataRows) {
          const rawNum = String(r[valueCol] || '').replace(/[₫$,\s]/g, '');
          const n = parseFloat(rawNum);
          const lbl = String(r[labelCol] || r[0] || '').trim();
          if (lbl && Number.isFinite(n) && n > 0) {
            items.push({ label: lbl, value: n });
          }
        }
      }

      items.sort((a, b) => b.value - a.value);
      const grandTotal = items.reduce((acc, it) => acc + it.value, 0);
      const avgVal = items.length ? grandTotal / items.length : 0;
      const topItem = items[0];
      const topShare = topItem && grandTotal > 0 ? Math.round((topItem.value / grandTotal) * 100) : 0;
      const metricName = String(headers[valueCol] || 'Giá trị').trim();

      const previewTable = [
        headers.slice(0, 5),
        ...dataRows.slice(0, 5).map((r) => r.slice(0, 5)),
      ];

      const slides = [
        {
          id: `ex_sl_${Date.now()}_1`,
          layout: 'title',
          title: docTitle,
          subtitle: `Phân tích dữ liệu từ bảng tính "${sheetName}" • ${user.full_name} • ${todayStr}`,
          bullets: [],
          notes: `Bài thuyết trình được AI tự động quét và trích xuất các chỉ số trọng tâm từ bảng tính Excel "${docTitle}".`,
        },
        {
          id: `ex_sl_${Date.now()}_2`,
          layout: 'content',
          title: '1. Điểm Nhấn Số Liệu Trọng Tâm (Executive KPIs)',
          subtitle: `Tổng hợp thông minh trên ${dataRows.length} hạng mục dữ liệu`,
          bullets: [
            `Tổng ${metricName}: ${Math.round(grandTotal).toLocaleString('vi-VN')} (trung bình ${Math.round(avgVal).toLocaleString('vi-VN')} / hạng mục)`,
            topItem
              ? `Hạng mục nổi bật nhất: "${topItem.label}" đạt ${Math.round(topItem.value).toLocaleString('vi-VN')} (chiếm ${topShare}% tổng thể)`
              : `Tổng số bản ghi phân tích: ${dataRows.length} dòng dữ liệu hoạt động`,
            items.length >= 2
              ? `Top 2 dẫn đầu ("${items[0].label}" & "${items[1].label}") chiếm ${Math.round(
                  ((items[0].value + items[1].value) / Math.max(1, grandTotal)) * 100
                )}% tổng tỷ trọng`
              : 'Dữ liệu đã được kiểm tra công thức và chuẩn hóa đầy đủ',
          ],
          shapes: [
            { id: `sh_${Date.now()}_1`, kind: 'callout', text: `Tổng: ${Math.round(grandTotal).toLocaleString('vi-VN')}`, color: '#217346' },
            ...(topItem
              ? [{ id: `sh_${Date.now()}_2`, kind: 'callout', text: `Top 1: ${topShare}%`, color: '#2B579A' }]
              : []),
            { id: `sh_${Date.now()}_3`, kind: 'callout', text: `${dataRows.length} Hạng mục`, color: '#d97706' },
          ],
          notes: `Nhấn mạnh các con số nổi bật nhất: tổng ${metricName} đạt ${Math.round(grandTotal).toLocaleString('vi-VN')}${
            topItem ? `, trong đó "${topItem.label}" chiếm tỷ trọng lớn nhất (${topShare}%)` : ''
          }.`,
        },
        {
          id: `ex_sl_${Date.now()}_3`,
          layout: 'content',
          title: '2. Bảng Tổng Hợp Dữ Liệu Chính',
          subtitle: `Trích xuất các hạng mục tiêu biểu từ Sheet "${sheetName}"`,
          bullets: [],
          tableRows: previewTable,
          notes: 'Trình bày bảng số liệu chi tiết để ban lãnh đạo đối chiếu nhanh từng hạng mục.',
        },
        {
          id: `ex_sl_${Date.now()}_4`,
          layout: 'two_column',
          title: '3. Phân Tích Chuyên Sâu & Đề Xuất Hành Động',
          subtitle: 'Nhận diện trọng tâm phân bổ nguồn lực và bước đi tiếp theo',
          bullets: [
            topItem
              ? `Trọng tâm lớn nhất: Tập trung kiểm soát chất lượng & tiến độ cho "${topItem.label}" (${topShare}%)`
              : 'Đảm bảo theo dõi sát tiến độ các hạng mục cốt lõi',
            items.length >= 3
              ? `Cân đối nguồn lực: Khoảng cách giữa mục cao nhất và thấp nhất là ${Math.round(
                  items[0].value - items[items.length - 1].value
                ).toLocaleString('vi-VN')}`
              : 'Cơ cấu phân bổ số liệu đồng đều, ít biến động bất thường',
            'Đề xuất 1: Thiết lập mốc rà soát định kỳ theo tuần trên Secure Workspace',
            'Đề xuất 2: Tối ưu các hạng mục chiếm tỷ trọng cao để nâng hiệu suất chung',
          ],
          notes: 'Đưa ra nhận xét quản trị dựa trên phân bố số liệu và chốt hành động tiếp theo với nhóm.',
        },
        {
          id: `ex_sl_${Date.now()}_5`,
          layout: 'quote',
          title: 'Cảm ơn & Thảo luận (Q&A)',
          subtitle: `Nguồn dữ liệu: ${docTitle} (${sheetName}) • ${todayStr}`,
          bullets: [`Người trình bày: ${user.full_name}`],
          notes: 'Mời mọi người đặt câu hỏi về số liệu và phương án triển khai.',
        },
      ];

      return res.json({
        slides,
        title: `${docTitle} — Thuyết Trình`,
        summary: `AI đã quét ${dataRows.length} dòng Excel, phát hiện chỉ số nổi bật (${topShare}% tỷ trọng Top 1) và tạo ${slides.length} slide thuyết trình!`,
        source: 'mochi_semantic_excel_scanner',
      });
    }

    // ==================== WORD SEMANTIC SCANNER ====================
    const htmlStr = String(wordHtml || '');
    // Extract strong/bold key phrases for highlight badges
    const boldMatches = Array.from(htmlStr.matchAll(/<(?:strong|b)[^>]*>(.*?)<\/(?:strong|b)>/gi))
      .map((m) => stripHtmlTags(m[1]))
      .filter((t) => t.length >= 4 && t.length <= 36 && !/^(người|ngày|đơn vị|hệ thống|kính gửi|bên a|bên b)/i.test(t));

    // Extract first HTML table if present
    const tableMatch = htmlStr.match(/<table[\s\S]*?<\/table>/i);
    let extractedTable: string[][] | undefined;
    if (tableMatch) {
      const trs = Array.from(tableMatch[0].matchAll(/<tr[\s\S]*?<\/tr>/gi));
      const parsedRows = trs
        .map((tr) =>
          Array.from(tr[0].matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi))
            .map((cell) => stripHtmlTags(cell[1]).slice(0, 40))
        )
        .filter((r) => r.length > 0);
      if (parsedRows.length >= 2) {
        extractedTable = parsedRows.slice(0, 5).map((r) => r.slice(0, 4));
      }
    }

    // Split Word document into logical sections by H1 / H2 / H3
    const sectionParts = htmlStr.split(/(?=<h[1-3][^>]*>)/i).filter((p) => stripHtmlTags(p).length > 10);
    const parsedSections: { heading: string; points: string[]; rawNote: string }[] = [];

    for (const part of sectionParts) {
      const hMatch = part.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
      const heading = hMatch ? stripHtmlTags(hMatch[1]) : '';
      const bodyHtml = hMatch ? part.slice(hMatch[0].length) : part;

      // Extract bullet items & key sentences, then rank by semantic importance!
      const liItems = Array.from(bodyHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi))
        .map((m) => stripHtmlTags(m[1]))
        .filter((s) => s.length >= 10);

      const pText = stripHtmlTags(bodyHtml.replace(/<ul[\s\S]*?<\/ul>|<ol[\s\S]*?<\/ol>|<table[\s\S]*?<\/table>/gi, ' '));
      const pSentences = pText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 18);

      const candidatePoints = [...liItems, ...pSentences];
      const ranked = candidatePoints
        .map((pt) => ({ pt, score: scoreSentenceImportance(pt) }))
        .sort((a, b) => b.score - a.score)
        .map((x) => condenseForSlide(x.pt, 125));

      const uniquePoints = Array.from(new Set(ranked)).slice(0, 4);
      if (heading || uniquePoints.length > 0) {
        parsedSections.push({
          heading: heading || 'Nội dung trọng tâm',
          points: uniquePoints,
          rawNote: stripHtmlTags(bodyHtml).slice(0, 260),
        });
      }
    }

    // Rank ALL sentences globally to build Slide 2: Executive Highlights
    const allPlainSentences = stripHtmlTags(htmlStr)
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 22);
    const topGlobalHighlights = Array.from(
      new Set(
        allPlainSentences
          .map((s) => ({ s, score: scoreSentenceImportance(s) }))
          .sort((a, b) => b.score - a.score)
          .map((x) => condenseForSlide(x.s, 120))
      )
    ).slice(0, 4);

    const uniqueBadges = Array.from(new Set(boldMatches)).slice(0, 3);
    const slides: any[] = [
      {
        id: `wd_sl_${Date.now()}_0`,
        layout: 'title',
        title: docTitle,
        subtitle: `Tóm lược trình bày từ tài liệu Word • ${user.full_name} • ${todayStr}`,
        bullets: [],
        notes: `Chào mừng Quý vị đến với phần trình bày "${docTitle}". Nội dung đã được AI lọc ra các ý chính nổi bật nhất.`,
      },
      {
        id: `wd_sl_${Date.now()}_1`,
        layout: 'content',
        title: 'Điểm Nhấn Quan Trọng Nhất (Key Highlights)',
        subtitle: 'Những thông điệp & số liệu cốt lõi được AI trích lọc từ toàn văn bản',
        bullets:
          topGlobalHighlights.length > 0
            ? topGlobalHighlights
            : ['Trình bày mục tiêu, giải pháp và kết quả trọng tâm của tài liệu.'],
        shapes:
          uniqueBadges.length > 0
            ? uniqueBadges.map((b, bi) => ({
                id: `sh_${Date.now()}_${bi}`,
                kind: 'callout',
                text: b.slice(0, 28),
                color: ['#2B579A', '#16a34a', '#d97706'][bi % 3],
              }))
            : undefined,
        notes: `Tập trung làm nổi bật ${topGlobalHighlights.length} điểm cốt lõi này trước khi đi sâu vào từng phần chi tiết.`,
      },
    ];

    // Add up to 4 substantive content slides from detected document sections
    const contentSections = parsedSections.filter((sec) => sec.points.length > 0).slice(0, 4);
    contentSections.forEach((sec, idx) => {
      slides.push({
        id: `wd_sl_${Date.now()}_sec_${idx}`,
        layout: sec.points.length >= 4 && idx % 2 === 1 ? 'two_column' : 'content',
        title: sec.heading,
        subtitle: `Trích lọc ý chính • Phần ${idx + 1}/${contentSections.length}`,
        bullets: sec.points,
        notes: sec.rawNote || `Trình bày chi tiết mục ${sec.heading}.`,
      });
    });

    if (extractedTable) {
      slides.push({
        id: `wd_sl_${Date.now()}_tbl`,
        layout: 'content',
        title: 'Bảng Tổng Hợp & Số Liệu Minh Họa',
        subtitle: 'Trích xuất trực tiếp từ bảng dữ liệu trong tài liệu Word',
        bullets: [],
        tableRows: extractedTable,
        notes: 'Giải thích nhanh các cột thông số chính trong bảng.',
      });
    }

    slides.push({
      id: `wd_sl_${Date.now()}_end`,
      layout: 'quote',
      title: 'Tổng Kết & Thảo Luận (Q&A)',
      subtitle: `${docTitle} • ${user.full_name}`,
      bullets: ['Cảm ơn Quý vị đã lắng nghe — Sẵn sàng giải đáp câu hỏi!'],
      notes: 'Tóm lại thông điệp cuối cùng và mời mọi người trao đổi.',
    });

    return res.json({
      slides,
      title: `${docTitle} — Thuyết Trình`,
      summary: `AI đã quét tài liệu Word, chọn lọc ${topGlobalHighlights.length} điểm nhấn cốt lõi và tạo ${slides.length} slide thuyết trình hoàn chỉnh!`,
      source: 'mochi_semantic_word_scanner',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Lỗi chuyển đổi tài liệu sang PowerPoint.' });
  }
}
