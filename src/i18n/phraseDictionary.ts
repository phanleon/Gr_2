import type { LanguageCode } from './languages';

type PhraseRow = {
  en: string;
  de: string;
  zh: string;
  ja: string;
  ko: string;
};

/**
 * Layer-2 UI phrase dictionary (Vietnamese -> EN / DE / ZH / JA / KO)
 * Automatically translates common UI labels, buttons, headings, and placeholders
 * across all 25+ modules without needing manual edits on every sub-component.
 */
export const UI_PHRASE_DICTIONARY: Record<string, PhraseRow> = {
  // Navigation & Core Modules
  'Bảng tin': { en: 'Feed', de: 'Feed', zh: '动态', ja: 'フィード', ko: '피드' },
  'Bảng Tin': { en: 'Feed', de: 'Feed', zh: '动态', ja: 'フィード', ko: '피드' },
  'Bảng tin nội bộ': { en: 'Company Feed', de: 'Firmen-Feed', zh: '内部动态', ja: '社内フィード', ko: '사내 피드' },
  'Trò chuyện': { en: 'Chat', de: 'Chat', zh: '聊天', ja: 'チャット', ko: '채팅' },
  'Tiện ích': { en: 'Tools', de: 'Tools', zh: '应用', ja: 'ツール', ko: '도구' },
  'Phòng ban': { en: 'Departments', de: 'Abteilungen', zh: '部门', ja: '部署', ko: '부서' },
  'Phòng': { en: 'Rooms', de: 'Räume', zh: '房间', ja: 'ルーム', ko: '대화방' },
  'Cá nhân': { en: 'Profile', de: 'Profil', zh: '我的', ja: 'マイページ', ko: '내 정보' },
  'Đồng nghiệp': { en: 'Colleagues', de: 'Kollegen', zh: '同事', ja: '同僚', ko: '동료' },
  'Danh bạ Đồng nghiệp': { en: 'Colleagues Directory', de: 'Kollegenverzeichnis', zh: '同事通讯录', ja: '社員名簿', ko: '동료 디렉터리' },
  'Lịch Vạn Niên': { en: 'Lunar Calendar', de: 'Mondkalender', zh: '万年历', ja: '旧暦カレンダー', ko: '음력 달력' },
  'Lịch Âm Dương': { en: 'Lunar Calendar', de: 'Mondkalender', zh: '农历日历', ja: '旧暦カレンダー', ko: '음력 달력' },
  'Lịch Sự Kiện': { en: 'Event Calendar', de: 'Terminkalender', zh: '活动日历', ja: 'イベント予定', ko: '일정 캘린더' },
  'Lịch họp': { en: 'Meetings', de: 'Termine', zh: '会议日程', ja: '会議予定', ko: '회의 일정' },
  'Trợ lý AI': { en: 'AI Assistant', de: 'KI-Assistent', zh: 'AI 助手', ja: 'AIアシスタント', ko: 'AI 어시스턴트' },
  'Bảng Kanban': { en: 'Kanban Board', de: 'Kanban-Board', zh: '看板任务', ja: 'カンバンボード', ko: '칸반 보드' },
  'Nhiệm vụ': { en: 'Tasks', de: 'Aufgaben', zh: '任务', ja: 'タスク', ko: '업무' },
  'Trình ký': { en: 'Approvals', de: 'Freigaben', zh: '审批', ja: '承認', ko: '결재' },
  'Phê duyệt': { en: 'Approvals', de: 'Freigaben', zh: '审批', ja: '承認', ko: '결재' },
  'Chấm công': { en: 'Attendance', de: 'Zeiterfassung', zh: '考勤', ja: '勤怠', ko: '근태' },
  'Chấm công Face ID': { en: 'Face ID Attendance', de: 'Face-ID-Zeiterfassung', zh: '人脸考勤', ja: '顔認証勤怠', ko: 'Face ID 출퇴근' },
  'Kho Drive': { en: 'Cloud Drive', de: 'Cloud-Drive', zh: '云端网盘', ja: 'ドライブ', ko: '드라이브' },
  'Kho Tài Liệu': { en: 'Document Vault', de: 'Dokumententresor', zh: '文档库', ja: 'ドキュメント保管庫', ko: '문서 보관함' },
  'Kho Bảo Mật': { en: 'Secure Vault', de: 'Sicherer Tresor', zh: '安全保险库', ja: 'セキュア保管庫', ko: '보안 금고' },
  'Bảng trắng': { en: 'Whiteboard', de: 'Whiteboard', zh: '互动白板', ja: 'ホワイトボード', ko: '화이트보드' },
  'Thư viện Wiki': { en: 'Wiki Knowledge', de: 'Wiki-Wissen', zh: '知识库 Wiki', ja: '社内Wiki', ko: '사내 위키' },
  'Quản trị Hệ thống': { en: 'System Admin', de: 'Systemverwaltung', zh: '系统管理', ja: 'システム管理', ko: '시스템 관리' },
  'Sao lưu': { en: 'Backup', de: 'Sicherung', zh: '备份', ja: 'バックアップ', ko: '백업' },
  'Thống kê': { en: 'Analytics', de: 'Analytik', zh: '统计分析', ja: '分析', ko: '통계' },
  'Giao diện': { en: 'Themes', de: 'Design', zh: '主题外观', ja: 'テーマ', ko: '테마' },
  'Giao diện & Chủ đề': { en: 'Appearance & Theme', de: 'Design & Thema', zh: '外观与主题', ja: '外観とテーマ', ko: '화면 및 테마' },
  'Đổi mật khẩu': { en: 'Change Password', de: 'Passwort ändern', zh: '修改密码', ja: 'パスワード変更', ko: '비밀번호 변경' },
  'Bảo mật 2 lớp (2FA)': { en: 'Two-Factor Auth (2FA)', de: '2-Faktor-Schutz (2FA)', zh: '双重验证 (2FA)', ja: '二要素認証 (2FA)', ko: '2단계 인증 (2FA)' },
  'Đăng ký khuôn mặt': { en: 'Enroll Face ID', de: 'Face ID registrieren', zh: '录入人脸', ja: '顔認証を登録', ko: '얼굴 등록' },
  'Gọi Video': { en: 'Video Call', de: 'Videoanruf', zh: '视频通话', ja: 'ビデオ通話', ko: '영상 통화' },
  'Gọi Thoại': { en: 'Voice Call', de: 'Sprachanruf', zh: '语音通话', ja: '音声通話', ko: '음성 통화' },
  'Đăng xuất': { en: 'Sign Out', de: 'Abmelden', zh: '退出登录', ja: 'ログアウト', ko: '로그아웃' },
  'Đăng nhập': { en: 'Sign In', de: 'Anmelden', zh: '登录', ja: 'ログイン', ko: '로그인' },
  'Đăng nhập hệ thống': { en: 'Sign in to Workspace', de: 'Im Workspace anmelden', zh: '登录工作空间', ja: 'ワークスペースにログイン', ko: '워크스페이스 로그인' },
  'Tên đăng nhập': { en: 'Username', de: 'Benutzername', zh: '用户名', ja: 'ユーザー名', ko: '아이디' },
  'Mật khẩu': { en: 'Password', de: 'Passwort', zh: '密码', ja: 'パスワード', ko: '비밀번호' },
  'Đổi Server': { en: 'Change Server', de: 'Server ändern', zh: '切换服务器', ja: 'サーバー変更', ko: '서버 변경' },

  // Common Buttons & Actions
  'Gửi': { en: 'Send', de: 'Senden', zh: '发送', ja: '送信', ko: '전송' },
  'Lưu': { en: 'Save', de: 'Speichern', zh: '保存', ja: '保存', ko: '저장' },
  'Hủy': { en: 'Cancel', de: 'Abbrechen', zh: '取消', ja: 'キャンセル', ko: '취소' },
  'Đóng': { en: 'Close', de: 'Schließen', zh: '关闭', ja: '閉じる', ko: '닫기' },
  'Xóa': { en: 'Delete', de: 'Löschen', zh: '删除', ja: '削除', ko: '삭제' },
  'Chỉnh sửa': { en: 'Edit', de: 'Bearbeiten', zh: '编辑', ja: '編集', ko: '편집' },
  'Tạo mới': { en: 'New', de: 'Neu', zh: '新建', ja: '新規', ko: '새로 만들기' },
  'Làm mới': { en: 'Refresh', de: 'Aktualisieren', zh: '刷新', ja: '更新', ko: '새로고침' },
  'Tìm kiếm': { en: 'Search', de: 'Suchen', zh: '搜索', ja: '検索', ko: '검색' },
  'Tìm kiếm...': { en: 'Search...', de: 'Suchen...', zh: '搜索...', ja: '検索...', ko: '검색...' },
  'Tải lên': { en: 'Upload', de: 'Hochladen', zh: '上传', ja: 'アップロード', ko: '업로드' },
  'Tải xuống': { en: 'Download', de: 'Herunterladen', zh: '下载', ja: 'ダウンロード', ko: '다운로드' },
  'Tất cả': { en: 'All', de: 'Alle', zh: '全部', ja: 'すべて', ko: '전체' },
  'Hôm nay': { en: 'Today', de: 'Heute', zh: '今天', ja: '今日', ko: '오늘' },
  'Xác nhận': { en: 'Confirm', de: 'Bestätigen', zh: '确认', ja: '確認', ko: '확인' },
  'Tiếp tục': { en: 'Continue', de: 'Weiter', zh: '继续', ja: '続行', ko: '계속' },
  'Quay lại': { en: 'Back', de: 'Zurück', zh: '返回', ja: '戻る', ko: '뒤로' },
  'Cài đặt': { en: 'Settings', de: 'Einstellungen', zh: '设置', ja: '設定', ko: '설정' },
  'Xem': { en: 'View', de: 'Öffnen', zh: '查看', ja: '表示', ko: '보기' },
  'Đọc hết': { en: 'Mark all read', de: 'Alle lesen', zh: '全部已读', ja: 'すべて既読', ko: '모두 읽음' },
  'Đang trực tuyến': { en: 'Online', de: 'Online', zh: '在线', ja: 'オンライン', ko: '온라인' },
  'Ngoại tuyến': { en: 'Offline', de: 'Offline', zh: '离线', ja: 'オフライン', ko: '오프라인' },
  'Nhập tin nhắn...': { en: 'Type a message...', de: 'Nachricht eingeben...', zh: '输入消息...', ja: 'メッセージを入力...', ko: '메시지를 입력하세요...' },
  'Hỏi bất cứ điều gì...': { en: 'Ask anything...', de: 'Frag irgendetwas...', zh: '随便问点什么...', ja: '何でも質問してください...', ko: '무엇이든 물어보세요...' },
  'Chế độ Nhắn tin': { en: 'Text Chat', de: 'Text-Chat', zh: '文字聊天', ja: 'テキストチャット', ko: '텍스트 채팅' },
  'Hội thoại': { en: 'Voice Mode', de: 'Sprachmodus', zh: '语音对话', ja: '音声会話', ko: '음성 대화' },
  'Nhắn tin': { en: 'Text', de: 'Text', zh: '文字', ja: 'テキスト', ko: '텍스트' },
  'Cuộc gọi đến': { en: 'Incoming Call', de: 'Eingehender Anruf', zh: '来电', ja: '着信中', ko: '수신 전화' },
  'Nghe máy': { en: 'Answer', de: 'Annehmen', zh: '接听', ja: '応答', ko: '받기' },
  'Từ chối': { en: 'Decline', de: 'Ablehnen', zh: '拒绝', ja: '拒否', ko: '거절' },
  'Kết thúc': { en: 'End Call', de: 'Auflegen', zh: '挂断', ja: '終了', ko: '종료' },
  'Đang gọi': { en: 'On Call', de: 'Im Gespräch', zh: '通话中', ja: '通話中', ko: '통화 중' },
  'Tạo bài viết': { en: 'New Post', de: 'Neuer Beitrag', zh: '发布动态', ja: '新規投稿', ko: '새 게시물' },
  'Đăng bài': { en: 'Publish', de: 'Veröffentlichen', zh: '发布', ja: '投稿する', ko: '게시' },
  'Bình luận': { en: 'Comment', de: 'Kommentieren', zh: '评论', ja: 'コメント', ko: '댓글' },
  'Thích': { en: 'Like', de: 'Gefällt mir', zh: '赞', ja: 'いいね', ko: '좋아요' },
  'Chia sẻ': { en: 'Share', de: 'Teilen', zh: '分享', ja: '共有', ko: '공유' },
  'Cần làm': { en: 'To Do', de: 'Offen', zh: '待办', ja: '未着手', ko: '할 일' },
  'Đang triển khai': { en: 'In Progress', de: 'In Arbeit', zh: '进行中', ja: '進行中', ko: '진행 중' },
  'Chờ nghiệm thu': { en: 'In Review', de: 'Prüfung', zh: '待审核', ja: 'レビュー中', ko: '검토 중' },
  'Hoàn thành': { en: 'Done', de: 'Erledigt', zh: '已完成', ja: '完了', ko: '완료' },
  'Tài liệu mới': { en: 'New Document', de: 'Neues Dokument', zh: '新建文档', ja: '新規ドキュメント', ko: '새 문서' },
  'Xuất file': { en: 'Export', de: 'Exportieren', zh: '导出', ja: 'エクスポート', ko: '내보내기' },
  'In ấn': { en: 'Print', de: 'Drucken', zh: '打印', ja: '印刷', ko: '인쇄' },
  'Tạo phòng mới': { en: 'Create Room', de: 'Raum erstellen', zh: '创建房间', ja: 'ルーム作成', ko: '방 만들기' },
  'Tham gia phòng': { en: 'Join Room', de: 'Raum beitreten', zh: '加入房间', ja: 'ルーム参加', ko: '방 참여' },
  'Công việc hàng ngày': { en: 'Daily Work', de: 'Tägliche Arbeit', zh: '日常办公', ja: '日常業務', ko: '일일 업무' },
  'Kết nối & Cộng tác': { en: 'Connect & Collaborate', de: 'Kommunikation & Team', zh: '沟通与协作', ja: '連携・コミュニケーション', ko: '소통 및 협업' },
  'Quản trị & Hệ thống': { en: 'Admin & System', de: 'Verwaltung & System', zh: '管理与系统', ja: '管理・システム', ko: '관리 및 시스템' },
  'Tiện ích nổi bật': { en: 'Featured Tools', de: 'Beliebte Tools', zh: '常用工具', ja: 'よく使うツール', ko: '주요 도구' },
  'Thiền Định 3D': { en: '3D Meditation', de: '3D-Meditation', zh: '3D 冥想', ja: '3D瞑想', ko: '3D 명상' },
  'An Tịnh': { en: 'Meditation', de: 'Meditation', zh: '静心冥想', ja: '瞑想', ko: '명상' },
  'Kiểm duyệt': { en: 'Moderation', de: 'Moderation', zh: '内容审核', ja: 'モデレーション', ko: '관리' },
  'Kênh Toàn Thể Công Ty': { en: 'Company-Wide Channel', de: 'Unternehmenskanal', zh: '全公司频道', ja: '全社チャンネル', ko: '전사 채널' },
  'Kênh Truyền Chung Toàn Công Ty': { en: 'Company-Wide Channel', de: 'Unternehmenskanal', zh: '全公司频道', ja: '全社チャンネル', ko: '전사 채널' },
};

export function translateUiPhrase(text: string, lang: LanguageCode): string | null {
  if (lang === 'vi') return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 80) return null;
  const row = UI_PHRASE_DICTIONARY[trimmed];
  if (!row) return null;
  const translated = row[lang];
  if (!translated) return null;
  // Preserve leading/trailing whitespace
  const leading = text.match(/^\s*/)?.[0] || '';
  const trailing = text.match(/\s*$/)?.[0] || '';
  return `${leading}${translated}${trailing}`;
}
