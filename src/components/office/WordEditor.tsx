import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useIsMobileLayout } from '../../utils/platform';
import {
  autoFixSpellingInHtml,
  highlightSpellingErrorsInHtml,
  scanVietnameseSpelling,
  stripSpellingHighlights,
} from '../../utils/vietnameseSpellChecker';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Table as TableIcon,
  Undo2,
  Redo2,
  Download,
  Upload,
  Sparkles,
  Printer,
  Search,
  Wand2,
  Image as ImageIcon,
  Minus,
  Indent,
  Outdent,
  Subscript,
  Superscript,
  Eraser,
  FilePlus,
  ZoomIn,
  ZoomOut,
  Link2,
  Calendar,
  MessageSquarePlus,
  Volume2,
  VolumeX,
  BookOpen,
  Square,
  Trash2,
  Paintbrush,
  PenTool,
  Mail,
  Lock,
  Unlock,
  History,
  Mic,
  MicOff,
  Maximize2,
  Minimize2,
  CheckCheck,
} from 'lucide-react';
import {
  exportWordToDocx,
  exportWordToHtml,
  exportWordToMarkdown,
  exportWordToTxt,
  exportWordToRtf,
  exportHtmlToPdfPrint,
  importWordFile,
  OfficeSlide,
} from '../../utils/officeExporters';
import {
  WORD_TEMPLATES,
  COVER_PAGES,
  SMARTART_BLOCKS,
  EQUATION_TEMPLATES,
  WORD_DOC_THEMES,
} from '../../utils/wordTemplates';
import {
  SignatureDrawModal,
  MailMergeModal,
  CitationModal,
  VersionHistoryModal,
  WordVersionSnapshot,
} from './WordProModals';
import {
  speakAsCuteMochi,
  stopMochiSpeaking,
  startSiriVoiceRecognition,
  SiriRecognitionHandle,
} from '../../utils/mochiVoiceEngine';

interface WordEditorProps {
  title: string;
  html: string;
  onChangeTitle: (t: string) => void;
  onChangeHtml: (h: string) => void;
  onConvertToPpt?: (pptTitle: string, slides: OfficeSlide[]) => void;
  serverUrl: string;
  token: string | null;
}

type WordRibbonTab =
  | 'home'
  | 'insert'
  | 'draw'
  | 'design'
  | 'layout'
  | 'references'
  | 'mailings'
  | 'review'
  | 'view'
  | 'ai';

interface WordComment {
  id: string;
  text: string;
  at: string;
}

const SYMBOLS = ['©', '®', '™', '€', '£', '¥', '₫', '±', '×', '÷', '≤', '≥', '≠', '∞', '√', '°', '→', '★', '✓'];

const PAPER_WIDTHS: Record<'A4' | 'A5' | 'Letter' | 'A3', number> = {
  A4: 794,
  A5: 560,
  Letter: 816,
  A3: 980,
};

