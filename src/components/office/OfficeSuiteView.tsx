import React, { useEffect, useState } from 'react';
import { FolderOpen, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useIsMobileLayout } from '../../utils/platform';
import { WordEditor } from './WordEditor';
import { ExcelEditor } from './ExcelEditor';
import { PowerPointEditor } from './PowerPointEditor';
import { ExcelSheetData, OfficeSlide, colIndexToLetter, evaluateExcelFormula } from '../../utils/officeExporters';

type OfficeAppType = 'word' | 'excel' | 'ppt';

interface SavedOfficeDoc {
  id: string;
  type: OfficeAppType;
  title: string;
  updatedAt: string;
  wordHtml?: string;
  excelSheets?: ExcelSheetData[];
  pptSlides?: OfficeSlide[];
  pptThemeId?: string;
}

const DEFAULT_WORD_HTML = `<h1>Báo Cáo Kế Hoạch Công Việc</h1>
<p><strong>Đơn vị:</strong> Phòng Công Nghệ Thông Tin &nbsp;|&nbsp; <strong>Hệ thống:</strong> Secure Remote Workspace</p>
<h2>1. Mục tiêu trọng tâm</h2>
<p>Hoàn thiện quy trình số hóa tài liệu văn phòng (Word, Excel, PowerPoint) tích hợp Trợ lý AI ngay trong không gian làm việc nội bộ.</p>
<ul>
  <li>Soạn thảo, biên tập và xuất trực tiếp ra định dạng chuẩn <strong>.DOCX, .PDF, .HTML, .MD, .TXT</strong>.</li>
  <li>Hỗ trợ bảng tính công thức tự động, biểu đồ và xuất <strong>.XLSX, .CSV, .JSON</strong>.</li>
  <li>Thiết kế trình chiếu chuyên nghiệp và xuất <strong>.PPTX, .PDF, Web Slide .HTML</strong>.</li>
</ul>`;

const DEFAULT_EXCEL_SHEETS: ExcelSheetData[] = [
  {
    name: 'Du_Toan_Du_An',
    cells: {
      A1: 'STT',
      B1: 'Hạng mục công việc',
      C1: 'Đơn vị',
      D1: 'Số lượng',
      E1: 'Đơn giá',
      F1: 'Thành tiền',
      A2: '1',
      B2: 'Triển khai hệ thống Server',
      C2: 'Gói',
      D2: '2',
      E2: '12000000',
      F2: '=D2*E2',
      A3: '2',
      B3: 'Bản quyền phần mềm Office AI',
      C3: 'Năm',
      D3: '1',
      E3: '8500000',
      F3: '=D3*E3',
      A4: '3',
      B4: 'Đào tạo nhân sự vận hành',
      C4: 'Buổi',
      D4: '4',
      E4: '2500000',
      F4: '=D4*E4',
      B5: 'TỔNG CỘNG',
      D5: '=SUM(D2:D4)',
      F5: '=SUM(F2:F4)',
      B6: 'TRUNG BÌNH',
      F6: '=AVERAGE(F2:F4)',
    },
    styles: {
      A1: { bold: true, bg: '#dcfce7', align: 'center' },
      B1: { bold: true, bg: '#dcfce7', align: 'center' },
      C1: { bold: true, bg: '#dcfce7', align: 'center' },
      D1: { bold: true, bg: '#dcfce7', align: 'center' },
      E1: { bold: true, bg: '#dcfce7', align: 'center' },
      F1: { bold: true, bg: '#dcfce7', align: 'center' },
      B5: { bold: true, bg: '#fef9c3' },
      D5: { bold: true, bg: '#fef9c3', align: 'right' },
      F5: { bold: true, bg: '#fef9c3', align: 'right' },
      B6: { bold: true },
      F6: { bold: true, align: 'right' },
    },
  },
];

