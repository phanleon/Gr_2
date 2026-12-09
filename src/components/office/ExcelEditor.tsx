import React, { useMemo, useRef, useState } from 'react';
import { useIsMobileLayout } from '../../utils/platform';
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Download,
  Upload,
  Plus,
  Sparkles,
  BarChart3,
  Trash2,
  Wand2,
  ArrowUpDown,
  ZoomIn,
  ZoomOut,
  Filter,
  Grid,
  Snowflake,
  PieChart,
  TrendingUp,
} from 'lucide-react';
import {
  colIndexToLetter,
  evaluateExcelFormula,
  ExcelCellStyle,
  ExcelSheetData,
  exportExcelToCsv,
  exportExcelToHtml,
  exportExcelToJson,
  exportExcelToXlsx,
  importExcelFile,
  OfficeSlide,
  parseCellRef,
} from '../../utils/officeExporters';

interface ExcelEditorProps {
  title: string;
  sheets: ExcelSheetData[];
  onChangeTitle: (t: string) => void;
  onChangeSheets: (s: ExcelSheetData[]) => void;
  onConvertToPpt?: (pptTitle: string, slides: OfficeSlide[]) => void;
  serverUrl: string;
  token: string | null;
}

type ExcelRibbonTab = 'home' | 'insert' | 'formulas' | 'data' | 'view' | 'ai';

const ROWS = 28;
const COLS = 13;