export const WordEditor: React.FC<WordEditorProps> = ({
  title,
  html,
  onChangeTitle,
  onChangeHtml,
  onConvertToPpt,
  serverUrl,
  token,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const dictationRef = useRef<SiriRecognitionHandle | null>(null);

  const [activeTab, setActiveTab] = useState<WordRibbonTab>('home');
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [showTablePicker, setShowTablePicker] = useState(false);
  const [hoverGrid, setHoverGrid] = useState<{ r: number; c: number }>({ r: 3, c: 3 });

  // View Modes
  const [viewMode, setViewMode] = useState<'print' | 'web' | 'read'>('print');
  const [focusMode, setFocusMode] = useState(false);
  const [mobileRibbonOpen, setMobileRibbonOpen] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [showGridlines, setShowGridlines] = useState(false);
  const [showPilcrow, setShowPilcrow] = useState(false);
  const [showNavPane, setShowNavPane] = useState(false);
  const [showCommentsPane, setShowCommentsPane] = useState(false);

  // Page Design & Layout
  const [docThemeId, setDocThemeId] = useState('modern');
  const [paperSize, setPaperSize] = useState<'A4' | 'A5' | 'Letter' | 'A3'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [marginMode, setMarginMode] = useState<'normal' | 'narrow' | 'wide'>('normal');
  const [columns, setColumns] = useState<1 | 2 | 3>(1);
  const [lineSpacing, setLineSpacing] = useState<'1.0' | '1.15' | '1.5' | '2.0'>('1.5');
  const [watermark, setWatermark] = useState<string>('');
  const [pageColor, setPageColor] = useState<string>('#ffffff');
  const [pageBorder, setPageBorder] = useState<'none' | 'box' | 'double'>('none');
  const [showHeaderFooter, setShowHeaderFooter] = useState(false);
  const [docHeader, setDocHeader] = useState('Secure Remote Workspace — Tài liệu nội bộ');
  const [docFooter, setDocFooter] = useState('Trang 1 • Bảo mật doanh nghiệp');
  const [zoom, setZoom] = useState(100);

  // Pro Features: Format Painter, Track Changes, Read-Only Lock, Modals, Dictation
  const [copiedFormat, setCopiedFormat] = useState<{ bold: boolean; italic: boolean; underline: boolean } | null>(null);
  const [trackChanges, setTrackChanges] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [showDrawModal, setShowDrawModal] = useState(false);
  const [showMailMerge, setShowMailMerge] = useState(false);
  const [showCitationModal, setShowCitationModal] = useState(false);
  const [showVersionsModal, setShowVersionsModal] = useState(false);
  const [versions, setVersions] = useState<WordVersionSnapshot[]>([]);
  const [captionCounter, setCaptionCounter] = useState({ fig: 1, tbl: 1 });
  const [isDictating, setIsDictating] = useState(false);

  // Review & Tools
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(true);
  const [comments, setComments] = useState<WordComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isReadingAloud, setIsReadingAloud] = useState(false);
  const [showFind, setShowFind] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== html) {
      editorRef.current.innerHTML = html;
    }
  }, [html]);

  useEffect(() => () => {
    stopMochiSpeaking();
    dictationRef.current?.stop();
  }, []);

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 2800);
  };

  const exec = (cmd: string, value?: string) => {
    if (isReadOnly || viewMode === 'read') return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    if (editorRef.current) onChangeHtml(editorRef.current.innerHTML);
  };

  const handleFormatPainter = () => {
    if (!copiedFormat) {
      setCopiedFormat({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
      });
      showToast('🖌️ Đã sao chép định dạng — bôi đen chữ khác rồi bấm lại để áp dụng!');
    } else {
      if (copiedFormat.bold !== document.queryCommandState('bold')) exec('bold');
      if (copiedFormat.italic !== document.queryCommandState('italic')) exec('italic');
      if (copiedFormat.underline !== document.queryCommandState('underline')) exec('underline');
      setCopiedFormat(null);
      showToast('✨ Đã dán định dạng thành công!');
    }
  };

  const transformSelectionCase = (mode: 'upper' | 'lower' | 'title') => {
    const sel = window.getSelection();
    if (!sel || !sel.toString()) return;
    const raw = sel.toString();
    const text =
      mode === 'upper'
        ? raw.toUpperCase()
        : mode === 'lower'
        ? raw.toLowerCase()
        : raw.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    exec('insertText', text);
  };

  const insertTable = (rows = 3, cols = 3) => {
    const headerCells = Array.from({ length: cols })
      .map((_, i) => `<th style="border:1px solid #8c8c8c;padding:6px 10px;background:#e8eef7;font-weight:700;">Cột ${i + 1}</th>`)
      .join('');
    const bodyRows = Array.from({ length: Math.max(1, rows - 1) })
      .map(
        (_, r) =>
          `<tr>${Array.from({ length: cols })
            .map((__, c) => `<td style="border:1px solid #8c8c8c;padding:6px 10px;">Ô ${r + 1}.${c + 1}</td>`)
            .join('')}</tr>`
      )
      .join('');
    exec(
      'insertHTML',
      `<table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:14px;"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table><p></p>`
    );
    setShowTablePicker(false);
  };

  const insertHyperlink = () => {
    const url = window.prompt('Nhập đường dẫn URL (ví dụ: https://google.com):', 'https://');
    if (url && url.trim()) exec('createLink', url.trim());
  };

  const insertAutoToc = () => {
    const tmp = document.createElement('div');
    tmp.innerHTML = editorRef.current?.innerHTML || html;
    const headings = Array.from(tmp.querySelectorAll('h1, h2, h3')).map((h) => ({
      level: h.tagName.toLowerCase(),
      text: (h.textContent || '').trim(),
    }));
    if (headings.length === 0) {
      showToast('Chưa có Heading 1/2/3 để tạo Mục lục tự động.');
      return;
    }
    const tocHtml = `<div style="border:1px solid #cbd5e1;background:#f8fafc;padding:12px 16px;border-radius:6px;margin:12px 0;"><div style="font-weight:800;color:#2B579A;margin-bottom:6px;">MỤC LỤC TỰ ĐỘNG</div>${headings
      .map(
        (h) =>
          `<div style="margin-left:${h.level === 'h1' ? 0 : h.level === 'h2' ? 16 : 32}px;font-size:13px;line-height:1.6;">• ${h.text}</div>`
      )
      .join('')}</div><p></p>`;
    const updated = tocHtml + (editorRef.current?.innerHTML || html);
    if (editorRef.current) editorRef.current.innerHTML = updated;
    onChangeHtml(updated);
    showToast('📑 Đã chèn Mục lục tự động lên đầu tài liệu!');
  };

  const insertFootnote = () => {
    const note = window.prompt('Nhập nội dung chú thích cuối trang (Footnote):');
    if (!note) return;
    exec('insertHTML', `<sup style="color:#2B579A;font-weight:700;">[*]</sup>`);
    const next = `${editorRef.current?.innerHTML || html}<p style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:6px;margin-top:16px;">[*] ${note}</p>`;
    if (editorRef.current) editorRef.current.innerHTML = next;
    onChangeHtml(next);
  };

  const insertCaption = (kind: 'fig' | 'tbl') => {
    const desc = window.prompt(kind === 'fig' ? 'Nhập tên Hình:' : 'Nhập tên Bảng:', 'Mô tả nội dung');
    if (!desc) return;
    const num = kind === 'fig' ? captionCounter.fig : captionCounter.tbl;
    setCaptionCounter((prev) => ({ ...prev, [kind]: num + 1 }));
    const label = kind === 'fig' ? `Hình ${num}` : `Bảng ${num}`;
    exec('insertHTML', `<p style="text-align:center;font-size:13px;font-style:italic;color:#334155;"><strong>${label}:</strong> ${desc}</p><p></p>`);
  };

  const handleSortParagraphs = () => {
    const div = document.createElement('div');
    div.innerHTML = editorRef.current?.innerHTML || html;
    const list = div.querySelector('ul, ol');
    if (list) {
      const items = Array.from(list.querySelectorAll(':scope > li'));
      items.sort((a, b) => (a.textContent || '').localeCompare(b.textContent || '', 'vi'));
      items.forEach((li) => list.appendChild(li));
      if (editorRef.current) editorRef.current.innerHTML = div.innerHTML;
      onChangeHtml(div.innerHTML);
      showToast('Đã sắp xếp danh sách theo thứ tự A → Z!');
    } else {
      showToast('Hãy tạo danh sách gạch đầu dòng/đánh số để sắp xếp A → Z.');
    }
  };

  const handleConvertSelectionToTable = () => {
    const sel = window.getSelection()?.toString().trim();
    if (!sel) {
      showToast('Hãy bôi đen các dòng văn bản để chuyển thành Bảng!');
      return;
    }
    const lines = sel.split('\n').filter(Boolean);
    const rowsHtml = lines
      .map(
        (line, idx) =>
          `<tr>${line
            .split(/[,|\t]/)
            .map((cell) =>
              idx === 0
                ? `<th style="border:1px solid #94a3b8;padding:6px;background:#e8eef7;">${cell.trim()}</th>`
                : `<td style="border:1px solid #94a3b8;padding:6px;">${cell.trim()}</td>`
            )
            .join('')}</tr>`
      )
      .join('');
    exec('insertHTML', `<table style="width:100%;border-collapse:collapse;margin:10px 0;">${rowsHtml}</table><p></p>`);
    showToast('✨ Đã chuyển văn bản thành Bảng!');
  };

  const handleToggleDictation = () => {
    if (isDictating) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setIsDictating(false);
      return;
    }
    setIsDictating(true);
    dictationRef.current = startSiriVoiceRecognition({
      onInterim: () => {},
      onFinal: (spoken) => {
        exec('insertText', spoken + ' ');
        showToast(`🎙️ Đã chèn: "${spoken.slice(0, 32)}..."`);
      },
      onError: (err) => {
        showToast(err);
        setIsDictating(false);
      },
      onEnd: () => setIsDictating(false),
    });
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        exec('insertHTML', `<p style="text-align:center;"><img src="${reader.result}" style="max-width:85%;border-radius:4px;margin:8px auto;" /></p><p></p>`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleReplaceAll = () => {
    if (!findText || !editorRef.current) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updated = editorRef.current.innerHTML.replace(new RegExp(escaped, 'g'), replaceText);
    editorRef.current.innerHTML = updated;
    onChangeHtml(updated);
    showToast(`Đã thay thế "${findText}" → "${replaceText}"`);
  };

  const toggleReadAloud = () => {
    if (isReadingAloud) {
      stopMochiSpeaking();
      setIsReadingAloud(false);
      return;
    }
    const text = (editorRef.current?.innerText || plainText).slice(0, 700);
    if (!text) return;
    setIsReadingAloud(true);
    speakAsCuteMochi(text, 'focused', { serverUrl, token, onEnd: () => setIsReadingAloud(false) });
  };

  const handleConvertWordToPpt = async () => {
    if (!onConvertToPpt) return;
    setAiLoading(true);
    showToast('🔍 AI đang quét nội dung chính & làm nổi bật sang PowerPoint...');
    try {
      const res = await fetch(`${serverUrl}/api/ai/office-to-ppt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          sourceType: 'word',
          title,
          wordHtml: editorRef.current?.innerHTML || html,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.slides) && data.slides.length > 0) {
        onConvertToPpt(data.title || `${title} — Thuyết Trình`, data.slides);
      } else {
        showToast('⚠️ Không thể chuyển đổi sang PowerPoint lúc này.');
      }
    } catch {
      showToast('⚠️ Lỗi kết nối máy chủ AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const runWordAi = async (action: 'generate' | 'polish' | 'summarize' | 'translate') => {
    setAiLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/ai/office-assist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'word', action, prompt: aiPrompt || title, content: editorRef.current?.innerHTML || html }),
      });
      const data = await res.json();
      if (res.ok && data.html) {
        const nextHtml = action === 'summarize' ? `${html}<hr/>${data.html}` : data.html;
        if (editorRef.current) editorRef.current.innerHTML = nextHtml;
        onChangeHtml(nextHtml);
        showToast('✨ AI đã hoàn tất xử lý văn bản!');
      }
    } catch {
      showToast('⚠️ Không thể kết nối AI Office.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importWordFile(file);
      onChangeTitle(imported.title);
      if (editorRef.current) editorRef.current.innerHTML = imported.html;
      onChangeHtml(imported.html);
      showToast(`📂 Đã mở "${file.name}"`);
    } catch {
      showToast('⚠️ Không đọc được file này.');
    }
    e.target.value = '';
  };

  const handleAcceptTrackChanges = () => {
    if (!editorRef.current) return;
    const cleaned = editorRef.current.innerHTML.replace(/color:\s*rgb\(220,\s*38,\s*38\);?/gi, '').replace(/#dc2626/gi, '#111827');
    editorRef.current.innerHTML = cleaned;
    onChangeHtml(cleaned);
    setTrackChanges(false);
    showToast('✅ Đã chấp nhận toàn bộ chỉnh sửa (Accept All)!');
  };

  const outlineHeadings = useMemo(() => {
    const div = document.createElement('div');
    div.innerHTML = html;
    return Array.from(div.querySelectorAll('h1, h2, h3')).map((h, i) => ({
      id: i,
      level: h.tagName.toLowerCase(),
      text: (h.textContent || '').trim(),
    }));
  }, [html]);

  const scrollToHeading = (index: number) => {
    const els = editorRef.current?.querySelectorAll('h1, h2, h3');
    els?.[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  const isMobile = useIsMobileLayout();
  const spellIssues = useMemo(() => {
    if (!spellCheckEnabled) return [];
    const plain = stripSpellingHighlights(html).replace(/<[^>]+>/g, ' ');
    return scanVietnameseSpelling(plain);
  }, [html, spellCheckEnabled]);

  const handleMarkSpellingErrors = () => {
    const current = editorRef.current?.innerHTML || html;
    const { html: marked, count } = highlightSpellingErrorsInHtml(current);
    if (editorRef.current) editorRef.current.innerHTML = marked;
    onChangeHtml(marked);
    showToast(
      count > 0
        ? `🔍 Đã đánh dấu gạch đỏ ${count} lỗi chính tả — chạm vào từ gạch đỏ để sửa nhanh!`
        : '✅ Không phát hiện lỗi chính tả tiếng Việt!'
    );
  };

  const handleAutoFixSpelling = () => {
    const current = editorRef.current?.innerHTML || html;
    const { html: fixed, fixedCount } = autoFixSpellingInHtml(current);
    if (editorRef.current) editorRef.current.innerHTML = fixed;
    onChangeHtml(fixed);
    showToast(
      fixedCount > 0
        ? `✨ Đã tự động sửa ${fixedCount} lỗi chính tả!`
        : '✅ Văn bản đã chuẩn chính tả!'
    );
  };

  const handleClearSpellingMarks = () => {
    const current = editorRef.current?.innerHTML || html;
    const cleaned = stripSpellingHighlights(current);
    if (editorRef.current) editorRef.current.innerHTML = cleaned;
    onChangeHtml(cleaned);
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target && target.classList.contains('spell-err')) {
      const suggestion = target.getAttribute('data-suggestion');
      if (suggestion) {
        const textNode = document.createTextNode(suggestion);
        target.parentNode?.replaceChild(textNode, target);
        if (editorRef.current) {
          onChangeHtml(editorRef.current.innerHTML);
        }
        showToast(`✓ Đã sửa thành "${suggestion}"`);
      }
    }
  };

  const currentDocTheme = WORD_DOC_THEMES.find((t) => t.id === docThemeId) || WORD_DOC_THEMES[0];
  const basePageW = orientation === 'landscape' ? Math.round(PAPER_WIDTHS[paperSize] * 1.28) : PAPER_WIDTHS[paperSize];
  const pagePaddingClass = isMobile
    ? 'px-4 py-5'
    : marginMode === 'narrow'
    ? 'px-7 py-8'
    : marginMode === 'wide'
    ? 'px-20 py-14'
    : 'px-14 py-12';
  const cleanHtmlForExport = stripSpellingHighlights(html);
  const exportFullHtml = showHeaderFooter
    ? `<div style="font-size:11px;color:#64748b;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-bottom:18px;">${docHeader}</div>${cleanHtmlForExport}<div style="font-size:11px;color:#64748b;border-top:1px solid #cbd5e1;padding-top:6px;margin-top:24px;text-align:right;">${docFooter}</div>`
    : cleanHtmlForExport;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F3F2F1] text-[#252423] select-none relative">
      <input ref={fileInputRef} type="file" accept=".docx,.html,.htm,.md,.txt" onChange={handleImport} className="hidden" />
      <input ref={imgInputRef} type="file" accept="image/*" onChange={handleInsertImage} className="hidden" />

      {/* 1. Authentic Microsoft Word Blue Title Bar (#2B579A) */}
      <div className="h-8 sm:h-9 bg-[#2B579A] text-white px-2 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 text-xs">
        <div className="flex items-center space-x-1 sm:space-x-2">
          <span className="hidden sm:flex font-black text-sm tracking-tight items-center space-x-1.5">
            <span className="w-5 h-5 rounded bg-white text-[#2B579A] flex items-center justify-center font-black text-xs">W</span>
            <span>Word 365</span>
          </span>
          <span className="hidden sm:inline text-white/30">|</span>
          <button type="button" onClick={() => exec('undo')} className="p-1 rounded hover:bg-white/15" title="Hoàn tác (Ctrl+Z)"><Undo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => exec('redo')} className="hidden sm:inline-flex p-1 rounded hover:bg-white/15" title="Làm lại (Ctrl+Y)"><Redo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => exportWordToDocx(title, exportFullHtml)} className="px-1.5 sm:px-2 py-0.5 rounded hover:bg-white/15 flex items-center space-x-1 font-semibold"><Download className="w-3.5 h-3.5" /><span className="hidden md:inline">Lưu .DOCX</span></button>
          <button type="button" onClick={() => setShowVersionsModal(true)} className="hidden sm:inline-flex p-1 rounded hover:bg-white/15" title="Lịch sử phiên bản"><History className="w-3.5 h-3.5" /></button>
        </div>

        <div className="flex items-center space-x-1.5 min-w-0 flex-1 justify-center">
          <input type="text" value={title} onChange={(e) => onChangeTitle(e.target.value)} className="bg-white/15 hover:bg-white/25 focus:bg-white focus:text-[#252423] rounded px-2 py-0.5 text-xs font-semibold text-center focus:outline-none w-full max-w-[160px] sm:max-w-[240px] truncate transition" />
          {isReadOnly && <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px]">READ-ONLY</span>}
        </div>

        <div className="flex items-center space-x-1">
          {statusNotice && <span className="hidden md:inline bg-white/20 px-2 py-0.5 rounded text-[11px] font-semibold">{statusNotice}</span>}
          <button type="button" onClick={() => setFocusMode((v) => !v)} className="hidden sm:inline-flex p-1 rounded hover:bg-white/15" title={focusMode ? 'Hiện thanh Ribbon' : 'Chế độ Tập trung (Focus Mode)'}>
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button type="button" onClick={() => { setFocusMode(false); setActiveTab('ai'); setMobileRibbonOpen(true); }} className="p-1 rounded bg-white/15 hover:bg-white/25 text-white flex items-center justify-center" title="Trợ lý AI">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </button>
        </div>
      </div>

      {/* 2. Authentic Full 11-Tab Ribbon Strip (Tap tab on Mobile to expand/collapse tools!) */}
      {!focusMode && (
        <div className="bg-white border-b border-[#E1DFDD] px-1.5 sm:px-2 flex items-center space-x-0.5 shrink-0 text-[11px] sm:text-xs overflow-x-auto scroll-touch">
          <button type="button" onClick={() => setShowFileMenu((v) => !v)} className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 bg-[#2B579A] hover:bg-[#1E447C] text-white font-semibold rounded-t-sm mr-0.5 shrink-0">File</button>
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'insert', label: 'Insert' },
              { id: 'draw', label: 'Draw' },
              { id: 'design', label: 'Design' },
              { id: 'layout', label: 'Layout' },
              { id: 'references', label: 'References' },
              { id: 'mailings', label: 'Mailings' },
              { id: 'review', label: 'Review' },
              { id: 'view', label: 'View' },
              { id: 'ai', label: '✨' },
            ] as { id: WordRibbonTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (isMobile) {
                  if (activeTab === tab.id && mobileRibbonOpen) {
                    setMobileRibbonOpen(false);
                  } else {
                    setActiveTab(tab.id);
                    setMobileRibbonOpen(true);
                  }
                } else {
                  setActiveTab(tab.id);
                }
                setShowFileMenu(false);
              }}
              className={`px-2 sm:px-2.5 py-1 sm:py-1.5 font-semibold border-b-2 transition whitespace-nowrap ${
                activeTab === tab.id && (!isMobile || mobileRibbonOpen)
                  ? 'border-[#2B579A] text-[#2B579A]'
                  : 'border-transparent text-[#323130] hover:bg-[#F3F2F1]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* File Backstage Dropdown Menu (Templates + Version History + Export 6 formats) */}
      {showFileMenu && (
        <div className="absolute left-2 top-[70px] w-72 bg-white shadow-2xl border border-[#D2D0CE] rounded-md py-1.5 z-50 text-xs max-h-[75vh] overflow-y-auto">
          <button type="button" onClick={() => { fileInputRef.current?.click(); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-[#F3F2F1] flex items-center space-x-2.5 font-semibold"><Upload className="w-4 h-4 text-[#2B579A]" /><span>Mở file (.DOCX, .HTML, .MD, .TXT)</span></button>
          <button type="button" onClick={() => { onChangeHtml('<h1>Tài liệu mới</h1><p></p>'); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-[#F3F2F1] flex items-center space-x-2.5 font-semibold"><FilePlus className="w-4 h-4 text-slate-600" /><span>Trang trắng mới</span></button>
          <button type="button" onClick={() => { setShowVersionsModal(true); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-[#F3F2F1] flex items-center space-x-2.5 font-semibold"><History className="w-4 h-4 text-indigo-600" /><span>Lịch sử phiên bản ({versions.length})</span></button>

          <div className="my-1 border-t border-[#E1DFDD]" />
          <div className="px-4 py-1 text-[10px] font-bold uppercase text-slate-400">Mẫu văn bản chuẩn VN (Templates)</div>
          {WORD_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                onChangeTitle(tpl.name);
                if (editorRef.current) editorRef.current.innerHTML = tpl.html;
                onChangeHtml(tpl.html);
                setShowFileMenu(false);
                showToast(`📄 Đã mở mẫu "${tpl.name}"`);
              }}
              className="w-full px-4 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center space-x-2 font-medium"
            >
              <span>{tpl.emoji}</span><span>{tpl.name}</span>
            </button>
          ))}

          <div className="my-1 border-t border-[#E1DFDD]" />
          <div className="px-4 py-1 text-[10px] font-bold uppercase text-slate-400">Xuất / Lưu dưới dạng (Save As)</div>
          <button type="button" onClick={() => { exportWordToDocx(title, exportFullHtml); setShowFileMenu(false); }} className="w-full px-4 py-1.5 text-left hover:bg-blue-50 flex justify-between font-semibold"><span>📘 Microsoft Word</span><span className="font-mono text-[#2B579A]">.DOCX</span></button>
          <button type="button" onClick={() => { exportHtmlToPdfPrint(title, exportFullHtml, orientation === 'landscape'); setShowFileMenu(false); }} className="w-full px-4 py-1.5 text-left hover:bg-rose-50 flex justify-between font-semibold"><span>📕 Xuất / In PDF</span><span className="font-mono text-rose-600">.PDF</span></button>
          <button type="button" onClick={() => { exportWordToRtf(title, exportFullHtml); setShowFileMenu(false); }} className="w-full px-4 py-1.5 text-left hover:bg-indigo-50 flex justify-between font-semibold"><span>📑 Rich Text Format</span><span className="font-mono text-indigo-600">.RTF</span></button>
          <button type="button" onClick={() => { exportWordToHtml(title, exportFullHtml); setShowFileMenu(false); }} className="w-full px-4 py-1.5 text-left hover:bg-amber-50 flex justify-between font-semibold"><span>🌐 Trang Web</span><span className="font-mono text-amber-600">.HTML</span></button>
          <button type="button" onClick={() => { exportWordToMarkdown(title, exportFullHtml); setShowFileMenu(false); }} className="w-full px-4 py-1.5 text-left hover:bg-purple-50 flex justify-between font-semibold"><span>📝 Markdown</span><span className="font-mono text-purple-600">.MD</span></button>
          <button type="button" onClick={() => { exportWordToTxt(title, exportFullHtml); setShowFileMenu(false); }} className="w-full px-4 py-1.5 text-left hover:bg-slate-100 flex justify-between font-semibold"><span>📄 Văn bản thuần</span><span className="font-mono text-slate-600">.TXT</span></button>
        </div>
      )}

      {/* 3. Authentic Ribbon Command Panel (Collapsible on Mobile for maximum writing space!) */}
      {!focusMode && (!isMobile || mobileRibbonOpen) && (
        <div className="bg-white border-b border-[#D2D0CE] px-2 sm:px-3 py-1 sm:py-1.5 flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-xs scroll-touch">
          {activeTab === 'home' && (
            <>
              <div className="flex flex-col justify-between pr-2.5 border-r border-[#E1DFDD]">
                <button type="button" onClick={handleFormatPainter} className={`px-2 py-1.5 rounded font-semibold flex items-center space-x-1 ${copiedFormat ? 'bg-[#E8EEF7] text-[#2B579A]' : 'hover:bg-[#EDEBE9]'}`} title="Sao chép định dạng (Format Painter)">
                  <Paintbrush className="w-3.5 h-3.5 text-[#2B579A]" /><span>Format Painter</span>
                </button>
                <div className="text-[10px] text-center text-[#605E5C]">Clipboard</div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
                <div className="flex items-center gap-1">
                  <select onChange={(e) => exec('fontName', e.target.value)} defaultValue="Calibri" className="text-xs bg-white border border-[#C8C6C4] rounded-sm px-1.5 py-0.5 w-28">
                    <option value="Calibri">Calibri</option>
                    <option value="Times New Roman">Times New Roman</option>
                    <option value="Arial">Arial</option>
                    <option value="Segoe UI">Segoe UI</option>
                    <option value="Georgia">Georgia</option>
                    <option value="Courier New">Courier New</option>
                  </select>
                  <select onChange={(e) => exec('fontSize', e.target.value)} defaultValue="3" className="text-xs bg-white border border-[#C8C6C4] rounded-sm px-1 py-0.5 w-12">
                    <option value="2">11</option><option value="3">12</option><option value="4">14</option><option value="5">18</option><option value="6">24</option><option value="7">32</option>
                  </select>
                  <button type="button" onClick={() => transformSelectionCase('upper')} className="px-1 py-0.5 rounded hover:bg-[#EDEBE9] font-bold" title="UPPERCASE">AA</button>
                  <button type="button" onClick={() => transformSelectionCase('lower')} className="px-1 py-0.5 rounded hover:bg-[#EDEBE9]" title="lowercase">aa</button>
                  <button type="button" onClick={() => transformSelectionCase('title')} className="px-1 py-0.5 rounded hover:bg-[#EDEBE9] font-semibold" title="Title Case">Aa</button>
                </div>
                <div className="flex items-center gap-0.5 mt-1">
                  <button type="button" onClick={() => exec('bold')} className="p-1 rounded hover:bg-[#EDEBE9]"><Bold className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('italic')} className="p-1 rounded hover:bg-[#EDEBE9]"><Italic className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('underline')} className="p-1 rounded hover:bg-[#EDEBE9]"><Underline className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('strikeThrough')} className="p-1 rounded hover:bg-[#EDEBE9]"><Strikethrough className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('subscript')} className="p-1 rounded hover:bg-[#EDEBE9]"><Subscript className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('superscript')} className="p-1 rounded hover:bg-[#EDEBE9]"><Superscript className="w-3.5 h-3.5" /></button>
                  <input type="color" defaultValue="#000000" onChange={(e) => exec('foreColor', e.target.value)} className="w-5 h-5 border border-[#C8C6C4] cursor-pointer ml-1" title="Màu chữ" />
                  <input type="color" defaultValue="#fff59d" onChange={(e) => exec('hiliteColor', e.target.value)} className="w-5 h-5 border border-[#C8C6C4] cursor-pointer" title="Highlight" />
                  <button type="button" onClick={() => exec('removeFormat')} className="p-1 rounded hover:bg-[#EDEBE9]" title="Xóa định dạng"><Eraser className="w-3.5 h-3.5" /></button>
                </div>
                <div className="text-[10px] text-center text-[#605E5C] mt-0.5">Font</div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => exec('insertUnorderedList')} className="p-1 rounded hover:bg-[#EDEBE9]"><List className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('insertOrderedList')} className="p-1 rounded hover:bg-[#EDEBE9]"><ListOrdered className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('outdent')} className="p-1 rounded hover:bg-[#EDEBE9]"><Outdent className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('indent')} className="p-1 rounded hover:bg-[#EDEBE9]"><Indent className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={handleSortParagraphs} className="px-1.5 py-0.5 rounded hover:bg-[#EDEBE9] font-bold text-[10px]" title="Sắp xếp A→Z">A↓Z</button>
                  <button type="button" onClick={() => setShowPilcrow((v) => !v)} className={`px-1.5 py-0.5 rounded font-bold text-xs ${showPilcrow ? 'bg-[#E8EEF7] text-[#2B579A]' : 'hover:bg-[#EDEBE9]'}`} title="Hiện ký tự định dạng ¶">¶</button>
                </div>
                <div className="flex items-center gap-0.5 mt-1">
                  <button type="button" onClick={() => exec('justifyLeft')} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignLeft className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('justifyCenter')} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignCenter className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('justifyRight')} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignRight className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exec('justifyFull')} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignJustify className="w-3.5 h-3.5" /></button>
                  <select value={lineSpacing} onChange={(e) => setLineSpacing(e.target.value as any)} className="text-[11px] bg-white border border-[#C8C6C4] rounded-sm px-1 py-0.5 ml-1" title="Giãn dòng">
                    <option value="1.0">1.0</option><option value="1.15">1.15</option><option value="1.5">1.5</option><option value="2.0">2.0</option>
                  </select>
                </div>
                <div className="text-[10px] text-center text-[#605E5C] mt-0.5">Paragraph</div>
              </div>

              <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => exec('formatBlock', 'p')} className="px-2 py-1 border border-[#C8C6C4] hover:border-[#2B579A] rounded-sm bg-white text-left"><div className="text-xs leading-none">AaBb</div><div className="text-[9px] text-[#605E5C]">Normal</div></button>
                  <button type="button" onClick={() => exec('formatBlock', 'h1')} className="px-2 py-1 border border-[#C8C6C4] hover:border-[#2B579A] rounded-sm bg-white text-left"><div className="text-xs font-bold text-[#2B579A] leading-none">AaBb</div><div className="text-[9px] text-[#605E5C]">Heading 1</div></button>
                  <button type="button" onClick={() => exec('formatBlock', 'h2')} className="px-2 py-1 border border-[#C8C6C4] hover:border-[#2B579A] rounded-sm bg-white text-left"><div className="text-xs font-semibold text-[#2F5496] leading-none">AaBb</div><div className="text-[9px] text-[#605E5C]">Heading 2</div></button>
                  <button type="button" onClick={() => exec('formatBlock', 'blockquote')} className="px-2 py-1 border border-[#C8C6C4] hover:border-[#2B579A] rounded-sm bg-white text-left"><div className="text-xs italic leading-none">“Quote”</div><div className="text-[9px] text-[#605E5C]">Quote</div></button>
                </div>
                <div className="text-[10px] text-center text-[#605E5C] mt-0.5">Styles</div>
              </div>

              <div className="flex flex-col justify-between">
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setShowFind((v) => !v)} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] font-semibold flex items-center space-x-1"><Search className="w-3.5 h-3.5 text-[#2B579A]" /><span>Find</span></button>
                  <button type="button" onClick={() => exportHtmlToPdfPrint(title, exportFullHtml, orientation === 'landscape')} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] font-semibold flex items-center space-x-1"><Printer className="w-3.5 h-3.5" /><span>Print</span></button>
                </div>
                <div className="text-[10px] text-center text-[#605E5C] mt-0.5">Editing</div>
              </div>
            </>
          )}

          {activeTab === 'insert' && (
            <div className="flex flex-wrap items-center gap-1.5 py-1 relative">
              <div className="relative">
                <button type="button" onClick={() => setShowTablePicker((v) => !v)} className="px-2.5 py-1.5 rounded hover:bg-[#EDEBE9] flex items-center space-x-1 font-bold text-[#2B579A]"><TableIcon className="w-3.5 h-3.5" /><span>Chọn lưới Bảng ▾</span></button>
                {showTablePicker && (
                  <div className="absolute left-0 top-9 bg-white border border-[#D2D0CE] shadow-2xl rounded-lg p-2.5 z-50 w-44">
                    <div className="text-[10px] font-bold text-center mb-1.5">Bảng {hoverGrid.r} × {hoverGrid.c}</div>
                    <div className="grid grid-cols-6 gap-1">
                      {Array.from({ length: 36 }).map((_, idx) => {
                        const r = Math.floor(idx / 6) + 1;
                        const c = (idx % 6) + 1;
                        const active = r <= hoverGrid.r && c <= hoverGrid.c;
                        return (
                          <div
                            key={idx}
                            onMouseEnter={() => setHoverGrid({ r, c })}
                            onClick={() => insertTable(r, c)}
                            className={`w-5 h-5 border cursor-pointer ${active ? 'bg-[#2B579A]/30 border-[#2B579A]' : 'border-slate-300'}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              {COVER_PAGES.map((cp) => (
                <button key={cp.id} type="button" onClick={() => { const next = cp.html + html; if (editorRef.current) editorRef.current.innerHTML = next; onChangeHtml(next); showToast(`Đã chèn ${cp.name}`); }} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] font-semibold">📕 {cp.id === 'exec_blue' ? 'Bìa DN' : 'Bìa Đồ Án'}</button>
              ))}
              <button type="button" onClick={() => imgInputRef.current?.click()} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] flex items-center space-x-1 font-semibold"><ImageIcon className="w-3.5 h-3.5 text-emerald-600" /><span>Ảnh</span></button>
              {SMARTART_BLOCKS.map((sa) => (
                <button key={sa.name} type="button" onClick={() => exec('insertHTML', sa.html)} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] font-semibold">🔷 {sa.name}</button>
              ))}
              <button type="button" onClick={insertHyperlink} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] flex items-center space-x-1 font-semibold"><Link2 className="w-3.5 h-3.5 text-sky-600" /><span>Link</span></button>
              <button type="button" onClick={() => setShowHeaderFooter((v) => !v)} className={`px-2 py-1.5 rounded font-semibold ${showHeaderFooter ? 'bg-[#E8EEF7] text-[#2B579A]' : 'hover:bg-[#EDEBE9]'}`}>Header/Footer</button>
              <button type="button" onClick={() => exec('insertHTML', `<div style="border:1.5px solid #2B579A;background:#f0f6ff;padding:10px 14px;border-radius:4px;margin:10px 0;">Khung ghi chú (Text Box)</div><p></p>`)} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] flex items-center space-x-1 font-semibold"><Square className="w-3.5 h-3.5" /><span>Text Box</span></button>
              <button type="button" onClick={() => exec('insertHTML', `<p style="text-align:right;margin-top:20px;"><em>Ngày ${new Date().toLocaleDateString('vi-VN')}</em><br/><strong>NGƯỜI LẬP BIỂU</strong><br/><em>(Ký và ghi rõ họ tên)</em></p><p></p>`)} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] font-semibold">✍️ Khung Ký Tên</button>
              <button type="button" onClick={() => exec('insertText', new Date().toLocaleDateString('vi-VN'))} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] flex items-center space-x-1 font-semibold"><Calendar className="w-3.5 h-3.5" /><span>Ngày</span></button>
              <button type="button" onClick={() => exec('insertHorizontalRule')} className="p-1.5 rounded hover:bg-[#EDEBE9]" title="Đường kẻ ngang"><Minus className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => exec('insertHTML', '<div style="page-break-after:always;border-top:2px dashed #cbd5e1;margin:20px 0;text-align:center;font-size:10px;color:#94a3b8;">--- Page Break ---</div><p></p>')} className="px-2 py-1.5 rounded hover:bg-[#EDEBE9] font-semibold">Ngắt trang</button>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              {EQUATION_TEMPLATES.map((eq) => (
                <button key={eq.label} type="button" onClick={() => exec('insertHTML', eq.html)} className="px-2 py-1 rounded bg-[#F3F2F1] hover:bg-[#E8EEF7] font-serif italic font-bold">{eq.label}</button>
              ))}
              <span className="w-px h-5 bg-[#E1DFDD]" />
              {SYMBOLS.slice(0, 10).map((sym) => (
                <button key={sym} type="button" onClick={() => exec('insertText', sym)} className="w-6 h-6 rounded hover:bg-[#EDEBE9] font-mono">{sym}</button>
              ))}
            </div>
          )}

          {activeTab === 'draw' && (
            <div className="flex items-center gap-2 py-1">
              <button type="button" onClick={() => setShowDrawModal(true)} className="px-3.5 py-1.5 rounded bg-[#2B579A] hover:bg-[#1E447C] text-white font-bold flex items-center space-x-1.5">
                <PenTool className="w-3.5 h-3.5" /><span>Mở Bảng Vẽ Tay &amp; Ký Tên Trực Tiếp</span>
              </button>
              <span className="text-[#605E5C]">Vẽ chữ ký tay bằng chuột/cảm ứng và chèn trực tiếp vào văn bản dưới dạng ảnh nền trong suốt.</span>
            </div>
          )}

          {activeTab === 'design' && (
            <div className="flex flex-wrap items-center gap-3 py-1">
              <div className="flex items-center space-x-1">
                <span className="font-bold text-[#605E5C]">Theme văn bản:</span>
                {WORD_DOC_THEMES.map((t) => (
                  <button key={t.id} type="button" onClick={() => setDocThemeId(t.id)} className={`px-2 py-1 rounded border ${docThemeId === t.id ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>{t.name}</button>
                ))}
              </div>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <div className="flex items-center space-x-1">
                <span className="font-bold text-[#605E5C]">Watermark:</span>
                {['', 'CONFIDENTIAL', 'BẢN NHÁP', 'NỘI BỘ'].map((wm) => (
                  <button key={wm || 'none'} type="button" onClick={() => setWatermark(wm)} className={`px-2 py-1 rounded border ${watermark === wm ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>{wm || 'Không'}</button>
                ))}
                <button type="button" onClick={() => { const w = window.prompt('Nhập chữ Watermark tùy chỉnh:', watermark); if (w !== null) setWatermark(w.toUpperCase()); }} className="px-2 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">Tùy chỉnh...</button>
              </div>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <div className="flex items-center space-x-1">
                {['#ffffff', '#fffbeb', '#f0f9ff', '#f0fdf4'].map((c) => (
                  <button key={c} type="button" onClick={() => setPageColor(c)} className={`w-5 h-5 rounded border-2 ${pageColor === c ? 'border-[#2B579A]' : 'border-[#C8C6C4]'}`} style={{ backgroundColor: c }} title="Màu nền trang" />
                ))}
              </div>
              <div className="flex items-center space-x-1">
                {(['none', 'box', 'double'] as const).map((b) => (
                  <button key={b} type="button" onClick={() => setPageBorder(b)} className={`px-2 py-1 rounded border ${pageBorder === b ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>{b === 'none' ? 'Không viền' : b === 'box' ? 'Viền đơn' : 'Viền đôi'}</button>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'layout' && (
            <div className="flex flex-wrap items-center gap-3 py-1">
              <div className="flex items-center space-x-1">
                <span className="font-bold text-[#605E5C]">Khổ giấy:</span>
                {(['A4', 'A5', 'Letter', 'A3'] as const).map((sz) => (
                  <button key={sz} type="button" onClick={() => setPaperSize(sz)} className={`px-2 py-1 rounded border ${paperSize === sz ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>{sz}</button>
                ))}
              </div>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <div className="flex items-center space-x-1">
                <button type="button" onClick={() => setOrientation('portrait')} className={`px-2 py-1 rounded border ${orientation === 'portrait' ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>Dọc</button>
                <button type="button" onClick={() => setOrientation('landscape')} className={`px-2 py-1 rounded border ${orientation === 'landscape' ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>Ngang</button>
              </div>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <div className="flex items-center space-x-1">
                {(['normal', 'narrow', 'wide'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMarginMode(m)} className={`px-2 py-1 rounded border ${marginMode === m ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>Lề {m === 'normal' ? 'Chuẩn' : m === 'narrow' ? 'Hẹp' : 'Rộng'}</button>
                ))}
              </div>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <div className="flex items-center space-x-1">
                {([1, 2, 3] as const).map((col) => (
                  <button key={col} type="button" onClick={() => setColumns(col)} className={`px-2 py-1 rounded border ${columns === col ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A] font-bold' : 'border-[#C8C6C4]'}`}>{col} cột</button>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'references' && (
            <div className="flex flex-wrap items-center gap-2 py-1">
              <button type="button" onClick={insertAutoToc} className="px-2.5 py-1.5 rounded bg-[#E8EEF7] hover:bg-[#D5E1F2] text-[#2B579A] font-bold flex items-center space-x-1"><BookOpen className="w-3.5 h-3.5" /><span>Mục lục tự động (TOC)</span></button>
              <button type="button" onClick={insertFootnote} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">[*] Footnote</button>
              <button type="button" onClick={() => setShowCitationModal(true)} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">📚 Trích dẫn APA / IEEE</button>
              <button type="button" onClick={() => insertCaption('fig')} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">🖼️ Chú thích Hình</button>
              <button type="button" onClick={() => insertCaption('tbl')} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">📊 Chú thích Bảng</button>
            </div>
          )}

          {activeTab === 'mailings' && (
            <div className="flex flex-wrap items-center gap-2 py-1">
              <button type="button" onClick={() => exec('insertText', '{{HoTen}}')} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-mono font-bold">{'{{HoTen}}'}</button>
              <button type="button" onClick={() => exec('insertText', '{{ChucVu}}')} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-mono font-bold">{'{{ChucVu}}'}</button>
              <button type="button" onClick={() => exec('insertText', '{{PhongBan}}')} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-mono font-bold">{'{{PhongBan}}'}</button>
              <button type="button" onClick={() => setShowMailMerge(true)} className="px-3 py-1.5 rounded bg-[#2B579A] text-white font-bold flex items-center space-x-1.5"><Mail className="w-3.5 h-3.5" /><span>Chạy Trộn Thư Hàng Loạt (Mail Merge)</span></button>
            </div>
          )}

          {activeTab === 'review' && (
            <div className="flex flex-wrap items-center gap-2 py-1">
              <button
                type="button"
                onClick={() => {
                  const next = !spellCheckEnabled;
                  setSpellCheckEnabled(next);
                  if (!next) handleClearSpellingMarks();
                  showToast(next ? '✅ Đã BẬT đánh dấu sai chính tả' : 'Đã tắt kiểm tra chính tả');
                }}
                className={`px-2.5 py-1.5 rounded font-bold flex items-center space-x-1 border ${
                  spellCheckEnabled
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'border-[#C8C6C4] text-[#605E5C]'
                }`}
              >
                <span>{spellCheckEnabled ? '✓ Chính tả: BẬT' : 'Chính tả: TẮT'}</span>
              </button>
              <button
                type="button"
                onClick={handleMarkSpellingErrors}
                className="px-2.5 py-1.5 rounded bg-rose-50 hover:bg-rose-100 border border-rose-400 text-rose-700 font-bold"
                title="Quét & gạch chân sóng đỏ các từ sai chính tả tiếng Việt"
              >
                🔴 Đánh dấu sai chính tả {spellIssues.length > 0 ? `(${spellIssues.length})` : ''}
              </button>
              {spellIssues.length > 0 && (
                <button
                  type="button"
                  onClick={handleAutoFixSpelling}
                  className="px-2.5 py-1.5 rounded bg-[#2B579A] hover:bg-[#1E447C] text-white font-bold"
                >
                  ✨ Sửa tất cả ({spellIssues.length})
                </button>
              )}
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <button type="button" onClick={toggleReadAloud} className={`px-2.5 py-1.5 rounded font-bold flex items-center space-x-1 border ${isReadingAloud ? 'bg-rose-50 border-rose-400 text-rose-700' : 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A]'}`}>
                {isReadingAloud ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}<span>{isReadingAloud ? 'Dừng đọc' : 'Read Aloud'}</span>
              </button>
              <button type="button" onClick={() => setShowCommentsPane((v) => !v)} className={`px-2.5 py-1.5 rounded font-semibold flex items-center space-x-1 border ${showCommentsPane ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A]' : 'border-[#C8C6C4]'}`}>
                <MessageSquarePlus className="w-3.5 h-3.5" /><span>Comments ({comments.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !trackChanges;
                  setTrackChanges(next);
                  exec('foreColor', next ? '#dc2626' : '#111827');
                  showToast(next ? '🔴 Track Changes BẬT — chữ mới gõ sẽ tô đỏ để theo dõi' : 'Track Changes đã tắt');
                }}
                className={`px-2.5 py-1.5 rounded font-semibold border ${trackChanges ? 'bg-rose-100 border-rose-500 text-rose-800' : 'border-[#C8C6C4]'}`}
              >
                Track Changes
              </button>
              {trackChanges && (
                <button type="button" onClick={handleAcceptTrackChanges} className="px-2.5 py-1.5 rounded bg-emerald-600 text-white font-bold flex items-center space-x-1"><CheckCheck className="w-3.5 h-3.5" /><span>Accept All</span></button>
              )}
              <button type="button" onClick={() => setIsReadOnly((v) => !v)} className={`px-2.5 py-1.5 rounded font-semibold flex items-center space-x-1 border ${isReadOnly ? 'bg-amber-100 border-amber-500 text-amber-900' : 'border-[#C8C6C4]'}`}>
                {isReadOnly ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}<span>{isReadOnly ? 'Mở khóa' : 'Khóa chỉ đọc'}</span>
              </button>
              <span className="px-2 py-1 rounded bg-[#F3F2F1] text-[#605E5C] font-semibold">{wordCount} từ • ~{Math.max(1, Math.ceil(wordCount / 180))} phút đọc</span>
            </div>
          )}

          {activeTab === 'view' && (
            <div className="flex flex-wrap items-center gap-2 py-1">
              {(['print', 'web', 'read'] as const).map((vm) => (
                <button key={vm} type="button" onClick={() => setViewMode(vm)} className={`px-2.5 py-1 rounded border font-semibold ${viewMode === vm ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A]' : 'border-[#C8C6C4]'}`}>
                  {vm === 'print' ? 'Print Layout' : vm === 'web' ? 'Web Layout' : 'Read Mode'}
                </button>
              ))}
              <button type="button" onClick={() => setFocusMode(true)} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">Focus Mode</button>
              <span className="w-px h-5 bg-[#E1DFDD]" />
              <label className="flex items-center space-x-1 cursor-pointer font-semibold"><input type="checkbox" checked={showRuler} onChange={(e) => setShowRuler(e.target.checked)} /><span>Ruler</span></label>
              <label className="flex items-center space-x-1 cursor-pointer font-semibold"><input type="checkbox" checked={showGridlines} onChange={(e) => setShowGridlines(e.target.checked)} /><span>Gridlines</span></label>
              <label className="flex items-center space-x-1 cursor-pointer font-semibold"><input type="checkbox" checked={showNavPane} onChange={(e) => setShowNavPane(e.target.checked)} /><span>Navigation Pane</span></label>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="flex-1 flex flex-wrap items-center gap-1.5 py-1">
              <input type="text" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Nhập chủ đề để ✨ soạn thảo tự động..." className="flex-1 min-w-[180px] px-2.5 py-1 rounded border border-[#2B579A]/40 focus:outline-none focus:border-[#2B579A]" />
              <button type="button" disabled={aiLoading} onClick={() => runWordAi('generate')} className="px-2.5 py-1 rounded bg-[#2B579A] hover:bg-[#1E447C] text-white font-bold flex items-center space-x-1 disabled:opacity-50"><Wand2 className="w-3.5 h-3.5" /><span>{aiLoading ? 'Đang soạn...' : 'Soạn AI'}</span></button>
              <button type="button" disabled={aiLoading} onClick={() => runWordAi('polish')} className="px-2 py-1 rounded border border-[#2B579A]/40 text-[#2B579A] font-bold">Chuốt câu</button>
              <button type="button" disabled={aiLoading} onClick={() => runWordAi('summarize')} className="px-2 py-1 rounded border border-[#2B579A]/40 text-[#2B579A] font-bold">Tóm tắt</button>
              <button type="button" disabled={aiLoading} onClick={() => runWordAi('translate')} className="px-2 py-1 rounded border border-[#2B579A]/40 text-[#2B579A] font-bold">Dịch EN/VI</button>
              <button type="button" onClick={handleConvertSelectionToTable} className="px-2 py-1 rounded border border-[#C8C6C4] font-semibold">Chữ → Bảng</button>
              <button type="button" onClick={handleToggleDictation} className={`px-2.5 py-1 rounded font-bold flex items-center space-x-1 ${isDictating ? 'bg-rose-600 text-white animate-pulse' : 'bg-pink-600 text-white'}`}>
                {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}<span>{isDictating ? 'Dừng đọc' : 'Nói thành chữ'}</span>
              </button>
              {onConvertToPpt && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleConvertWordToPpt}
                  className="px-2.5 py-1 rounded bg-[#B7472A] hover:bg-[#93371F] text-white font-black flex items-center space-x-1 disabled:opacity-50"
                  title="Quét nội dung chính trong Word & tự tạo bộ Slide PowerPoint nổi bật"
                >
                  <span>📙 Quét → PowerPoint</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Find & Replace Bar */}
      {showFind && !focusMode && (
        <div className="bg-[#FFF4CE] border-b border-[#E1DFDD] px-3 py-1.5 flex flex-wrap items-center gap-2 text-xs shrink-0">
          <input type="text" value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Tìm kiếm..." className="px-2 py-1 rounded-sm border border-[#C8C6C4] bg-white" />
          <input type="text" value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Thay thế bằng..." className="px-2 py-1 rounded-sm border border-[#C8C6C4] bg-white" />
          <button type="button" onClick={handleReplaceAll} className="px-2.5 py-1 rounded-sm bg-[#2B579A] text-white font-bold">Thay tất cả</button>
        </div>
      )}

      {/* 4. Centimeter Ruler (Desktop only) */}
      {showRuler && !focusMode && viewMode === 'print' && !isMobile && (
        <div className="bg-[#FAF9F8] border-b border-[#D2D0CE] py-1 flex justify-center shrink-0 overflow-hidden">
          <div className="h-4 bg-white border-x border-[#C8C6C4] flex items-end justify-between px-4 text-[9px] text-[#605E5C] font-mono" style={{ width: `${basePageW}px` }}>
            {Array.from({ length: 17 }).map((_, cm) => (
              <span key={cm} className="flex flex-col items-center"><span>{cm}</span><span className="w-px h-1.5 bg-[#8A8886]" /></span>
            ))}
          </div>
        </div>
      )}

      {/* 5. Main Stage: Navigation Outline + Paper Canvas + Review Comments */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showNavPane && !focusMode && !isMobile && (
          <aside className="w-56 bg-white border-r border-[#D2D0CE] p-3 overflow-y-auto shrink-0 text-xs">
            <div className="font-black text-[#2B579A] mb-2">📑 Navigation (Click để nhảy tới)</div>
            {outlineHeadings.length === 0 ? (
              <div className="text-[#605E5C]">Chưa có Heading 1/2/3.</div>
            ) : (
              <div className="space-y-1">
                {outlineHeadings.map((h) => (
                  <button key={h.id} type="button" onClick={() => scrollToHeading(h.id)} style={{ paddingLeft: h.level === 'h1' ? 6 : h.level === 'h2' ? 16 : 26 }} className="w-full text-left py-1 pr-2 rounded hover:bg-[#F3F2F1] truncate font-medium">
                    {h.text}
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}

        <div className={`flex-1 overflow-auto flex justify-center select-text scroll-touch ${isMobile ? 'p-2.5' : 'p-6'}`}>
          <div
            className={isMobile ? 'w-full max-w-full' : ''}
            style={
              isMobile
                ? undefined
                : {
                    width: viewMode === 'web' ? '100%' : `${basePageW}px`,
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: 'top center',
                  }
            }
          >
            <div
              className={`office-paper-sheet relative flex flex-col justify-between ${pagePaddingClass} ${
                isMobile
                  ? 'min-h-[65vh] rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.08)]'
                  : 'min-h-[1040px] rounded-xs shadow-[0_4px_20px_rgba(0,0,0,0.12)]'
              } ${
                pageBorder === 'box' ? 'border-2 border-[#2B579A]' : pageBorder === 'double' ? 'border-4 border-double border-[#2B579A]' : 'border border-[#D2D0CE]'
              }`}
              style={{
                backgroundColor: pageColor,
                backgroundImage: showGridlines ? 'linear-gradient(to right, rgba(43,87,154,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(43,87,154,0.08) 1px, transparent 1px)' : undefined,
                backgroundSize: showGridlines ? '24px 24px' : undefined,
              }}
            >
              {watermark && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                  <span className="text-6xl sm:text-7xl font-black text-slate-400/20 -rotate-45 tracking-widest select-none">{watermark}</span>
                </div>
              )}

              {showHeaderFooter && (
                <input type="text" value={docHeader} onChange={(e) => setDocHeader(e.target.value)} readOnly={isReadOnly} className="w-full text-[11px] text-slate-500 border-b border-slate-200 pb-1.5 mb-5 bg-transparent focus:outline-none" />
              )}

              <div
                ref={editorRef}
                contentEditable={!isReadOnly && viewMode !== 'read'}
                suppressContentEditableWarning
                spellCheck={spellCheckEnabled}
                lang="vi"
                onClick={handleEditorClick}
                onInput={(e) => onChangeHtml((e.target as HTMLDivElement).innerHTML)}
                className={`flex-1 focus:outline-none prose prose-slate max-w-none text-[15px] relative z-10 ${showPilcrow ? '[&_p]:after:content-["¶"] [&_p]:after:text-sky-400/70 [&_p]:after:ml-1' : ''}`}
                style={{ fontFamily: currentDocTheme.font, lineHeight: lineSpacing, columnCount: columns, columnGap: '28px' }}
              />

              {showHeaderFooter && (
                <input type="text" value={docFooter} onChange={(e) => setDocFooter(e.target.value)} readOnly={isReadOnly} className="w-full text-[11px] text-slate-500 text-right border-t border-slate-200 pt-1.5 mt-6 bg-transparent focus:outline-none" />
              )}
            </div>
          </div>
        </div>

        {showCommentsPane && !focusMode && (
          <aside className="w-64 bg-white border-l border-[#D2D0CE] p-3 flex flex-col shrink-0 text-xs">
            <div className="font-black text-[#2B579A] mb-2">💬 Bình luận rà soát ({comments.length})</div>
            <div className="flex-1 overflow-y-auto space-y-2 mb-2">
              {comments.map((c) => (
                <div key={c.id} className="p-2 rounded bg-[#FAF9F8] border border-[#E1DFDD] space-y-1">
                  <div className="flex justify-between items-center text-[10px] text-[#605E5C]">
                    <span>{c.at}</span>
                    <button type="button" onClick={() => setComments((prev) => prev.filter((x) => x.id !== c.id))} className="hover:text-rose-600"><Trash2 className="w-3 h-3" /></button>
                  </div>
                  <div className="text-xs">{c.text}</div>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newComment.trim()) return;
                setComments((prev) => [{ id: `cm_${Date.now()}`, text: newComment.trim(), at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) }, ...prev]);
                setNewComment('');
              }}
              className="flex gap-1"
            >
              <input type="text" value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Thêm nhận xét..." className="flex-1 px-2 py-1 rounded border border-[#C8C6C4]" />
              <button type="submit" className="px-2.5 py-1 rounded bg-[#2B579A] text-white font-bold">Gửi</button>
            </form>
          </aside>
        )}
      </div>

      {/* 6. Status Bar */}
      <div className="h-6 bg-[#F3F2F1] border-t border-[#D2D0CE] px-3 flex items-center justify-between text-[11px] text-[#605E5C] shrink-0">
        <div className="flex items-center space-x-3">
          <span>Page 1 • {paperSize}</span>
          <span>{wordCount} words</span>
          <button
            type="button"
            onClick={handleMarkSpellingErrors}
            className={`font-semibold flex items-center space-x-1 hover:underline ${
              !spellCheckEnabled
                ? 'text-slate-400'
                : spellIssues.length > 0
                ? 'text-rose-600 font-bold'
                : 'text-emerald-700'
            }`}
            title="Nhấn để đánh dấu gạch đỏ các từ sai chính tả"
          >
            <span>
              {!spellCheckEnabled
                ? 'Chính tả: Tắt'
                : spellIssues.length > 0
                ? `🔴 ${spellIssues.length} lỗi chính tả`
                : '✓ Chính tả'}
            </span>
          </button>
          <span className="hidden sm:inline">Vietnamese</span>
        </div>
        <div className="flex items-center space-x-2">
          <button type="button" onClick={() => setZoom((z) => Math.max(60, z - 10))} className="hover:text-[#2B579A]"><ZoomOut className="w-3.5 h-3.5" /></button>
          <input type="range" min={60} max={160} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="hidden sm:block w-20 accent-[#2B579A]" />
          <button type="button" onClick={() => setZoom((z) => Math.min(160, z + 10))} className="hover:text-[#2B579A]"><ZoomIn className="w-3.5 h-3.5" /></button>
          <span className="w-9 text-right font-mono">{zoom}%</span>
        </div>
      </div>

      {/* Pro Modals */}
      {showDrawModal && (
        <SignatureDrawModal
          onClose={() => setShowDrawModal(false)}
          onInsert={(url) => exec('insertHTML', `<p style="text-align:right;"><img src="${url}" style="max-height:90px;display:inline-block;" /></p><p></p>`)}
        />
      )}
      {showMailMerge && (
        <MailMergeModal
          onClose={() => setShowMailMerge(false)}
          onRunMerge={(rows) => {
            const template = editorRef.current?.innerHTML || html;
            const merged = rows
              .map((r) =>
                template
                  .replace(/\{\{HoTen\}\}/g, r.HoTen)
                  .replace(/\{\{ChucVu\}\}/g, r.ChucVu)
                  .replace(/\{\{PhongBan\}\}/g, r.PhongBan)
              )
              .join('<div style="page-break-after:always;border-top:2px dashed #cbd5e1;margin:24px 0;"></div>');
            if (editorRef.current) editorRef.current.innerHTML = merged;
            onChangeHtml(merged);
            showToast(`✉️ Đã trộn xong ${rows.length} bản thư cá nhân hóa!`);
          }}
        />
      )}
      {showCitationModal && (
        <CitationModal
          onClose={() => setShowCitationModal(false)}
          onInsert={(inlineRef, bibEntry) => {
            exec('insertHTML', ` <span style="color:#2B579A;font-weight:600;">${inlineRef}</span> `);
            const next = `${editorRef.current?.innerHTML || html}<p style="font-size:12px;border-top:1px solid #e2e8f0;padding-top:6px;margin-top:14px;"><strong>Tài liệu tham khảo:</strong> ${bibEntry}</p>`;
            if (editorRef.current) editorRef.current.innerHTML = next;
            onChangeHtml(next);
            showToast('📚 Đã chèn trích dẫn & mục tài liệu tham khảo!');
          }}
        />
      )}
      {showVersionsModal && (
        <VersionHistoryModal
          versions={versions}
          onClose={() => setShowVersionsModal(false)}
          onSaveSnapshot={() => {
            setVersions((prev) => [
              { id: `v_${Date.now()}`, label: `Phiên bản #${prev.length + 1} (${wordCount} từ)`, at: new Date().toLocaleString('vi-VN'), html: editorRef.current?.innerHTML || html },
              ...prev,
            ]);
            showToast('💾 Đã lưu mốc phiên bản mới!');
          }}
          onRestore={(oldHtml) => {
            if (editorRef.current) editorRef.current.innerHTML = oldHtml;
            onChangeHtml(oldHtml);
            showToast('♻️ Đã khôi phục phiên bản cũ!');
          }}
        />
      )}
    </div>
  );
};
