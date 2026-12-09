import React, { useEffect, useRef, useState } from 'react';
import { useIsMobileLayout } from '../../utils/platform';
import {
  Plus,
  Copy,
  Trash2,
  Play,
  Download,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  X,
  Wand2,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  Square,
  Circle,
  MessageSquare,
  Table as TableIcon,
  Timer,
} from 'lucide-react';
import {
  exportPptToHtmlDeck,
  exportPptToPdf,
  exportPptToPptx,
  OfficeSlide,
  PPT_THEMES,
  SlideShape,
} from '../../utils/officeExporters';

interface PowerPointEditorProps {
  title: string;
  slides: OfficeSlide[];
  themeId: string;
  onChangeTitle: (t: string) => void;
  onChangeSlides: (s: OfficeSlide[]) => void;
  onChangeThemeId: (id: string) => void;
  availableSourceDocs?: { id: string; type: 'word' | 'excel'; title: string }[];
  onScanSourceDocToPpt?: (docId: string) => Promise<{ slides: OfficeSlide[]; title: string } | null>;
  serverUrl: string;
  token: string | null;
}

type PptRibbonTab = 'home' | 'insert' | 'design' | 'transitions' | 'animations' | 'slideshow' | 'ai';

export const PowerPointEditor: React.FC<PowerPointEditorProps> = ({
  title,
  slides,
  themeId,
  onChangeTitle,
  onChangeSlides,
  onChangeThemeId,
  availableSourceDocs = [],
  onScanSourceDocToPpt,
  serverUrl,
  token,
}) => {
  const [selectedSourceId, setSelectedSourceId] = useState<string>(availableSourceDocs[0]?.id || '');
  const isMobile = useIsMobileLayout();
  const [mobileRibbonOpen, setMobileRibbonOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PptRibbonTab>('home');
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPresenting, setIsPresenting] = useState(false);
  const [transition, setTransition] = useState<'none' | 'fade' | 'zoom'>('fade');
  const [textAnim, setTextAnim] = useState<'none' | 'fade' | 'pulse'>('fade');
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [showPresenterNotes, setShowPresenterNotes] = useState(false);
  const [presentSeconds, setPresentSeconds] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [aiTopic, setAiTopic] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const theme = PPT_THEMES.find((t) => t.id === themeId) || PPT_THEMES[0];
  const activeSlide = slides[activeIdx] || slides[0];

  useEffect(() => {
    if (!isPresenting) {
      setPresentSeconds(0);
      return;
    }
    const timer = setInterval(() => setPresentSeconds((s) => s + 1), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPresenting(false);
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [isPresenting, slides.length]);

  useEffect(() => {
    if (!isPresenting || !autoAdvance) return;
    const id = setInterval(() => {
      setActiveIdx((i) => (i + 1) % slides.length);
    }, 5000);
    return () => clearInterval(id);
  }, [isPresenting, autoAdvance, slides.length]);

  const updateSlide = (patch: Partial<OfficeSlide>) => {
    onChangeSlides(slides.map((s, i) => (i === activeIdx ? { ...s, ...patch } : s)));
  };

  const addSlide = () => {
    const newSlide: OfficeSlide = {
      id: `sl_${Date.now()}`,
      layout: 'content',
      title: `Slide ${slides.length + 1}`,
      subtitle: 'Mô tả ngắn gọn trọng tâm của trang trình chiếu',
      bullets: ['Ý chính thứ nhất', 'Ý chính thứ hai', 'Ý chính thứ ba'],
      notes: '',
    };
    const next = [...slides, newSlide];
    onChangeSlides(next);
    setActiveIdx(next.length - 1);
  };

  const duplicateSlide = () => {
    if (!activeSlide) return;
    const copy: OfficeSlide = {
      ...activeSlide,
      id: `sl_${Date.now()}`,
      bullets: [...activeSlide.bullets],
      shapes: activeSlide.shapes ? activeSlide.shapes.map((sh) => ({ ...sh, id: `sh_${Date.now()}_${Math.random()}` })) : undefined,
    };
    const next = [...slides.slice(0, activeIdx + 1), copy, ...slides.slice(activeIdx + 1)];
    onChangeSlides(next);
    setActiveIdx(activeIdx + 1);
  };

  const moveSlide = (dir: -1 | 1) => {
    const target = activeIdx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(activeIdx, 1);
    next.splice(target, 0, moved);
    onChangeSlides(next);
    setActiveIdx(target);
  };

  const deleteSlide = () => {
    if (slides.length <= 1) return;
    const next = slides.filter((_, i) => i !== activeIdx);
    onChangeSlides(next);
    setActiveIdx(Math.max(0, activeIdx - 1));
  };

  const addShape = (kind: SlideShape['kind']) => {
    if (!activeSlide) return;
    const nextShapes: SlideShape[] = [
      ...(activeSlide.shapes || []),
      {
        id: `sh_${Date.now()}`,
        kind,
        text: kind === 'callout' ? 'Điểm nhấn nổi bật' : 'Nhãn mới',
        color: `#${theme.accentHex}`,
      },
    ];
    updateSlide({ shapes: nextShapes });
  };

  const addSlideTable = () => {
    updateSlide({
      tableRows: [
        ['Tiêu chí', 'Kế hoạch', 'Thực tế'],
        ['Tiến độ', '100%', '95%'],
        ['Ngân sách', '50M', '46M'],
      ],
    });
  };

  const handleInsertSlideImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') updateSlide({ imageUrl: reader.result });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const runPptAi = async () => {
    setAiLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/ai/office-assist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'ppt', action: 'slides', prompt: aiTopic || title }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.slides) && data.slides.length > 0) {
        onChangeSlides(data.slides);
        if (aiTopic.trim()) onChangeTitle(aiTopic.trim());
        setActiveIdx(0);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const slideBgStyle = activeSlide?.customBg || theme.cssBg;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#E6E6E6] text-[#252423] select-none relative">
      <input ref={imgInputRef} type="file" accept="image/*" onChange={handleInsertSlideImage} className="hidden" />

      {/* 1. Authentic Microsoft PowerPoint Title Bar (#B7472A) */}
      <div className="h-9 bg-[#B7472A] text-white px-3 flex items-center justify-between gap-2 shrink-0 text-xs">
        <div className="flex items-center space-x-2">
          <span className="font-black text-sm flex items-center space-x-1.5">
            <span className="w-5 h-5 rounded bg-white text-[#B7472A] flex items-center justify-center font-black text-xs">P</span>
            <span className="hidden sm:inline">PowerPoint</span>
          </span>
          <span className="text-white/30">|</span>
          <button type="button" onClick={() => { setActiveIdx(0); setIsPresenting(true); }} className="px-2 py-0.5 rounded hover:bg-white/15 flex items-center space-x-1 font-semibold"><Play className="w-3.5 h-3.5 fill-current" /><span className="hidden md:inline">Trình chiếu</span></button>
          <button type="button" onClick={() => exportPptToPptx(title, slides, theme)} className="px-2 py-0.5 rounded hover:bg-white/15 flex items-center space-x-1 font-semibold"><Download className="w-3.5 h-3.5" /><span className="hidden md:inline">Lưu .PPTX</span></button>
        </div>

        <div className="flex items-center space-x-1.5 min-w-0">
          <input type="text" value={title} onChange={(e) => onChangeTitle(e.target.value)} className="bg-white/15 hover:bg-white/25 focus:bg-white focus:text-[#252423] rounded px-2 py-0.5 text-xs font-semibold text-center focus:outline-none w-full max-w-[150px] sm:max-w-[260px] truncate transition" />
          <span className="hidden lg:inline text-[11px] text-white/75">— Đã lưu</span>
        </div>

        <button type="button" onClick={() => setActiveTab('ai')} className="p-1.5 rounded bg-white/15 hover:bg-white/25 text-white flex items-center justify-center" title="Trợ lý AI">
          <Sparkles className="w-4 h-4 text-amber-300" />
        </button>
      </div>

      {/* 2. Authentic Full PowerPoint Ribbon Tab Strip (Tap tab on Mobile to expand/collapse tools!) */}
      <div className="bg-white border-b border-[#E1DFDD] px-1.5 sm:px-2 flex items-center space-x-0.5 shrink-0 text-[11px] sm:text-xs overflow-x-auto scroll-touch">
        <button type="button" onClick={() => setShowFileMenu((v) => !v)} className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 bg-[#B7472A] hover:bg-[#93371F] text-white font-semibold rounded-t-sm mr-0.5 shrink-0">File</button>
        {(
          [
            { id: 'home', label: 'Home' },
            { id: 'insert', label: 'Insert' },
            { id: 'design', label: 'Design' },
            { id: 'transitions', label: 'Transitions' },
            { id: 'animations', label: 'Animations' },
            { id: 'slideshow', label: 'Slide Show' },
            { id: 'ai', label: '✨' },
          ] as { id: PptRibbonTab; label: string }[]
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
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 font-semibold border-b-2 transition whitespace-nowrap ${
              activeTab === tab.id && (!isMobile || mobileRibbonOpen)
                ? 'border-[#B7472A] text-[#B7472A]'
                : 'border-transparent text-[#323130] hover:bg-[#F3F2F1]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* File Backstage Dropdown */}
      {showFileMenu && (
        <div className="absolute left-2 top-[70px] w-64 bg-white shadow-2xl border border-[#D2D0CE] rounded-md py-1.5 z-50 text-xs">
          <div className="px-4 py-1 text-[10px] font-bold uppercase text-slate-400">Xuất / Lưu dưới dạng (Save As)</div>
          <button type="button" onClick={() => { exportPptToPptx(title, slides, theme); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-orange-50 flex justify-between font-semibold"><span>📙 Microsoft PowerPoint</span><span className="font-mono text-[#B7472A]">.PPTX</span></button>
          <button type="button" onClick={() => { exportPptToPdf(title, slides, theme); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-rose-50 flex justify-between font-semibold"><span>📕 Slide PDF Handout</span><span className="font-mono text-rose-600">.PDF</span></button>
          <button type="button" onClick={() => { exportPptToHtmlDeck(title, slides, theme); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-indigo-50 flex justify-between font-semibold"><span>🌐 Web Slide Trình Chiếu</span><span className="font-mono text-indigo-600">.HTML</span></button>
        </div>
      )}

      {/* 3. Authentic PowerPoint Ribbon Commands (Collapsible on Mobile) */}
      {(!isMobile || mobileRibbonOpen) && (
      <div className="bg-white border-b border-[#D2D0CE] px-2 sm:px-3 py-1 sm:py-1.5 flex items-center gap-2 overflow-x-auto shrink-0 text-xs scroll-touch">
        {activeTab === 'home' && (
          <>
            <button type="button" onClick={addSlide} className="px-2.5 py-1.5 rounded bg-[#FCECE8] hover:bg-[#F9DCD4] text-[#B7472A] font-bold flex items-center space-x-1"><Plus className="w-3.5 h-3.5" /><span>New Slide</span></button>
            <button type="button" onClick={duplicateSlide} className="px-2 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><Copy className="w-3.5 h-3.5" /><span>Duplicate</span></button>
            <button type="button" onClick={() => moveSlide(-1)} disabled={activeIdx === 0} className="p-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] disabled:opacity-40" title="Đưa Slide lên"><ChevronUp className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => moveSlide(1)} disabled={activeIdx >= slides.length - 1} className="p-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] disabled:opacity-40" title="Đưa Slide xuống"><ChevronDown className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={deleteSlide} disabled={slides.length <= 1} className="p-1.5 rounded border border-[#C8C6C4] hover:bg-rose-50 text-rose-600 disabled:opacity-40"><Trash2 className="w-3.5 h-3.5" /></button>
            <span className="w-px h-5 bg-[#E1DFDD]" />
            <select value={activeSlide?.layout || 'content'} onChange={(e) => updateSlide({ layout: e.target.value as OfficeSlide['layout'] })} className="bg-white border border-[#C8C6C4] rounded px-2 py-1 font-semibold">
              <option value="title">Layout: Title Slide</option>
              <option value="content">Layout: Title &amp; Content</option>
              <option value="two_column">Layout: Two Content</option>
              <option value="quote">Layout: Quote / Closing</option>
            </select>
          </>
        )}

        {activeTab === 'insert' && (
          <div className="flex flex-wrap items-center gap-1.5 py-1">
            <button type="button" onClick={() => imgInputRef.current?.click()} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><ImageIcon className="w-3.5 h-3.5 text-[#B7472A]" /><span>Ảnh</span></button>
            <button type="button" onClick={() => addShape('rect')} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><Square className="w-3.5 h-3.5 text-sky-600" /><span>Hình chữ nhật</span></button>
            <button type="button" onClick={() => addShape('circle')} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><Circle className="w-3.5 h-3.5 text-emerald-600" /><span>Hình tròn</span></button>
            <button type="button" onClick={() => addShape('callout')} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><MessageSquare className="w-3.5 h-3.5 text-amber-600" /><span>Callout</span></button>
            <button type="button" onClick={addSlideTable} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><TableIcon className="w-3.5 h-3.5 text-purple-600" /><span>Chèn Bảng</span></button>
            {activeSlide?.tableRows && (
              <button type="button" onClick={() => updateSlide({ tableRows: undefined })} className="px-2 py-1 rounded bg-rose-50 text-rose-600 font-semibold">Xóa bảng</button>
            )}
          </div>
        )}

        {activeTab === 'design' && (
          <div className="flex flex-wrap items-center gap-2 py-0.5">
            {PPT_THEMES.map((t) => (
              <button key={t.id} type="button" onClick={() => { onChangeThemeId(t.id); updateSlide({ customBg: undefined }); }} className={`px-2.5 py-1 rounded border-2 text-[11px] font-bold transition ${theme.id === t.id && !activeSlide?.customBg ? 'border-[#B7472A]' : 'border-[#D2D0CE]'}`} style={{ background: t.cssBg, color: `#${t.textHex}` }}>
                {t.name}
              </button>
            ))}
            <span className="w-px h-5 bg-[#E1DFDD]" />
            <label className="flex items-center space-x-1 font-semibold">
              <span>Nền riêng:</span>
              <input type="color" defaultValue="#0f172a" onChange={(e) => updateSlide({ customBg: e.target.value })} className="w-6 h-6 border border-[#C8C6C4] cursor-pointer" />
            </label>
          </div>
        )}

        {activeTab === 'transitions' && (
          <div className="flex items-center gap-2 py-1">
            {(['none', 'fade', 'zoom'] as const).map((tr) => (
              <button key={tr} type="button" onClick={() => setTransition(tr)} className={`px-3 py-1 rounded border font-semibold ${transition === tr ? 'bg-[#FCECE8] border-[#B7472A] text-[#B7472A]' : 'border-[#C8C6C4]'}`}>
                {tr === 'none' ? 'None' : tr === 'fade' ? '✨ Fade' : '🔍 Zoom'}
              </button>
            ))}
            <label className="flex items-center space-x-1.5 ml-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} />
              <span>Tự chuyển Slide (5 giây)</span>
            </label>
          </div>
        )}

        {activeTab === 'animations' && (
          <div className="flex items-center gap-2 py-1">
            <span className="font-bold text-[#605E5C]">Hiệu ứng nội dung:</span>
            {(['none', 'fade', 'pulse'] as const).map((a) => (
              <button key={a} type="button" onClick={() => setTextAnim(a)} className={`px-3 py-1 rounded border font-semibold ${textAnim === a ? 'bg-[#FCECE8] border-[#B7472A] text-[#B7472A]' : 'border-[#C8C6C4]'}`}>
                {a === 'none' ? 'None' : a === 'fade' ? 'Appear / Fade In' : 'Highlight Pulse'}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'slideshow' && (
          <div className="flex items-center gap-2 py-1">
            <button type="button" onClick={() => { setActiveIdx(0); setIsPresenting(true); }} className="px-3 py-1.5 rounded bg-[#B7472A] text-white font-bold flex items-center space-x-1"><Play className="w-3.5 h-3.5 fill-current" /><span>From Beginning</span></button>
            <button type="button" onClick={() => setIsPresenting(true)} className="px-3 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#F3F2F1] font-semibold flex items-center space-x-1"><Play className="w-3.5 h-3.5" /><span>From Current Slide</span></button>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="flex-1 flex flex-wrap items-center gap-2 py-1">
            <input type="text" value={aiTopic} onChange={(e) => setAiTopic(e.target.value)} placeholder="Nhập chủ đề thuyết trình để ✨ tự tạo trọn bộ Slide..." className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-[#B7472A]/40 focus:outline-none focus:border-[#B7472A]" />
            <button type="button" disabled={aiLoading} onClick={runPptAi} className="px-3 py-1 rounded bg-[#B7472A] hover:bg-[#93371F] text-white font-bold flex items-center space-x-1 disabled:opacity-50"><Wand2 className="w-3.5 h-3.5" /><span>{aiLoading ? 'Đang tạo...' : 'Tạo từ chủ đề'}</span></button>
            {availableSourceDocs.length > 0 && onScanSourceDocToPpt && (
              <>
                <span className="w-px h-5 bg-[#E1DFDD]" />
                <select
                  value={selectedSourceId || availableSourceDocs[0]?.id}
                  onChange={(e) => setSelectedSourceId(e.target.value)}
                  className="px-2 py-1 rounded border border-[#C8C6C4] bg-white text-xs font-semibold max-w-[200px]"
                >
                  {availableSourceDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.type === 'word' ? '📘 Word: ' : '📗 Excel: '}{d.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={async () => {
                    const targetId = selectedSourceId || availableSourceDocs[0]?.id;
                    if (!targetId) return;
                    setAiLoading(true);
                    try {
                      const result = await onScanSourceDocToPpt(targetId);
                      if (result) {
                        onChangeTitle(result.title);
                        onChangeSlides(result.slides);
                        setActiveIdx(0);
                      }
                    } finally {
                      setAiLoading(false);
                    }
                  }}
                  className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-black flex items-center space-x-1 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Quét Word/Excel → Slide</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
      )}

      {/* 4. Main PowerPoint Stage (Mobile: Full-width 16:9 Canvas + Bottom Horizontal Filmstrip | Desktop: Left Sidebar + Stage) */}
      <div className="flex-1 flex flex-col-reverse md:flex-row min-h-0 overflow-hidden">
        <aside className="w-full md:w-44 lg:w-52 bg-[#F3F2F1] border-t md:border-t-0 md:border-r border-[#D2D0CE] overflow-x-auto md:overflow-y-auto p-2 sm:p-2.5 flex md:flex-col gap-2 md:gap-2.5 shrink-0 scroll-touch">
          {slides.map((sl, i) => (
            <div
              key={sl.id}
              onClick={() => setActiveIdx(i)}
              className="flex flex-col md:flex-row items-center md:items-start md:space-x-1.5 cursor-pointer w-28 md:w-auto shrink-0"
            >
              <span className={`text-[10px] font-bold md:w-4 md:text-right md:pt-1 mb-0.5 md:mb-0 ${i === activeIdx ? 'text-[#B7472A]' : 'text-[#605E5C]'}`}>{i + 1}</span>
              <div className={`w-full md:flex-1 rounded-md p-1.5 sm:p-2 aspect-video flex flex-col justify-center overflow-hidden border-2 transition shadow-sm ${i === activeIdx ? 'border-[#B7472A] ring-2 ring-[#B7472A]/25' : 'border-[#D2D0CE] opacity-85 hover:opacity-100'}`} style={{ background: sl.customBg || theme.cssBg, color: `#${theme.textHex}` }}>
                <div className="text-[9px] sm:text-[10px] font-black truncate">{sl.title}</div>
                <div className="text-[7px] sm:text-[8px] opacity-75 truncate">{sl.subtitle}</div>
              </div>
            </div>
          ))}
        </aside>

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-auto p-3 sm:p-6 flex items-center justify-center select-text">
            {activeSlide && (
              <div
                className="w-full max-w-4xl aspect-video rounded-lg shadow-[0_6px_24px_rgba(0,0,0,0.2)] border border-[#C8C6C4] p-4 sm:p-8 lg:p-10 flex flex-col justify-between relative overflow-hidden transition-transform"
                style={{ background: slideBgStyle, color: `#${theme.textHex}`, transform: `scale(${zoom / 100})` }}
              >
                <div className="absolute top-0 inset-x-0 h-1.5 sm:h-2" style={{ backgroundColor: `#${theme.accentHex}` }} />

                <div className={activeSlide.layout === 'title' || activeSlide.layout === 'quote' ? 'my-auto text-center space-y-2 sm:space-y-3' : 'space-y-1.5 sm:space-y-2.5'}>
                  <input type="text" spellCheck={true} lang="vi" value={activeSlide.title} onChange={(e) => updateSlide({ title: e.target.value })} className={`w-full bg-transparent font-black focus:outline-none border-b border-transparent focus:border-white/30 ${activeSlide.layout === 'title' || activeSlide.layout === 'quote' ? 'text-lg sm:text-3xl lg:text-4xl text-center' : 'text-base sm:text-2xl lg:text-3xl'}`} />
                  <input type="text" spellCheck={true} lang="vi" value={activeSlide.subtitle} onChange={(e) => updateSlide({ subtitle: e.target.value })} className={`w-full bg-transparent focus:outline-none text-xs sm:text-base opacity-85 ${activeSlide.layout === 'title' || activeSlide.layout === 'quote' ? 'text-center' : ''}`} style={{ color: `#${theme.subHex}` }} />

                  <div className={activeSlide.imageUrl ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 items-center' : ''}>
                    {activeSlide.layout !== 'title' && (
                      <textarea spellCheck={true} lang="vi" value={activeSlide.bullets.join('\n')} onChange={(e) => updateSlide({ bullets: e.target.value.split('\n') })} rows={4} className={`w-full bg-black/10 rounded-lg p-2 sm:p-3 text-xs sm:text-base leading-relaxed focus:outline-none border border-white/15 resize-none ${activeSlide.layout === 'two_column' && !activeSlide.imageUrl ? 'sm:columns-2' : ''}`} />
                    )}
                    {activeSlide.imageUrl && <img src={activeSlide.imageUrl} alt="Slide visual" className="max-h-32 sm:max-h-48 mx-auto rounded-lg shadow-lg object-contain" />}
                  </div>

                  {/* Shapes & Callouts on Slide */}
                  {activeSlide.shapes && activeSlide.shapes.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {activeSlide.shapes.map((sh) => (
                        <div key={sh.id} className={`px-3 py-1.5 text-xs font-bold text-white flex items-center space-x-1.5 shadow ${sh.kind === 'circle' ? 'rounded-full' : sh.kind === 'callout' ? 'rounded-2xl rounded-bl-none' : 'rounded'}`} style={{ backgroundColor: sh.color }}>
                          <input
                            type="text"
                            value={sh.text}
                            onChange={(e) => updateSlide({ shapes: activeSlide.shapes?.map((x) => (x.id === sh.id ? { ...x, text: e.target.value } : x)) })}
                            className="bg-transparent text-white focus:outline-none w-28 text-center"
                          />
                          <button type="button" onClick={() => updateSlide({ shapes: activeSlide.shapes?.filter((x) => x.id !== sh.id) })} className="opacity-70 hover:opacity-100">×</button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Editable Table on Slide */}
                  {activeSlide.tableRows && (
                    <table className="w-full text-xs border-collapse bg-black/15 rounded overflow-hidden">
                      <tbody>
                        {activeSlide.tableRows.map((row, rI) => (
                          <tr key={rI}>
                            {row.map((cell, cI) => (
                              <td key={cI} className={`border border-white/20 p-1 ${rI === 0 ? 'font-black bg-white/10' : ''}`}>
                                <input
                                  type="text"
                                  value={cell}
                                  onChange={(e) => {
                                    const nextRows = activeSlide.tableRows!.map((r, ri) => (ri === rI ? r.map((c, ci) => (ci === cI ? e.target.value : c)) : r));
                                    updateSlide({ tableRows: nextRows });
                                  }}
                                  className="w-full bg-transparent focus:outline-none"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] opacity-65">
                  <span>{title}</span>
                  <span>Slide {activeIdx + 1} / {slides.length}</span>
                </div>
              </div>
            )}
          </div>

          {activeSlide && (
            <div className="bg-white border-t border-[#D2D0CE] px-3 sm:px-4 py-1.5 sm:py-2 shrink-0 select-text">
              <textarea spellCheck={true} lang="vi" value={activeSlide.notes} onChange={(e) => updateSlide({ notes: e.target.value })} rows={1} placeholder="Ghi chú diễn giả (xuất kèm vào .PPTX)..." className="w-full text-xs text-[#323130] focus:outline-none resize-none" />
            </div>
          )}
        </div>
      </div>

      {/* 5. PowerPoint Status Bar */}
      <div className="h-6 bg-[#F3F2F1] border-t border-[#D2D0CE] px-3 flex items-center justify-between text-[11px] text-[#605E5C] shrink-0">
        <div className="flex items-center space-x-4">
          <span>Slide {activeIdx + 1} / {slides.length}</span>
          <span className="hidden sm:inline">Vietnamese</span>
        </div>
        <div className="flex items-center space-x-2">
          <button type="button" onClick={() => setIsPresenting(true)} className="hover:text-[#B7472A] font-semibold flex items-center space-x-1"><Play className="w-3 h-3" /><span>Trình chiếu</span></button>
          <button type="button" onClick={() => setZoom((z) => Math.max(60, z - 10))}><ZoomOut className="w-3.5 h-3.5" /></button>
          <input type="range" min={60} max={120} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="hidden sm:block w-20 accent-[#B7472A]" />
          <button type="button" onClick={() => setZoom((z) => Math.min(120, z + 10))}><ZoomIn className="w-3.5 h-3.5" /></button>
          <span className="w-9 text-right font-mono">{zoom}%</span>
        </div>
      </div>

      {/* Full-Screen Presenter Mode with Live Timer & Speaker Notes HUD */}
      {isPresenting && activeSlide && (
        <div
          key={activeSlide.id}
          className={`fixed inset-0 z-[95] flex flex-col justify-between p-8 sm:p-14 ${transition === 'fade' ? 'animate-fade-in' : ''}`}
          style={{ background: slideBgStyle, color: `#${theme.textHex}` }}
        >
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-3 text-xs font-bold opacity-80">
              <span>{title}</span>
              <span className="px-2 py-0.5 rounded bg-black/25 font-mono flex items-center space-x-1">
                <Timer className="w-3 h-3" />
                <span>{String(Math.floor(presentSeconds / 60)).padStart(2, '0')}:{String(presentSeconds % 60).padStart(2, '0')}</span>
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button type="button" onClick={() => setShowPresenterNotes((v) => !v)} className="px-2.5 py-1 rounded-lg bg-black/25 hover:bg-black/45 text-white text-xs font-bold">
                {showPresenterNotes ? 'Ẩn Notes' : 'Ghi chú diễn giả'}
              </button>
              <button type="button" onClick={() => setIsPresenting(false)} className="p-2 rounded-full bg-black/25 hover:bg-black/45 text-white"><X className="w-5 h-5" /></button>
            </div>
          </div>

          <div className={`max-w-5xl mx-auto w-full ${activeSlide.layout === 'title' || activeSlide.layout === 'quote' ? 'text-center' : ''} ${textAnim === 'pulse' ? 'animate-pulse' : ''}`}>
            <h1 className="text-3xl sm:text-6xl font-black mb-4">{activeSlide.title}</h1>
            {activeSlide.subtitle && <p className="text-lg sm:text-2xl mb-6" style={{ color: `#${theme.subHex}` }}>{activeSlide.subtitle}</p>}
            <div className={activeSlide.imageUrl ? 'grid grid-cols-1 sm:grid-cols-2 gap-8 items-center' : ''}>
              {activeSlide.bullets.filter(Boolean).length > 0 && (
                <ul className={`space-y-3 text-lg sm:text-2xl leading-relaxed ${activeSlide.layout === 'two_column' && !activeSlide.imageUrl ? 'grid grid-cols-1 sm:grid-cols-2 gap-6 space-y-0' : 'list-disc pl-8'}`}>
                  {activeSlide.bullets.filter(Boolean).map((b, idx) => <li key={idx}>{b}</li>)}
                </ul>
              )}
              {activeSlide.imageUrl && <img src={activeSlide.imageUrl} alt="Slide" className="max-h-96 mx-auto rounded-xl shadow-2xl" />}
            </div>
            {activeSlide.shapes && activeSlide.shapes.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-6 justify-center">
                {activeSlide.shapes.map((sh) => (
                  <span key={sh.id} className={`px-4 py-2 text-sm font-bold text-white shadow-lg ${sh.kind === 'circle' ? 'rounded-full' : sh.kind === 'callout' ? 'rounded-2xl rounded-bl-none' : 'rounded-lg'}`} style={{ backgroundColor: sh.color }}>{sh.text}</span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            {showPresenterNotes && activeSlide.notes && (
              <div className="max-w-3xl mx-auto px-4 py-2.5 rounded-xl bg-black/55 text-white text-xs sm:text-sm border border-white/15">
                🗒️ <strong>Ghi chú diễn giả:</strong> {activeSlide.notes}
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs opacity-70">Slide {activeIdx + 1} / {slides.length} • Dùng phím ← / → hoặc Esc để thoát</span>
              <div className="flex items-center space-x-2">
                <button type="button" onClick={() => setActiveIdx((i) => Math.max(0, i - 1))} className="p-2.5 rounded-xl bg-black/25 hover:bg-black/45 text-white"><ChevronLeft className="w-5 h-5" /></button>
                <button type="button" onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))} className="p-2.5 rounded-xl bg-black/25 hover:bg-black/45 text-white"><ChevronRight className="w-5 h-5" /></button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