export const ExcelEditor: React.FC<ExcelEditorProps> = ({
  title,
  sheets,
  onChangeTitle,
  onChangeSheets,
  onConvertToPpt,
  serverUrl,
  token,
}) => {
  const [activeTab, setActiveTab] = useState<ExcelRibbonTab>('home');
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedCell, setSelectedCell] = useState('A1');

  // View & Data features
  const [chartType, setChartType] = useState<'none' | 'bar' | 'line' | 'pie'>('none');
  const [showGridlines, setShowGridlines] = useState(true);
  const [freezeTopRow, setFreezeTopRow] = useState(true);
  const [showFormulas, setShowFormulas] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [condHighlightGt, setCondHighlightGt] = useState<number | null>(null);
  const [zoom, setZoom] = useState(100);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSheet = sheets[activeSheetIdx] || sheets[0] || { name: 'Sheet1', cells: {}, styles: {} };
  const selectedPos = parseCellRef(selectedCell) || { col: 0, row: 0 };

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2800);
  };

  const updateCurrentSheet = (updater: (sh: ExcelSheetData) => ExcelSheetData) => {
    const next = sheets.map((sh, i) => (i === activeSheetIdx ? updater(sh) : sh));
    onChangeSheets(next);
  };

  const setCellValue = (ref: string, val: string) => {
    updateCurrentSheet((sh) => ({
      ...sh,
      cells: { ...sh.cells, [ref]: val },
    }));
  };

  const toggleCellStyle = (patch: Partial<ExcelCellStyle>) => {
    updateCurrentSheet((sh) => {
      const prev = sh.styles?.[selectedCell] || {};
      return {
        ...sh,
        styles: {
          ...(sh.styles || {}),
          [selectedCell]: {
            ...prev,
            ...patch,
            bold: patch.bold !== undefined ? !prev.bold : prev.bold,
            italic: patch.italic !== undefined ? !prev.italic : prev.italic,
            underline: patch.underline !== undefined ? !prev.underline : prev.underline,
            border: patch.border !== undefined ? !prev.border : prev.border,
            wrap: patch.wrap !== undefined ? !prev.wrap : prev.wrap,
          },
        },
      };
    });
  };

  const insertFormulaFn = (fn: 'SUM' | 'AVERAGE' | 'MAX' | 'MIN' | 'COUNT' | 'COUNTA' | 'IF' | 'TODAY') => {
    if (fn === 'TODAY') {
      setCellValue(selectedCell, '=TODAY()');
      return;
    }
    const colLetter = selectedCell.replace(/\d+/, '');
    const rowNum = parseInt(selectedCell.replace(/[A-Z]+/, ''), 10) || 2;
    const endRow = Math.max(2, rowNum - 1);
    if (fn === 'IF') {
      setCellValue(selectedCell, `=IF(${colLetter}${endRow}>0,"Đạt","Chưa đạt")`);
      return;
    }
    setCellValue(selectedCell, `=${fn}(${colLetter}2:${colLetter}${endRow})`);
  };

  const insertRowAtSelection = () => {
    const targetRow = selectedPos.row + 1;
    const nextCells: Record<string, string> = {};
    Object.entries(currentSheet.cells).forEach(([k, v]) => {
      const pos = parseCellRef(k);
      if (!pos) return;
      const newRow = pos.row + 1 >= targetRow ? pos.row + 2 : pos.row + 1;
      if (newRow <= ROWS) nextCells[`${colIndexToLetter(pos.col)}${newRow}`] = v;
    });
    updateCurrentSheet((sh) => ({ ...sh, cells: nextCells }));
    showToast(`Đã chèn dòng mới tại hàng ${targetRow}`);
  };

  const deleteRowAtSelection = () => {
    const targetRow = selectedPos.row + 1;
    const nextCells: Record<string, string> = {};
    Object.entries(currentSheet.cells).forEach(([k, v]) => {
      const pos = parseCellRef(k);
      if (!pos) return;
      if (pos.row + 1 === targetRow) return;
      const newRow = pos.row + 1 > targetRow ? pos.row : pos.row + 1;
      nextCells[`${colIndexToLetter(pos.col)}${newRow}`] = v;
    });
    updateCurrentSheet((sh) => ({ ...sh, cells: nextCells }));
    showToast(`Đã xóa hàng ${targetRow}`);
  };

  const removeDuplicateRows = () => {
    const seen = new Set<string>();
    const keptRows: string[][] = [];
    for (let r = 1; r <= ROWS; r++) {
      const rowVals = Array.from({ length: COLS }).map((_, c) => currentSheet.cells[`${colIndexToLetter(c)}${r}`] || '');
      const sig = rowVals.join('|');
      if (rowVals.every((v) => !v)) continue;
      if (r === 1 || !seen.has(sig)) {
        seen.add(sig);
        keptRows.push(rowVals);
      }
    }
    const nextCells: Record<string, string> = {};
    keptRows.forEach((rowVals, idx) => {
      rowVals.forEach((v, c) => {
        if (v) nextCells[`${colIndexToLetter(c)}${idx + 1}`] = v;
      });
    });
    updateCurrentSheet((sh) => ({ ...sh, cells: nextCells }));
    showToast('🧹 Đã lọc & xóa các dòng trùng lặp!');
  };

  const sortSelectedColumn = (asc: boolean) => {
    const colLetter = colIndexToLetter(selectedPos.col);
    const rowIndices: number[] = [];
    for (let r = 2; r <= ROWS; r++) {
      if (currentSheet.cells[`${colLetter}${r}`]) rowIndices.push(r);
    }
    if (rowIndices.length < 2) return;
    const rowSnapshots = rowIndices.map((r) => {
      const vals: Record<number, string> = {};
      for (let c = 0; c < COLS; c++) vals[c] = currentSheet.cells[`${colIndexToLetter(c)}${r}`] || '';
      const keyVal = evaluateExcelFormula(vals[selectedPos.col] || '', currentSheet.cells);
      return { vals, keyVal };
    });
    rowSnapshots.sort((a, b) => {
      const na = parseFloat(a.keyVal);
      const nb = parseFloat(b.keyVal);
      if (Number.isFinite(na) && Number.isFinite(nb)) return asc ? na - nb : nb - na;
      return asc ? a.keyVal.localeCompare(b.keyVal) : b.keyVal.localeCompare(a.keyVal);
    });
    const nextCells = { ...currentSheet.cells };
    rowIndices.forEach((r, i) => {
      for (let c = 0; c < COLS; c++) nextCells[`${colIndexToLetter(c)}${r}`] = rowSnapshots[i].vals[c];
    });
    updateCurrentSheet((sh) => ({ ...sh, cells: nextCells }));
    showToast(`Đã sắp xếp cột ${colLetter} (${asc ? 'A → Z' : 'Z → A'})`);
  };

  const handleAddSheet = () => {
    const next = [...sheets, { name: `Sheet${sheets.length + 1}`, cells: {}, styles: {} }];
    onChangeSheets(next);
    setActiveSheetIdx(next.length - 1);
  };

  const handleRenameSheet = (idx: number) => {
    const name = window.prompt('Đổi tên trang tính (Sheet):', sheets[idx]?.name || `Sheet${idx + 1}`);
    if (name && name.trim()) {
      onChangeSheets(sheets.map((s, i) => (i === idx ? { ...s, name: name.trim().slice(0, 28) } : s)));
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importExcelFile(file);
      onChangeTitle(imported.title);
      onChangeSheets(imported.sheets);
      setActiveSheetIdx(0);
      showToast(`📂 Đã mở "${file.name}"`);
    } catch {
      showToast('⚠️ Không đọc được file Excel/CSV.');
    }
    e.target.value = '';
  };

  const handleConvertExcelToPpt = async () => {
    if (!onConvertToPpt) return;
    setAiLoading(true);
    showToast('🔍 AI đang quét số liệu & trích xuất KPI nổi bật sang PowerPoint...');
    try {
      const rows: string[][] = [];
      for (let r = 1; r <= ROWS; r++) {
        const rowArr: string[] = [];
        for (let c = 0; c < COLS; c++) {
          const raw = currentSheet.cells[`${colIndexToLetter(c)}${r}`] || '';
          rowArr.push(raw ? evaluateExcelFormula(raw, currentSheet.cells) : '');
        }
        if (rowArr.some(Boolean)) rows.push(rowArr);
      }
      const res = await fetch(`${serverUrl}/api/ai/office-to-ppt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          sourceType: 'excel',
          title,
          sheetName: currentSheet.name,
          excelRows: rows,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.slides) && data.slides.length > 0) {
        onConvertToPpt(data.title || `${title} — Thuyết Trình`, data.slides);
      } else {
        showToast('⚠️ Không thể chuyển bảng tính sang PowerPoint.');
      }
    } catch {
      showToast('⚠️ Lỗi kết nối máy chủ AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const runExcelAi = async () => {
    setAiLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/ai/office-assist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'excel', action: 'generate', prompt: aiPrompt || title }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.rows)) {
        const newCells: Record<string, string> = {};
        const newStyles: Record<string, ExcelCellStyle> = {};
        data.rows.forEach((row: string[], rIdx: number) => {
          row.forEach((val: string, cIdx: number) => {
            const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`;
            newCells[ref] = String(val ?? '');
            if (rIdx === 0) newStyles[ref] = { bold: true, bg: '#E2EFDA', align: 'center', border: true };
            else if (String(val).startsWith('=')) newStyles[ref] = { bold: true, align: 'right', numFormat: 'vnd' };
          });
        });
        updateCurrentSheet((sh) => ({ ...sh, name: data.sheetName || sh.name, cells: newCells, styles: newStyles }));
        showToast(`✨ ${data.note || 'Đã tạo bảng tính!'}`);
      }
    } catch {
      showToast('⚠️ Không thể kết nối Excel AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const formatCellDisplay = (val: string, style?: ExcelCellStyle): string => {
    const num = parseFloat(val);
    if (!Number.isFinite(num) || !/^-?\d+(\.\d+)?$/.test(val)) return val;
    if (style?.numFormat === 'vnd') return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
    if (style?.numFormat === 'usd') return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    if (style?.numFormat === 'percent') return `${(num * 100).toFixed(1)}%`;
    if (style?.numFormat === 'number' || Math.abs(num) >= 1000) return num.toLocaleString('vi-VN');
    return val;
  };

  const liveStats = useMemo(() => {
    const nums: number[] = [];
    Object.values(currentSheet.cells).forEach((raw) => {
      if (!raw || raw.startsWith('=')) return;
      const n = parseFloat(raw);
      if (Number.isFinite(n)) nums.push(n);
    });
    const sum = nums.reduce((a, b) => a + b, 0);
    return { count: nums.length, sum, avg: nums.length ? sum / nums.length : 0 };
  }, [currentSheet]);

  const chartBars = useMemo(() => {
    const items: { label: string; value: number }[] = [];
    for (let r = 2; r <= 12; r++) {
      const label = currentSheet.cells[`B${r}`] || currentSheet.cells[`A${r}`];
      if (!label || /TỔNG|TRUNG BÌNH|CAO NHẤT/i.test(label)) continue;
      let val = 0;
      for (const col of ['G', 'F', 'E', 'D', 'C']) {
        const raw = currentSheet.cells[`${col}${r}`];
        if (!raw) continue;
        const evalNum = parseFloat(evaluateExcelFormula(raw, currentSheet.cells));
        if (Number.isFinite(evalNum) && evalNum > 0) {
          val = evalNum;
          break;
        }
      }
      if (val > 0) items.push({ label: label.slice(0, 22), value: val });
    }
    return items;
  }, [currentSheet]);

  const maxChartVal = Math.max(1, ...chartBars.map((b) => b.value));
  const totalChartVal = Math.max(1, chartBars.reduce((a, b) => a + b.value, 0));
  const pieColors = ['#217346', '#0284c7', '#d97706', '#7c3aed', '#e11d48', '#0d9488'];
  const isMobile = useIsMobileLayout();
  const [mobileRibbonOpen, setMobileRibbonOpen] = useState(false);
  const rawFormulaValue = currentSheet.cells[selectedCell] || '';

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F3F2F1] text-[#252423] select-none relative">
      <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />

      {/* 1. Authentic Microsoft Excel Green Title Bar (#217346) */}
      <div className="h-8 sm:h-9 bg-[#217346] text-white px-2 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 text-xs">
        <div className="flex items-center space-x-1.5 sm:space-x-2">
          <span className="hidden sm:flex font-black text-sm items-center space-x-1.5">
            <span className="w-5 h-5 rounded bg-white text-[#217346] flex items-center justify-center font-black text-xs">X</span>
            <span>Excel</span>
          </span>
          <span className="hidden sm:inline text-white/30">|</span>
          <button type="button" onClick={() => exportExcelToXlsx(title, sheets)} className="px-1.5 sm:px-2 py-0.5 rounded hover:bg-white/15 flex items-center space-x-1 font-semibold">
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Lưu .XLSX</span>
          </button>
        </div>

        <div className="flex items-center space-x-1.5 min-w-0 flex-1 justify-center">
          <input type="text" value={title} onChange={(e) => onChangeTitle(e.target.value)} className="bg-white/15 hover:bg-white/25 focus:bg-white focus:text-[#252423] rounded px-2 py-0.5 text-xs font-semibold text-center focus:outline-none w-full max-w-[160px] sm:max-w-[260px] truncate transition" />
          <span className="hidden lg:inline text-[11px] text-white/75">— Đã lưu</span>
        </div>

        <div className="flex items-center space-x-1">
          {notice && <span className="hidden md:inline bg-white/20 px-2 py-0.5 rounded text-[11px] font-semibold">{notice}</span>}
          <button type="button" onClick={() => { setActiveTab('ai'); setMobileRibbonOpen(true); }} className="p-1 rounded bg-white/15 hover:bg-white/25 text-white flex items-center justify-center" title="Trợ lý AI">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </button>
        </div>
      </div>

      {/* 2. Authentic Excel Ribbon Tab Strip (Tap tab on Mobile to expand/collapse tools!) */}
      <div className="bg-white border-b border-[#E1DFDD] px-1.5 sm:px-2 flex items-center space-x-0.5 shrink-0 text-[11px] sm:text-xs overflow-x-auto scroll-touch">
        <button type="button" onClick={() => setShowFileMenu((v) => !v)} className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 bg-[#217346] hover:bg-[#185A36] text-white font-semibold rounded-t-sm mr-0.5 shrink-0">File</button>
        {(
          [
            { id: 'home', label: 'Home' },
            { id: 'insert', label: 'Insert' },
            { id: 'formulas', label: 'Formulas' },
            { id: 'data', label: 'Data' },
            { id: 'view', label: 'View' },
            { id: 'ai', label: '✨' },
          ] as { id: ExcelRibbonTab; label: string }[]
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
                ? 'border-[#217346] text-[#217346]'
                : 'border-transparent text-[#323130] hover:bg-[#F3F2F1]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* File Backstage Menu */}
      {showFileMenu && (
        <div className="absolute left-2 top-[70px] w-64 bg-white shadow-2xl border border-[#D2D0CE] rounded-md py-1.5 z-50 text-xs">
          <button type="button" onClick={() => { fileInputRef.current?.click(); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-[#F3F2F1] flex items-center space-x-2.5 font-semibold"><Upload className="w-4 h-4 text-[#217346]" /><span>Mở bảng tính (.XLSX, .XLS, .CSV)</span></button>
          <div className="my-1 border-t border-[#E1DFDD]" />
          <div className="px-4 py-1 text-[10px] font-bold uppercase text-slate-400">Xuất / Lưu dưới dạng (Save As)</div>
          <button type="button" onClick={() => { exportExcelToXlsx(title, sheets); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-emerald-50 flex justify-between font-semibold"><span>📗 Microsoft Excel</span><span className="font-mono text-[#217346]">.XLSX</span></button>
          <button type="button" onClick={() => { exportExcelToCsv(title, currentSheet); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-sky-50 flex justify-between font-semibold"><span>📊 Dữ liệu CSV</span><span className="font-mono text-sky-600">.CSV</span></button>
          <button type="button" onClick={() => { exportExcelToJson(title, currentSheet); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-purple-50 flex justify-between font-semibold"><span>🧩 Dữ liệu JSON</span><span className="font-mono text-purple-600">.JSON</span></button>
          <button type="button" onClick={() => { exportExcelToHtml(title, currentSheet); setShowFileMenu(false); }} className="w-full px-4 py-2 text-left hover:bg-amber-50 flex justify-between font-semibold"><span>🌐 Bảng Web</span><span className="font-mono text-amber-600">.HTML</span></button>
        </div>
      )}

      {/* 3. Authentic Excel Ribbon Commands (Collapsible on Mobile) */}
      {(!isMobile || mobileRibbonOpen) && (
      <div className="bg-white border-b border-[#D2D0CE] px-2 sm:px-3 py-1 sm:py-1.5 flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto shrink-0 text-xs scroll-touch">
        {activeTab === 'home' && (
          <>
            <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={() => toggleCellStyle({ bold: true })} className="p-1 rounded hover:bg-[#EDEBE9]" title="Bold"><Bold className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => toggleCellStyle({ italic: true })} className="p-1 rounded hover:bg-[#EDEBE9]" title="Italic"><Italic className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => toggleCellStyle({ underline: true })} className="p-1 rounded hover:bg-[#EDEBE9]" title="Underline"><Underline className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => toggleCellStyle({ border: true })} className="p-1 rounded hover:bg-[#EDEBE9]" title="All Borders"><Grid className="w-3.5 h-3.5" /></button>
                <input type="color" defaultValue="#000000" onChange={(e) => toggleCellStyle({ color: e.target.value })} className="w-5 h-5 border border-[#C8C6C4] cursor-pointer ml-1" title="Font Color" />
                {['#FFFFFF', '#E2EFDA', '#D9E1F2', '#FFF2CC', '#FCE4D6'].map((c) => (
                  <button key={c} type="button" onClick={() => toggleCellStyle({ bg: c })} className="w-4 h-4 rounded-sm border border-[#C8C6C4]" style={{ backgroundColor: c }} title="Fill Color" />
                ))}
              </div>
              <div className="text-[10px] text-center text-[#605E5C] mt-1">Font &amp; Borders</div>
            </div>

            <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={() => toggleCellStyle({ align: 'left' })} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignLeft className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => toggleCellStyle({ align: 'center' })} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignCenter className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => toggleCellStyle({ align: 'right' })} className="p-1 rounded hover:bg-[#EDEBE9]"><AlignRight className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => toggleCellStyle({ wrap: true })} className="px-1.5 py-0.5 rounded hover:bg-[#EDEBE9] text-[11px] font-semibold">Wrap</button>
              </div>
              <div className="text-[10px] text-center text-[#605E5C] mt-1">Alignment</div>
            </div>

            <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
              <div className="flex items-center gap-1">
                {(['general', 'vnd', 'usd', 'percent', 'number'] as const).map((fmt) => (
                  <button key={fmt} type="button" onClick={() => toggleCellStyle({ numFormat: fmt })} className="px-1.5 py-0.5 rounded border border-[#C8C6C4] hover:bg-[#E8F3EC] font-mono text-[11px]">
                    {fmt === 'general' ? 'Gen' : fmt === 'vnd' ? '₫' : fmt === 'usd' ? '$' : fmt === 'percent' ? '%' : ',000'}
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-center text-[#605E5C] mt-1">Number Format</div>
            </div>

            <div className="flex flex-col justify-between pr-3 border-r border-[#E1DFDD]">
              <div className="flex items-center gap-1">
                <button type="button" onClick={insertRowAtSelection} className="px-2 py-0.5 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">+ Hàng</button>
                <button type="button" onClick={deleteRowAtSelection} className="px-2 py-0.5 rounded border border-[#C8C6C4] hover:bg-rose-50 text-rose-600 font-semibold">- Hàng</button>
                <button type="button" onClick={() => setCondHighlightGt((v) => (v === null ? 5000000 : null))} className={`px-2 py-0.5 rounded border font-semibold ${condHighlightGt !== null ? 'bg-amber-100 border-amber-400 text-amber-900' : 'border-[#C8C6C4] hover:bg-[#EDEBE9]'}`}>
                  Conditional (&gt;5M)
                </button>
              </div>
              <div className="text-[10px] text-center text-[#605E5C] mt-1">Cells &amp; Styles</div>
            </div>

            <div className="flex flex-col justify-between">
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => insertFormulaFn('SUM')} className="px-2 py-0.5 rounded bg-[#E8F3EC] hover:bg-[#D5EAD9] text-[#217346] font-black">Σ AutoSum</button>
                <button type="button" onClick={() => setCellValue(selectedCell, '')} className="p-1 rounded hover:bg-rose-50 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              <div className="text-[10px] text-center text-[#605E5C] mt-1">Editing</div>
            </div>
          </>
        )}

        {activeTab === 'insert' && (
          <div className="flex items-center gap-2 py-1">
            <button type="button" onClick={() => setChartType((t) => (t === 'bar' ? 'none' : 'bar'))} className={`px-2.5 py-1.5 rounded font-bold flex items-center space-x-1 border ${chartType === 'bar' ? 'bg-[#E8F3EC] border-[#217346] text-[#217346]' : 'border-[#C8C6C4]'}`}>
              <BarChart3 className="w-3.5 h-3.5" /><span>Biểu đồ Cột (Bar)</span>
            </button>
            <button type="button" onClick={() => setChartType((t) => (t === 'line' ? 'none' : 'line'))} className={`px-2.5 py-1.5 rounded font-bold flex items-center space-x-1 border ${chartType === 'line' ? 'bg-[#E8F3EC] border-[#217346] text-[#217346]' : 'border-[#C8C6C4]'}`}>
              <TrendingUp className="w-3.5 h-3.5" /><span>Biểu đồ Đường (Line)</span>
            </button>
            <button type="button" onClick={() => setChartType((t) => (t === 'pie' ? 'none' : 'pie'))} className={`px-2.5 py-1.5 rounded font-bold flex items-center space-x-1 border ${chartType === 'pie' ? 'bg-[#E8F3EC] border-[#217346] text-[#217346]' : 'border-[#C8C6C4]'}`}>
              <PieChart className="w-3.5 h-3.5" /><span>Biểu đồ Tròn (Pie)</span>
            </button>
            <button type="button" onClick={handleAddSheet} className="px-2.5 py-1.5 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold flex items-center space-x-1"><Plus className="w-3.5 h-3.5" /><span>New Sheet</span></button>
          </div>
        )}

        {activeTab === 'formulas' && (
          <div className="flex flex-wrap items-center gap-1.5 py-1">
            {(['SUM', 'AVERAGE', 'MAX', 'MIN', 'COUNT', 'COUNTA', 'IF', 'TODAY'] as const).map((fn) => (
              <button key={fn} type="button" onClick={() => insertFormulaFn(fn)} className="px-2.5 py-1 rounded border border-[#217346]/40 bg-[#E8F3EC]/60 hover:bg-[#E8F3EC] text-[#217346] font-mono font-bold">
                ={fn}()
              </button>
            ))}
          </div>
        )}

        {activeTab === 'data' && (
          <div className="flex flex-wrap items-center gap-2 py-1">
            <button type="button" onClick={() => sortSelectedColumn(true)} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold flex items-center space-x-1"><ArrowUpDown className="w-3.5 h-3.5 text-[#217346]" /><span>Sắp xếp A→Z</span></button>
            <button type="button" onClick={() => sortSelectedColumn(false)} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold flex items-center space-x-1"><ArrowUpDown className="w-3.5 h-3.5 text-[#217346]" /><span>Sắp xếp Z→A</span></button>
            <div className="flex items-center space-x-1 border border-[#C8C6C4] rounded px-2 py-0.5 bg-white">
              <Filter className="w-3.5 h-3.5 text-[#217346]" />
              <input type="text" value={filterText} onChange={(e) => setFilterText(e.target.value)} placeholder="Lọc dòng theo từ khóa..." className="text-xs focus:outline-none w-36" />
            </div>
            <button type="button" onClick={removeDuplicateRows} className="px-2.5 py-1 rounded border border-[#C8C6C4] hover:bg-[#EDEBE9] font-semibold">🧹 Xóa dòng trùng (Remove Duplicates)</button>
          </div>
        )}

        {activeTab === 'view' && (
          <div className="flex items-center gap-3 py-1">
            <label className="flex items-center space-x-1.5 cursor-pointer font-semibold">
              <input type="checkbox" checked={freezeTopRow} onChange={(e) => setFreezeTopRow(e.target.checked)} />
              <Snowflake className="w-3.5 h-3.5 text-sky-600" />
              <span>Cố định dòng đầu (Freeze Top Row)</span>
            </label>
            <label className="flex items-center space-x-1.5 cursor-pointer font-semibold">
              <input type="checkbox" checked={showGridlines} onChange={(e) => setShowGridlines(e.target.checked)} />
              <span>Đường lưới (Gridlines)</span>
            </label>
            <label className="flex items-center space-x-1.5 cursor-pointer font-semibold">
              <input type="checkbox" checked={showFormulas} onChange={(e) => setShowFormulas(e.target.checked)} />
              <span>Hiện công thức (Show Formulas)</span>
            </label>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="flex-1 flex flex-wrap items-center gap-2 py-1">
            <input type="text" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Nhập nhu cầu tạo bảng Excel (vd: Bảng lương nhân sự, Dự toán chi phí quý 4)..." className="flex-1 min-w-[220px] px-2.5 py-1 rounded border border-[#217346]/40 focus:outline-none focus:border-[#217346]" />
            <button type="button" disabled={aiLoading} onClick={runExcelAi} className="px-3 py-1 rounded bg-[#217346] hover:bg-[#185A36] text-white font-bold flex items-center space-x-1 disabled:opacity-50"><Wand2 className="w-3.5 h-3.5" /><span>{aiLoading ? 'Đang tạo bảng...' : '✨ Tạo Bảng & Công thức'}</span></button>
            {onConvertToPpt && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleConvertExcelToPpt}
                className="px-3 py-1 rounded bg-[#B7472A] hover:bg-[#93371F] text-white font-black flex items-center space-x-1 disabled:opacity-50"
                title="Quét số liệu & KPI trọng tâm trong bảng Excel để tạo bản PowerPoint thuyết trình"
              >
                <span>📙 Quét Excel → PowerPoint</span>
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {/* 4. Name Box & Formula Bar (fx) */}
      <div className="bg-white border-b border-[#D2D0CE] px-2 py-1 flex items-center gap-1.5 shrink-0">
        <div className="w-12 sm:w-16 px-1.5 py-0.5 bg-white border border-[#C8C6C4] rounded-xs text-center font-mono text-xs font-bold shrink-0">{selectedCell}</div>
        <span className="px-1.5 sm:px-2 font-serif italic font-bold text-sm text-[#605E5C] border-r border-[#E1DFDD] shrink-0">fx</span>
        <input type="text" value={rawFormulaValue} onChange={(e) => setCellValue(selectedCell, e.target.value)} placeholder="Nhập giá trị hoặc công thức (=SUM(D2:D5)...)" className="flex-1 min-w-0 px-1.5 py-0.5 text-xs font-mono focus:outline-none" />
      </div>

      {/* Interactive Multi-Type Chart Drawer (Bar / Line / Pie) */}
      {chartType !== 'none' && (
        <div className="bg-white border-b border-[#D2D0CE] p-4 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black text-[#217346]">📊 Biểu đồ {chartType.toUpperCase()} tự động từ dữ liệu bảng tính</span>
            <button type="button" onClick={() => setChartType('none')} className="text-xs text-slate-500 hover:text-rose-600 font-bold">Đóng ✕</button>
          </div>
          {chartBars.length === 0 ? (
            <div className="text-xs text-slate-400">Nhập dữ liệu số ở cột C–G (từ dòng 2) để vẽ biểu đồ.</div>
          ) : chartType === 'bar' ? (
            <div className="space-y-1.5 max-w-2xl">
              {chartBars.map((b, i) => (
                <div key={i} className="flex items-center space-x-2 text-xs">
                  <span className="w-36 truncate font-semibold">{b.label}</span>
                  <div className="flex-1 bg-[#F3F2F1] rounded h-5 overflow-hidden">
                    <div className="h-full transition-all duration-500" style={{ width: `${Math.max(4, (b.value / maxChartVal) * 100)}%`, backgroundColor: pieColors[i % pieColors.length] }} />
                  </div>
                  <span className="w-24 text-right font-mono font-bold text-[#217346]">{b.value.toLocaleString('vi-VN')}</span>
                </div>
              ))}
            </div>
          ) : chartType === 'line' ? (
            <svg viewBox="0 0 520 150" className="w-full max-w-xl h-36 bg-[#FAF9F8] border border-[#E1DFDD] rounded">
              <polyline
                fill="none"
                stroke="#217346"
                strokeWidth="3"
                points={chartBars
                  .map((b, i) => {
                    const x = 30 + (i / Math.max(1, chartBars.length - 1)) * 460;
                    const y = 125 - (b.value / maxChartVal) * 100;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {chartBars.map((b, i) => {
                const x = 30 + (i / Math.max(1, chartBars.length - 1)) * 460;
                const y = 125 - (b.value / maxChartVal) * 100;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r="4.5" fill="#217346" />
                    <text x={x} y="143" fontSize="9" textAnchor="middle" fill="#475569">{b.label.slice(0, 10)}</text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <div className="flex flex-wrap items-center gap-6">
              <svg viewBox="0 0 120 120" className="w-32 h-32">
                {(() => {
                  let acc = 0;
                  return chartBars.map((b, i) => {
                    const frac = b.value / totalChartVal;
                    const dash = frac * 251.2;
                    const offset = -acc * 251.2;
                    acc += frac;
                    return <circle key={i} cx="60" cy="60" r="40" fill="none" stroke={pieColors[i % pieColors.length]} strokeWidth="22" strokeDasharray={`${dash} 251.2`} strokeDashoffset={offset} transform="rotate(-90 60 60)" />;
                  });
                })()}
              </svg>
              <div className="space-y-1 text-xs">
                {chartBars.map((b, i) => (
                  <div key={i} className="flex items-center space-x-2">
                    <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: pieColors[i % pieColors.length] }} />
                    <span className="font-semibold">{b.label}</span>
                    <span className="font-mono text-slate-500">({Math.round((b.value / totalChartVal) * 100)}%)</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Authentic Excel Grid */}
      <div className="office-excel-grid flex-1 overflow-auto bg-white select-text scroll-touch">
        <table className="border-collapse table-fixed text-xs" style={{ fontSize: `${Math.round(12 * (zoom / 100))}px` }}>
          <thead className="sticky top-0 z-20">
            <tr>
              <th className="w-9 sm:w-10 sticky left-0 z-30 border border-[#D4D4D4] bg-[#F3F2F1] text-[#605E5C] font-semibold py-1">◢</th>
              {Array.from({ length: COLS }).map((_, c) => {
                const activeCol = selectedPos.col === c;
                return (
                  <th key={c} className={`w-20 sm:w-28 border border-[#D4D4D4] py-1 font-semibold ${activeCol ? 'bg-[#E8F3EC] text-[#217346] border-b-2 border-b-[#217346]' : 'bg-[#F3F2F1] text-[#323130]'}`}>
                    {colIndexToLetter(c)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: ROWS }).map((_, r) => {
              const rowNum = r + 1;
              if (filterText.trim() && rowNum > 1) {
                const q = filterText.trim().toLowerCase();
                const rowMatches = Array.from({ length: COLS }).some((__, c) =>
                  (currentSheet.cells[`${colIndexToLetter(c)}${rowNum}`] || '').toLowerCase().includes(q)
                );
                if (!rowMatches) return null;
              }
              const activeRow = selectedPos.row === r;
              const isFrozenHeader = freezeTopRow && rowNum === 1;
              return (
                <tr key={r} className={isFrozenHeader ? 'sticky top-[26px] z-10 shadow-sm' : ''}>
                  <td className={`sticky left-0 z-10 border border-[#D4D4D4] text-center font-semibold select-none ${activeRow ? 'bg-[#E8F3EC] text-[#217346] border-r-2 border-r-[#217346]' : 'bg-[#F3F2F1] text-[#605E5C]'}`}>
                    {rowNum}
                  </td>
                  {Array.from({ length: COLS }).map((__, c) => {
                    const ref = `${colIndexToLetter(c)}${rowNum}`;
                    const raw = currentSheet.cells[ref] || '';
                    const isSelected = selectedCell === ref;
                    const evalVal = evaluateExcelFormula(raw, currentSheet.cells);
                    const style = currentSheet.styles?.[ref];
                    const shown = isSelected || showFormulas ? raw : formatCellDisplay(evalVal, style);
                    const condHit = condHighlightGt !== null && Number.isFinite(parseFloat(evalVal)) && parseFloat(evalVal) > condHighlightGt;

                    return (
                      <td
                        key={ref}
                        onClick={() => setSelectedCell(ref)}
                        className={`p-0 ${showGridlines ? 'border border-[#E1DFDD]' : ''} ${style?.border ? 'border-slate-500' : ''} ${isSelected ? 'ring-2 ring-[#217346] z-10 relative' : ''}`}
                        style={{ backgroundColor: condHit ? '#FEF3C7' : style?.bg || (isFrozenHeader ? '#FFFFFF' : undefined) }}
                      >
                        <input
                          type="text"
                          value={shown}
                          onFocus={() => setSelectedCell(ref)}
                          onChange={(e) => setCellValue(ref, e.target.value)}
                          style={{ color: style?.color || undefined }}
                          className={`w-full h-8 sm:h-7 px-1.5 bg-transparent focus:outline-none ${style?.bold ? 'font-bold' : ''} ${style?.italic ? 'italic' : ''} ${style?.underline ? 'underline' : ''} ${
                            style?.align === 'center' ? 'text-center' : style?.align === 'right' ? 'text-right' : 'text-left'
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 6. Sheet Tabs (double-click to rename!) + Live Excel Status Bar */}
      <div className="bg-[#F3F2F1] border-t border-[#D2D0CE] px-2 py-0.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center space-x-1 overflow-x-auto">
          {sheets.map((sh, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveSheetIdx(idx)}
              onDoubleClick={() => handleRenameSheet(idx)}
              title="Nhấp đúp để đổi tên Sheet"
              className={`px-3 py-1 text-xs font-semibold border-b-2 transition ${
                idx === activeSheetIdx ? 'bg-white text-[#217346] border-[#217346] font-bold' : 'text-[#605E5C] border-transparent hover:bg-[#E1DFDD]'
              }`}
            >
              {sh.name}
            </button>
          ))}
          <button type="button" onClick={handleAddSheet} className="p-1 rounded-full hover:bg-[#E1DFDD] text-[#605E5C]" title="New Sheet"><Plus className="w-3.5 h-3.5" /></button>
        </div>

        <div className="flex items-center space-x-3 text-[11px] text-[#605E5C] shrink-0">
          <span className="hidden md:inline">Average: <strong>{Math.round(liveStats.avg).toLocaleString('vi-VN')}</strong></span>
          <span className="hidden sm:inline">Count: <strong>{liveStats.count}</strong></span>
          <span>Sum: <strong>{Math.round(liveStats.sum).toLocaleString('vi-VN')}</strong></span>
          <div className="flex items-center space-x-1">
            <button type="button" onClick={() => setZoom((z) => Math.max(70, z - 10))}><ZoomOut className="w-3.5 h-3.5" /></button>
            <span className="w-8 text-right font-mono">{zoom}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(130, z + 10))}><ZoomIn className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>
    </div>
  );
};