const DEFAULT_PPT_SLIDES: OfficeSlide[] = [
  {
    id: 'sl_init_1',
    layout: 'title',
    title: 'Chiến Lược Chuyển Đổi Số Doanh Nghiệp',
    subtitle: 'Trình bày bằng Secure Workspace Office AI',
    bullets: [],
    notes: 'Giới thiệu tổng quan bài thuyết trình.',
  },
  {
    id: 'sl_init_2',
    layout: 'content',
    title: '1. Điểm Nổi Bật Của Bộ Office AI',
    subtitle: 'Tất cả công cụ văn phòng trong một nền tảng duy nhất',
    bullets: [
      'Word AI: Soạn thảo, chuốt văn, tóm tắt & xuất .DOCX / .PDF / .MD',
      'Excel AI: Bảng tính công thức =SUM(), =AVERAGE(), biểu đồ & xuất .XLSX / .CSV',
      'PowerPoint AI: Tự tạo bộ Slide, trình chiếu toàn màn hình & xuất .PPTX',
      'Bảo mật dữ liệu nội bộ tuyệt đối 100% Zero-Trust',
    ],
    notes: 'Nhấn mạnh tính đồng bộ và khả năng xuất đầy đủ định dạng chuẩn.',
  },
  {
    id: 'sl_init_3',
    layout: 'quote',
    title: 'Cảm ơn Quý vị đã lắng nghe!',
    subtitle: 'Sẵn sàng cho phần hỏi đáp & thảo luận',
    bullets: ['Secure Remote Workspace • Office AI Suite'],
    notes: 'Kết thúc và cảm ơn.',
  },
];

export const OfficeSuiteView: React.FC = () => {
  const { user, token, serverUrl } = useAuth();
  const isMobile = useIsMobileLayout();
  const storageKey = `workspace_office_docs_${user?.id || 'guest'}`;

  const [docs, setDocs] = useState<SavedOfficeDoc[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    const now = new Date().toISOString();
    return [
      { id: 'doc_word_1', type: 'word', title: 'Báo Cáo Kế Hoạch Công Việc', updatedAt: now, wordHtml: DEFAULT_WORD_HTML },
      { id: 'doc_excel_1', type: 'excel', title: 'Dự Toán Dự Án 2026', updatedAt: now, excelSheets: DEFAULT_EXCEL_SHEETS },
      { id: 'doc_ppt_1', type: 'ppt', title: 'Chiến Lược Chuyển Đổi Số', updatedAt: now, pptSlides: DEFAULT_PPT_SLIDES, pptThemeId: 'midnight_pro' },
    ];
  });

  const [activeDocId, setActiveDocId] = useState<string>(() => docs[0]?.id || 'doc_word_1');
  const [showLibrary, setShowLibrary] = useState(false);

  const activeDoc = docs.find((d) => d.id === activeDocId) || docs[0];

  // Auto-save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(docs.slice(0, 40)));
    } catch {}
  }, [docs, storageKey]);

  const updateActiveDoc = (patch: Partial<SavedOfficeDoc>) => {
    setDocs((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d
      )
    );
  };

  const switchAppType = (type: OfficeAppType) => {
    const existing = docs.find((d) => d.type === type);
    if (existing) {
      setActiveDocId(existing.id);
    } else {
      createNewDoc(type);
    }
  };

  const createNewDoc = (type: OfficeAppType) => {
    const id = `doc_${type}_${Date.now()}`;
    const now = new Date().toISOString();
    const newDoc: SavedOfficeDoc =
      type === 'word'
        ? { id, type: 'word', title: 'Tài liệu Word mới', updatedAt: now, wordHtml: '<h1>Tiêu đề tài liệu</h1><p>Bắt đầu soạn thảo hoặc dùng Word AI để viết tự động...</p>' }
        : type === 'excel'
        ? { id, type: 'excel', title: 'Bảng tính Excel mới', updatedAt: now, excelSheets: [{ name: 'Sheet1', cells: {}, styles: {} }] }
        : {
            id,
            type: 'ppt',
            title: 'Bài thuyết trình mới',
            updatedAt: now,
            pptThemeId: 'midnight_pro',
            pptSlides: [
              { id: `sl_${Date.now()}`, layout: 'title', title: 'Tiêu đề bài thuyết trình', subtitle: `Tác giả: ${user?.full_name || 'Workspace'}`, bullets: [], notes: '' },
            ],
          };
    setDocs((prev) => [newDoc, ...prev]);
    setActiveDocId(id);
    setShowLibrary(false);
  };

  const deleteDoc = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (docs.length <= 1) return;
    const next = docs.filter((d) => d.id !== id);
    setDocs(next);
    if (activeDocId === id) setActiveDocId(next[0].id);
  };

  const handleOpenGeneratedPpt = (pptTitle: string, slides: OfficeSlide[]) => {
    const id = `doc_ppt_ai_${Date.now()}`;
    const newDoc: SavedOfficeDoc = {
      id,
      type: 'ppt',
      title: pptTitle || 'Thuyết Trình AI',
      updatedAt: new Date().toISOString(),
      pptSlides: slides,
      pptThemeId: 'midnight_pro',
    };
    setDocs((prev) => [newDoc, ...prev]);
    setActiveDocId(id);
  };

  const handleScanExistingDocToPpt = async (sourceDocId: string): Promise<{ slides: OfficeSlide[]; title: string } | null> => {
    const src = docs.find((d) => d.id === sourceDocId);
    if (!src) return null;
    try {
      let body: any = { sourceType: src.type, title: src.title };
      if (src.type === 'word') {
        body.wordHtml = src.wordHtml || '';
      } else if (src.type === 'excel') {
        const sheet = src.excelSheets?.[0] || DEFAULT_EXCEL_SHEETS[0];
        const rows: string[][] = [];
        for (let r = 1; r <= 20; r++) {
          const rowArr: string[] = [];
          for (let c = 0; c < 10; c++) {
            const raw = sheet.cells[`${colIndexToLetter(c)}${r}`] || '';
            rowArr.push(raw ? evaluateExcelFormula(raw, sheet.cells) : '');
          }
          if (rowArr.some(Boolean)) rows.push(rowArr);
        }
        body.excelRows = rows;
        body.sheetName = sheet.name;
      }
      const res = await fetch(`${serverUrl}/api/ai/office-to-ppt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.slides) && data.slides.length > 0) {
        return { slides: data.slides, title: data.title || `${src.title} — Thuyết Trình` };
      }
    } catch {}
    return null;
  };

  return (
    <div
      className={`office-suite-root flex-1 flex min-h-0 h-full overflow-hidden bg-[#F3F2F1] relative ${
        isMobile ? 'flex-col pb-16' : 'flex-row'
      }`}
    >
      {/* Mobile: Balanced Segmented Top App Switcher Bar | Desktop: Executive Slim Left Rail */}
      {isMobile ? (
        <div className="h-9 bg-[#FAF9F8] border-b border-[#D2D0CE] px-2 flex items-center justify-between gap-1.5 shrink-0 z-30">
          <div className="flex-1 grid grid-cols-3 gap-0.5 bg-[#EDEBE9] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => switchAppType('word')}
              className={`h-7 rounded-md text-[11px] font-black flex items-center justify-center space-x-1 transition ${
                activeDoc.type === 'word'
                  ? 'bg-[#2B579A] text-white shadow-xs'
                  : 'text-[#2B579A]'
              }`}
            >
              <span>W</span>
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={() => switchAppType('excel')}
              className={`h-7 rounded-md text-[11px] font-black flex items-center justify-center space-x-1 transition ${
                activeDoc.type === 'excel'
                  ? 'bg-[#217346] text-white shadow-xs'
                  : 'text-[#217346]'
              }`}
            >
              <span>X</span>
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => switchAppType('ppt')}
              className={`h-7 rounded-md text-[11px] font-black flex items-center justify-center space-x-1 transition ${
                activeDoc.type === 'ppt'
                  ? 'bg-[#B7472A] text-white shadow-xs'
                  : 'text-[#B7472A]'
              }`}
            >
              <span>P</span>
              <span>Slide</span>
            </button>
          </div>

          <div className="flex items-center space-x-1 shrink-0">
            <button
              type="button"
              onClick={() => createNewDoc(activeDoc.type)}
              className="w-7 h-7 rounded-lg bg-white active:bg-[#EDEBE9] border border-[#D2D0CE] text-[#323130] flex items-center justify-center"
              title="Tạo tài liệu mới"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowLibrary((v) => !v)}
              className={`relative w-7 h-7 rounded-lg border flex items-center justify-center transition ${
                showLibrary
                  ? 'bg-[#2B579A] text-white border-[#2B579A]'
                  : 'bg-white active:bg-[#EDEBE9] border-[#D2D0CE] text-[#323130]'
              }`}
              title={`Thư viện tài liệu (${docs.length})`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#2B579A] text-white text-[8px] font-black flex items-center justify-center">
                {docs.length}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <aside className="w-14 bg-[#FAF9F8] border-r border-[#D2D0CE] py-3 flex flex-col items-center justify-between shrink-0 z-30 shadow-[1px_0_4px_rgba(0,0,0,0.04)]">
          <div className="flex flex-col items-center space-y-2.5 w-full">
            <button
              type="button"
              onClick={() => switchAppType('word')}
              className={`relative w-10 h-10 rounded-xl font-black text-sm flex items-center justify-center transition ${
                activeDoc.type === 'word'
                  ? 'bg-[#2B579A] text-white shadow-md shadow-[#2B579A]/30 ring-2 ring-[#2B579A]/20'
                  : 'bg-white text-[#2B579A] border border-[#D2D0CE] hover:bg-[#E8EEF7]'
              }`}
              title="Microsoft Word AI"
            >
              W
            </button>
            <button
              type="button"
              onClick={() => switchAppType('excel')}
              className={`relative w-10 h-10 rounded-xl font-black text-sm flex items-center justify-center transition ${
                activeDoc.type === 'excel'
                  ? 'bg-[#217346] text-white shadow-md shadow-[#217346]/30 ring-2 ring-[#217346]/20'
                  : 'bg-white text-[#217346] border border-[#D2D0CE] hover:bg-[#E8F3EC]'
              }`}
              title="Microsoft Excel AI"
            >
              X
            </button>
            <button
              type="button"
              onClick={() => switchAppType('ppt')}
              className={`relative w-10 h-10 rounded-xl font-black text-sm flex items-center justify-center transition ${
                activeDoc.type === 'ppt'
                  ? 'bg-[#B7472A] text-white shadow-md shadow-[#B7472A]/30 ring-2 ring-[#B7472A]/20'
                  : 'bg-white text-[#B7472A] border border-[#D2D0CE] hover:bg-[#FCECE8]'
              }`}
              title="Microsoft PowerPoint AI"
            >
              P
            </button>
          </div>

          <div className="flex flex-col items-center space-y-2.5">
            <button
              type="button"
              onClick={() => createNewDoc(activeDoc.type)}
              className="w-10 h-10 rounded-xl bg-white hover:bg-[#EDEBE9] border border-[#D2D0CE] text-[#323130] flex items-center justify-center shadow-xs transition"
              title="Tạo tài liệu mới"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowLibrary((v) => !v)}
              className={`relative w-10 h-10 rounded-xl border flex items-center justify-center transition shadow-xs ${
                showLibrary
                  ? 'bg-[#2B579A] text-white border-[#2B579A]'
                  : 'bg-white hover:bg-[#EDEBE9] border-[#D2D0CE] text-[#323130]'
              }`}
              title={`Thư viện tài liệu (${docs.length})`}
            >
              <FolderOpen className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#2B579A] text-white text-[9px] font-black flex items-center justify-center">
                {docs.length}
              </span>
            </button>
          </div>
        </aside>
      )}

      {/* Document Library Slide-Over */}
      {showLibrary && (
        <div
          className={`absolute bg-white border-[#D2D0CE] shadow-2xl z-40 flex flex-col text-[#252423] ${
            isMobile
              ? 'inset-x-0 top-11 bottom-16 border-b'
              : 'left-14 top-0 bottom-0 w-72 sm:w-80 border-r'
          }`}
        >
          <div className="px-3.5 py-2.5 border-b border-[#E1DFDD] flex items-center justify-between bg-[#FAF9F8]">
            <span className="text-xs font-black">📂 Tài liệu Office ({docs.length})</span>
            <button type="button" onClick={() => setShowLibrary(false)} className="p-1 rounded hover:bg-[#EDEBE9]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-2.5 grid grid-cols-3 gap-1.5 border-b border-[#E1DFDD] text-[11px] font-bold">
            <button type="button" onClick={() => createNewDoc('word')} className="py-1.5 rounded bg-[#E8EEF7] text-[#2B579A] hover:bg-[#D5E1F2]">
              + Word
            </button>
            <button type="button" onClick={() => createNewDoc('excel')} className="py-1.5 rounded bg-[#E8F3EC] text-[#217346] hover:bg-[#D5EAD9]">
              + Excel
            </button>
            <button type="button" onClick={() => createNewDoc('ppt')} className="py-1.5 rounded bg-[#FCECE8] text-[#B7472A] hover:bg-[#F9DCD4]">
              + Slide
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {docs.map((d) => (
              <div
                key={d.id}
                onClick={() => {
                  setActiveDocId(d.id);
                  setShowLibrary(false);
                }}
                className={`group cursor-pointer p-2.5 rounded-lg border flex items-center justify-between gap-2 transition ${
                  d.id === activeDoc.id
                    ? 'bg-[#E8EEF7] border-[#2B579A]'
                    : 'bg-white border-[#E1DFDD] hover:bg-[#F3F2F1]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate flex items-center space-x-1.5">
                    <span
                      className={`w-4 h-4 rounded text-[10px] font-black text-white flex items-center justify-center shrink-0 ${
                        d.type === 'word' ? 'bg-[#2B579A]' : d.type === 'excel' ? 'bg-[#217346]' : 'bg-[#B7472A]'
                      }`}
                    >
                      {d.type === 'word' ? 'W' : d.type === 'excel' ? 'X' : 'P'}
                    </span>
                    <span className="truncate">{d.title}</span>
                  </div>
                  <div className="text-[10px] text-[#605E5C] mt-0.5">
                    {new Date(d.updatedAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
                {docs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => deleteDoc(d.id, e)}
                    className="p-1 rounded opacity-0 group-hover:opacity-100 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Office Editor Stage */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {activeDoc.type === 'word' && (
          <WordEditor
            title={activeDoc.title}
            html={activeDoc.wordHtml || ''}
            onChangeTitle={(t) => updateActiveDoc({ title: t })}
            onChangeHtml={(h) => updateActiveDoc({ wordHtml: h })}
            onConvertToPpt={handleOpenGeneratedPpt}
            serverUrl={serverUrl}
            token={token}
          />
        )}
        {activeDoc.type === 'excel' && (
          <ExcelEditor
            title={activeDoc.title}
            sheets={activeDoc.excelSheets || DEFAULT_EXCEL_SHEETS}
            onChangeTitle={(t) => updateActiveDoc({ title: t })}
            onChangeSheets={(s) => updateActiveDoc({ excelSheets: s })}
            onConvertToPpt={handleOpenGeneratedPpt}
            serverUrl={serverUrl}
            token={token}
          />
        )}
        {activeDoc.type === 'ppt' && (
          <PowerPointEditor
            title={activeDoc.title}
            slides={activeDoc.pptSlides || DEFAULT_PPT_SLIDES}
            themeId={activeDoc.pptThemeId || 'midnight_pro'}
            onChangeTitle={(t) => updateActiveDoc({ title: t })}
            onChangeSlides={(s) => updateActiveDoc({ pptSlides: s })}
            onChangeThemeId={(id) => updateActiveDoc({ pptThemeId: id })}
            availableSourceDocs={docs
              .filter((d) => d.type === 'word' || d.type === 'excel')
              .map((d) => ({ id: d.id, type: d.type as 'word' | 'excel', title: d.title }))}
            onScanSourceDocToPpt={handleScanExistingDocToPpt}
            serverUrl={serverUrl}
            token={token}
          />
        )}
      </div>
    </div>
  );
};
