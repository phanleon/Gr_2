/**
 * Comprehensive Office Import & Export Engine
 * Supports ALL major Office formats natively in browser/Electron/Mobile:
 * - Word: .docx (OpenXML via `docx`), .pdf (clean print PDF), .html, .md, .txt + Import .docx/.txt/.md/.html
 * - Excel: .xlsx (real multi-sheet workbook via `xlsx`), .csv, .json, .html + Import .xlsx/.xls/.csv
 * - PowerPoint: .pptx (real slide deck via `pptxgenjs`), .pdf (handout), .html (interactive web deck!)
 */

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
} from 'docx';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import mammoth from 'mammoth';

export interface SlideShape {
  id: string;
  kind: 'rect' | 'circle' | 'callout';
  text: string;
  color: string;
}

export interface OfficeSlide {
  id: string;
  layout: 'title' | 'content' | 'two_column' | 'quote';
  title: string;
  subtitle: string;
  bullets: string[];
  notes: string;
  imageUrl?: string;
  customBg?: string;
  shapes?: SlideShape[];
  tableRows?: string[][];
}

export interface PptTheme {
  id: string;
  name: string;
  bgHex: string;
  accentHex: string;
  textHex: string;
  subHex: string;
  cssBg: string;
}

export const PPT_THEMES: PptTheme[] = [
  {
    id: 'midnight_pro',
    name: 'Midnight Executive',
    bgHex: '0F172A',
    accentHex: '6366F1',
    textHex: 'F8FAFC',
    subHex: 'CBD5E1',
    cssBg: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #312e81 100%)',
  },
  {
    id: 'corporate_blue',
    name: 'Corporate Ocean',
    bgHex: 'FFFFFF',
    accentHex: '0284C7',
    textHex: '0F172A',
    subHex: '475569',
    cssBg: 'linear-gradient(135deg, #ffffff 0%, #f0f9ff 65%, #e0f2fe 100%)',
  },
  {
    id: 'emerald_growth',
    name: 'Emerald Growth',
    bgHex: '064E3B',
    accentHex: '34D399',
    textHex: 'ECFDF5',
    subHex: 'A7F3D0',
    cssBg: 'linear-gradient(135deg, #022c22 0%, #064e3b 55%, #065f46 100%)',
  },
  {
    id: 'royal_violet',
    name: 'Royal AI Violet',
    bgHex: '2E1065',
    accentHex: 'EC4899',
    textHex: 'FAF5FF',
    subHex: 'E9D5FF',
    cssBg: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 55%, #831843 100%)',
  },
  {
    id: 'warm_gold',
    name: 'Luxury Gold',
    bgHex: 'FFFBEB',
    accentHex: 'D97706',
    textHex: '451A03',
    subHex: '78350F',
    cssBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 65%, #fde68a 100%)',
  },
  {
    id: 'minimal_slate',
    name: 'Minimalist Clean',
    bgHex: 'F8FAFC',
    accentHex: '1E293B',
    textHex: '0F172A',
    subHex: '64748B',
    cssBg: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
  },
];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

function safeFileName(name: string, ext: string): string {
  const cleaned = (name || 'document')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim()
    .slice(0, 80);
  return `${cleaned || 'document'}.${ext}`;
}

// ==================== WORD EXPORTERS & IMPORTER ====================

export async function exportWordToDocx(title: string, htmlContent: string) {
  const container = document.createElement('div');
  container.innerHTML = htmlContent || '<p></p>';

  const children: (Paragraph | Table)[] = [];

  const parseAlignment = (el: HTMLElement) => {
    const ta = el.style?.textAlign;
    if (ta === 'center') return AlignmentType.CENTER;
    if (ta === 'right') return AlignmentType.RIGHT;
    if (ta === 'justify') return AlignmentType.JUSTIFIED;
    return AlignmentType.LEFT;
  };

  const extractRuns = (node: Node, bold = false, italics = false, underline = false): TextRun[] => {
    const runs: TextRun[] = [];
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent || '';
        if (text) {
          runs.push(
            new TextRun({
              text,
              bold,
              italics,
              underline: underline ? {} : undefined,
              font: 'Calibri',
              size: 24,
            })
          );
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();
        if (tag === 'br') {
          runs.push(new TextRun({ break: 1 }));
        } else {
          runs.push(
            ...extractRuns(
              el,
              bold || tag === 'strong' || tag === 'b',
              italics || tag === 'em' || tag === 'i',
              underline || tag === 'u'
            )
          );
        }
      }
    });
    return runs;
  };

  const walkBlock = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').trim();
      if (txt) {
        children.push(new Paragraph({ children: [new TextRun({ text: txt, font: 'Calibri', size: 24 })] }));
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const level =
        tag === 'h1'
          ? HeadingLevel.HEADING_1
          : tag === 'h2'
          ? HeadingLevel.HEADING_2
          : HeadingLevel.HEADING_3;
      children.push(
        new Paragraph({
          text: el.textContent || '',
          heading: level,
          alignment: parseAlignment(el),
          spacing: { before: 200, after: 120 },
        })
      );
    } else if (tag === 'ul' || tag === 'ol') {
      el.querySelectorAll(':scope > li').forEach((li) => {
        children.push(
          new Paragraph({
            children: extractRuns(li),
            bullet: { level: 0 },
            spacing: { after: 80 },
          })
        );
      });
    } else if (tag === 'table') {
      const rows: TableRow[] = [];
      el.querySelectorAll('tr').forEach((tr) => {
        const cells: TableCell[] = [];
        tr.querySelectorAll('th, td').forEach((cell) => {
          const isHeader = cell.tagName.toLowerCase() === 'th';
          cells.push(
            new TableCell({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: cell.textContent || '',
                      bold: isHeader,
                      font: 'Calibri',
                      size: 22,
                    }),
                  ],
                }),
              ],
            })
          );
        });
        if (cells.length > 0) rows.push(new TableRow({ children: cells }));
      });
      if (rows.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows,
          })
        );
      }
    } else if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
      const runs = extractRuns(el);
      if (runs.length > 0) {
        children.push(
          new Paragraph({
            children: runs,
            alignment: parseAlignment(el),
            spacing: { after: 120 },
          })
        );
      }
    } else {
      el.childNodes.forEach(walkBlock);
    }
  };

  container.childNodes.forEach(walkBlock);
  if (children.length === 0) {
    children.push(new Paragraph({ text: title }));
  }

  const doc = new Document({
    creator: 'Secure Workspace Office AI',
    title,
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, safeFileName(title, 'docx'));
}

export function exportWordToHtml(title: string, htmlContent: string) {
  const fullHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Calibri,Arial,sans-serif;max-width:820px;margin:40px auto;line-height:1.65;color:#111827;padding:0 24px;}table{border-collapse:collapse;width:100%;margin:16px 0;}th,td{border:1px solid #cbd5e1;padding:8px 12px;text-align:left;}th{background:#f1f5f9;}</style></head><body>${htmlContent}</body></html>`;
  triggerDownload(new Blob([fullHtml], { type: 'text/html;charset=utf-8' }), safeFileName(title, 'html'));
}

export function exportWordToMarkdown(title: string, htmlContent: string) {
  const md = htmlContent
    .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<(?:strong|b)[^>]*>(.*?)<\/(?:strong|b)>/gi, '**$1**')
    .replace(/<(?:em|i)[^>]*>(.*?)<\/(?:em|i)>/gi, '*$1*')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), safeFileName(title, 'md'));
}

export function exportWordToTxt(title: string, htmlContent: string) {
  const div = document.createElement('div');
  div.innerHTML = htmlContent;
  const txt = (div.innerText || div.textContent || '').trim();
  triggerDownload(new Blob([txt], { type: 'text/plain;charset=utf-8' }), safeFileName(title, 'txt'));
}

export function exportWordToRtf(title: string, htmlContent: string) {
  const div = document.createElement('div');
  div.innerHTML = htmlContent;
  const plain = (div.innerText || div.textContent || '').trim();
  // Encode Unicode characters into RTF \uN? escapes so Vietnamese displays cleanly in Word/WordPad
  let rtfBody = '';
  for (let i = 0; i < plain.length; i++) {
    const ch = plain[i];
    const code = plain.charCodeAt(i);
    if (ch === '\\' || ch === '{' || ch === '}') rtfBody += '\\' + ch;
    else if (ch === '\n') rtfBody += '\\par\n';
    else if (code > 127) rtfBody += `\\u${code > 32767 ? code - 65536 : code}?`;
    else rtfBody += ch;
  }
  const rtf = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\fs24 ${rtfBody}}`;
  triggerDownload(new Blob([rtf], { type: 'application/rtf' }), safeFileName(title, 'rtf'));
}

export function exportHtmlToPdfPrint(title: string, bodyHtml: string, landscape = false) {
  const win = window.open('', '_blank', 'width=960,height=780');
  if (!win) {
    window.print();
    return;
  }
  win.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${title}</title>
    <style>
      @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 16mm; }
      body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; line-height: 1.6; }
      table { border-collapse: collapse; width: 100%; margin: 12px 0; }
      th, td { border: 1px solid #cbd5e1; padding: 7px 10px; font-size: 13px; }
      th { background: #f1f5f9; }
      .slide-page { page-break-after: always; border: 1px solid #e2e8f0; border-radius: 12px; padding: 36px; min-height: 460px; margin-bottom: 24px; }
    </style>
  </head><body>${bodyHtml}</body></html>`);
  win.document.close();
  setTimeout(() => {
    win.focus();
    win.print();
  }, 350);
}

export async function importWordFile(file: File): Promise<{ title: string; html: string }> {
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    return { title: baseName, html: result.value || '<p></p>' };
  }
  const text = await file.text();
  if (ext === 'html' || ext === 'htm') {
    return { title: baseName, html: text };
  }
  const html = text
    .split('\n')
    .map((line) => `<p>${line.replace(/</g, '&lt;').replace(/>/g, '&gt;') || '&nbsp;'}</p>`)
    .join('');
  return { title: baseName, html };
}

// ==================== EXCEL EXPORTERS & IMPORTER ====================

export interface ExcelCellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  bg?: string;
  color?: string;
  border?: boolean;
  wrap?: boolean;
  align?: 'left' | 'center' | 'right';
  numFormat?: 'general' | 'vnd' | 'usd' | 'percent' | 'number';
}

export interface ExcelSheetData {
  name: string;
  cells: Record<string, string>; // key like "A1" -> raw value or "=SUM(A1:A5)"
  styles?: Record<string, ExcelCellStyle>;
}

export function colIndexToLetter(col: number): string {
  let letter = '';
  let n = col + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

export function parseCellRef(ref: string): { col: number; row: number } | null {
  const m = ref.toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  let col = 0;
  for (let i = 0; i < m[1].length; i++) {
    col = col * 26 + (m[1].charCodeAt(i) - 64);
  }
  return { col: col - 1, row: parseInt(m[2], 10) - 1 };
}

export function evaluateExcelFormula(
  rawValue: string,
  cells: Record<string, string>,
  depth = 0
): string {
  if (!rawValue || !rawValue.startsWith('=')) return rawValue || '';
  if (depth > 8) return '#CYCLE!';

  try {
    let expr = rawValue.slice(1).trim();

    const getNumeric = (ref: string): number => {
      const val = evaluateExcelFormula(cells[ref.toUpperCase()] || '', cells, depth + 1);
      const num = parseFloat(String(val).replace(/,/g, ''));
      return Number.isFinite(num) ? num : 0;
    };

    const expandRange = (startRef: string, endRef: string): number[] => {
      const s = parseCellRef(startRef);
      const e = parseCellRef(endRef);
      if (!s || !e) return [];
      const nums: number[] = [];
      for (let r = Math.min(s.row, e.row); r <= Math.max(s.row, e.row); r++) {
        for (let c = Math.min(s.col, e.col); c <= Math.max(s.col, e.col); c++) {
          const key = `${colIndexToLetter(c)}${r + 1}`;
          const raw = cells[key];
          if (raw !== undefined && raw !== '') {
            const val = evaluateExcelFormula(raw, cells, depth + 1);
            const num = parseFloat(String(val).replace(/,/g, ''));
            if (Number.isFinite(num)) nums.push(num);
          }
        }
      }
      return nums;
    };

    // Handle TODAY() & NOW()
    if (/^TODAY\(\)$/i.test(expr)) return new Date().toLocaleDateString('vi-VN');
    if (/^NOW\(\)$/i.test(expr)) return new Date().toLocaleString('vi-VN');

    // Handle UPPER(A1), LOWER(A1), LEN(A1)
    const strFn = expr.match(/^(UPPER|LOWER|LEN)\s*\(\s*([A-Z]+\d+)\s*\)$/i);
    if (strFn) {
      const txt = evaluateExcelFormula(cells[strFn[2].toUpperCase()] || '', cells, depth + 1);
      const fn = strFn[1].toUpperCase();
      if (fn === 'UPPER') return txt.toUpperCase();
      if (fn === 'LOWER') return txt.toLowerCase();
      if (fn === 'LEN') return String(txt.length);
    }

    // Handle IF(cond, trueVal, falseVal)
    const ifMatch = expr.match(/^IF\s*\(\s*([^,]+)\s*,\s*([^,]+)\s*,\s*([^)]+)\s*\)$/i);
    if (ifMatch) {
      const condExpr = ifMatch[1].replace(/\b([A-Z]+\d+)\b/gi, (_m, ref: string) => String(getNumeric(ref)));
      const passed = Boolean(Function(`"use strict"; return (${condExpr});`)());
      const branch = (passed ? ifMatch[2] : ifMatch[3]).trim().replace(/^["']|["']$/g, '');
      return branch;
    }

    // Handle SUM, AVERAGE, AVG, MIN, MAX, COUNT, COUNTA over ranges
    expr = expr.replace(
      /\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT|COUNTA)\s*\(\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*\)/gi,
      (_m, fn: string, a: string, b: string) => {
        const f = fn.toUpperCase();
        if (f === 'COUNTA') {
          const s = parseCellRef(a);
          const e = parseCellRef(b);
          if (!s || !e) return '0';
          let cnt = 0;
          for (let r = Math.min(s.row, e.row); r <= Math.max(s.row, e.row); r++) {
            for (let c = Math.min(s.col, e.col); c <= Math.max(s.col, e.col); c++) {
              if (cells[`${colIndexToLetter(c)}${r + 1}`]) cnt++;
            }
          }
          return String(cnt);
        }
        const vals = expandRange(a, b);
        if (f === 'SUM') return String(vals.reduce((acc, v) => acc + v, 0));
        if (f === 'AVERAGE' || f === 'AVG') return String(vals.length ? vals.reduce((acc, v) => acc + v, 0) / vals.length : 0);
        if (f === 'MIN') return String(vals.length ? Math.min(...vals) : 0);
        if (f === 'MAX') return String(vals.length ? Math.max(...vals) : 0);
        if (f === 'COUNT') return String(vals.length);
        return '0';
      }
    );

    // Handle ABS, SQRT, ROUND, POWER
    expr = expr
      .replace(/\bABS\s*\(/gi, 'Math.abs(')
      .replace(/\bSQRT\s*\(/gi, 'Math.sqrt(')
      .replace(/\bROUND\s*\(/gi, 'Math.round(')
      .replace(/\bPOWER\s*\(/gi, 'Math.pow(');

    // Replace individual cell references like A1, B12
    expr = expr.replace(/\b([A-Z]+\d+)\b/gi, (_m, ref: string) => String(getNumeric(ref)));

    if (!/^[\d\s+\-*/().,<>!=?:Mathabspowqrund]+$/.test(expr)) {
      return '#ERR!';
    }
    const result = Function(`"use strict"; return (${expr});`)();
    if (typeof result === 'number' && Number.isFinite(result)) {
      return Number.isInteger(result) ? String(result) : result.toFixed(2);
    }
    return String(result ?? '');
  } catch {
    return '#ERR!';
  }
}

function sheetToAoA(sheet: ExcelSheetData, maxRows = 30, maxCols = 14, evaluated = false): any[][] {
  let highestR = 0;
  let highestC = 0;
  Object.keys(sheet.cells).forEach((k) => {
    if (!sheet.cells[k]) return;
    const pos = parseCellRef(k);
    if (pos) {
      if (pos.row > highestR) highestR = pos.row;
      if (pos.col > highestC) highestC = pos.col;
    }
  });
  const rows = Math.min(maxRows, Math.max(highestR + 1, 1));
  const cols = Math.min(maxCols, Math.max(highestC + 1, 1));
  const aoa: any[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowArr: any[] = [];
    for (let c = 0; c < cols; c++) {
      const key = `${colIndexToLetter(c)}${r + 1}`;
      const raw = sheet.cells[key] || '';
      const val = evaluated ? evaluateExcelFormula(raw, sheet.cells) : raw;
      const num = val && !val.startsWith('=') && /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
      rowArr.push(num);
    }
    aoa.push(rowArr);
  }
  return aoa;
}

export function exportExcelToXlsx(title: string, sheets: ExcelSheetData[]) {
  const wb = XLSX.utils.book_new();
  sheets.forEach((sh, idx) => {
    const aoa = sheetToAoA(sh, 50, 20, false);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Convert formula strings ("=SUM(...)") into real Excel formula cells!
    Object.keys(sh.cells).forEach((ref) => {
      const raw = sh.cells[ref];
      if (raw && raw.startsWith('=')) {
        const evalVal = evaluateExcelFormula(raw, sh.cells);
        ws[ref.toUpperCase()] = {
          t: 'n',
          f: raw.slice(1),
          v: parseFloat(evalVal) || 0,
        };
      }
    });
    XLSX.utils.book_append_sheet(wb, ws, (sh.name || `Sheet${idx + 1}`).slice(0, 31));
  });
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    safeFileName(title, 'xlsx')
  );
}

export function exportExcelToCsv(title: string, sheet: ExcelSheetData) {
  const aoa = sheetToAoA(sheet, 50, 20, true);
  const csv = aoa
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell ?? '');
          return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    )
    .join('\n');
  triggerDownload(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), safeFileName(title, 'csv'));
}

export function exportExcelToJson(title: string, sheet: ExcelSheetData) {
  const aoa = sheetToAoA(sheet, 50, 20, true);
  const headers = (aoa[0] || []).map((h, i) => String(h || `Col_${i + 1}`));
  const records = aoa.slice(1).map((row) => {
    const obj: Record<string, any> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  });
  triggerDownload(
    new Blob([JSON.stringify(records, null, 2)], { type: 'application/json;charset=utf-8' }),
    safeFileName(title, 'json')
  );
}

export function exportExcelToHtml(title: string, sheet: ExcelSheetData) {
  const aoa = sheetToAoA(sheet, 50, 20, true);
  const tableRows = aoa
    .map(
      (row, rIdx) =>
        `<tr>${row
          .map((c) => (rIdx === 0 ? `<th>${c ?? ''}</th>` : `<td>${c ?? ''}</td>`))
          .join('')}</tr>`
    )
    .join('');
  exportWordToHtml(title, `<h1>${title}</h1><table>${tableRows}</table>`);
}

export async function importExcelFile(file: File): Promise<{ title: string; sheets: ExcelSheetData[] }> {
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data, { type: 'array' });
  const sheets: ExcelSheetData[] = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
    const cells: Record<string, string> = {};
    aoa.slice(0, 45).forEach((row, r) => {
      (row || []).slice(0, 16).forEach((val, c) => {
        if (val !== undefined && val !== null && val !== '') {
          cells[`${colIndexToLetter(c)}${r + 1}`] = String(val);
        }
      });
    });
    return { name, cells };
  });
  return { title: baseName, sheets: sheets.length > 0 ? sheets : [{ name: 'Sheet1', cells: {} }] };
}

// ==================== POWERPOINT EXPORTERS ====================

export async function exportPptToPptx(title: string, slides: OfficeSlide[], theme: PptTheme) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'Secure Workspace Office AI';
  pptx.title = title;

  slides.forEach((sl, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: theme.bgHex };

    // Top accent bar
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.12,
      fill: { color: theme.accentHex },
    });

    if (sl.layout === 'title' || sl.layout === 'quote') {
      slide.addText(sl.title || `Slide ${idx + 1}`, {
        x: 0.8,
        y: 1.7,
        w: 8.4,
        h: 1.5,
        fontSize: 34,
        bold: true,
        color: theme.textHex,
        align: 'center',
        fontFace: 'Calibri',
      });
      if (sl.subtitle) {
        slide.addText(sl.subtitle, {
          x: 1.0,
          y: 3.3,
          w: 8.0,
          h: 0.9,
          fontSize: 18,
          color: theme.subHex,
          align: 'center',
          fontFace: 'Calibri',
        });
      }
      if (sl.bullets.length > 0) {
        slide.addText(sl.bullets.join('  •  '), {
          x: 1.0,
          y: 4.4,
          w: 8.0,
          h: 0.6,
          fontSize: 14,
          color: theme.accentHex,
          align: 'center',
          fontFace: 'Calibri',
        });
      }
    } else if (sl.layout === 'two_column') {
      slide.addText(sl.title || `Slide ${idx + 1}`, {
        x: 0.6,
        y: 0.4,
        w: 8.8,
        h: 0.8,
        fontSize: 26,
        bold: true,
        color: theme.textHex,
        fontFace: 'Calibri',
      });
      if (sl.subtitle) {
        slide.addText(sl.subtitle, {
          x: 0.6,
          y: 1.15,
          w: 8.8,
          h: 0.45,
          fontSize: 14,
          color: theme.accentHex,
          fontFace: 'Calibri',
        });
      }
      const mid = Math.ceil(sl.bullets.length / 2);
      const left = sl.bullets.slice(0, mid);
      const right = sl.bullets.slice(mid);
      if (left.length > 0) {
        slide.addText(
          left.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          { x: 0.6, y: 1.8, w: 4.2, h: 3.2, fontSize: 16, color: theme.textHex, valign: 'top', fontFace: 'Calibri' }
        );
      }
      if (right.length > 0) {
        slide.addText(
          right.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          { x: 5.2, y: 1.8, w: 4.2, h: 3.2, fontSize: 16, color: theme.textHex, valign: 'top', fontFace: 'Calibri' }
        );
      }
    } else {
      slide.addText(sl.title || `Slide ${idx + 1}`, {
        x: 0.6,
        y: 0.4,
        w: 8.8,
        h: 0.8,
        fontSize: 26,
        bold: true,
        color: theme.textHex,
        fontFace: 'Calibri',
      });
      if (sl.subtitle) {
        slide.addText(sl.subtitle, {
          x: 0.6,
          y: 1.15,
          w: 8.8,
          h: 0.45,
          fontSize: 14,
          color: theme.accentHex,
          fontFace: 'Calibri',
        });
      }
      if (sl.bullets.length > 0) {
        slide.addText(
          sl.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          { x: 0.7, y: 1.8, w: 8.6, h: 3.3, fontSize: 18, color: theme.textHex, valign: 'top', fontFace: 'Calibri' }
        );
      }
    }

    // Slide footer number
    slide.addText(`${idx + 1} / ${slides.length}`, {
      x: 8.6,
      y: 5.15,
      w: 1.0,
      h: 0.3,
      fontSize: 10,
      color: theme.subHex,
      align: 'right',
    });

    if (sl.notes) {
      slide.addNotes(sl.notes);
    }
  });

  await pptx.writeFile({ fileName: safeFileName(title, 'pptx') });
}

export function exportPptToHtmlDeck(title: string, slides: OfficeSlide[], theme: PptTheme) {
  const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${title}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;font-family:'Segoe UI',Arial,sans-serif;}
  body{background:#020617;color:#${theme.textHex};display:flex;align-items:center;justify-content:center;height:100vh;overflow:hidden;}
  .slide{display:none;width:92vw;max-width:1100px;aspect-ratio:16/9;background:${theme.cssBg};border-radius:20px;padding:56px;box-shadow:0 24px 60px rgba(0,0,0,.6);position:relative;flex-direction:column;justify-content:center;}
  .slide.active{display:flex;}
  h1{font-size:44px;margin-bottom:16px;} h2{font-size:22px;color:#${theme.subHex};margin-bottom:24px;}
  ul{margin-left:28px;font-size:22px;line-height:1.7;} li{margin-bottom:10px;}
  .nav{position:fixed;bottom:20px;display:flex;gap:12px;}
  button{padding:10px 20px;border-radius:10px;border:none;background:#${theme.accentHex};color:#fff;font-weight:700;cursor:pointer;}
</style></head><body>
${slides
  .map(
    (s, i) =>
      `<section class="slide ${i === 0 ? 'active' : ''}"><h1>${s.title}</h1>${
        s.subtitle ? `<h2>${s.subtitle}</h2>` : ''
      }${s.bullets.length ? `<ul>${s.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>` : ''}</section>`
  )
  .join('')}
<div class="nav"><button onclick="go(-1)">◀ Trước</button><button onclick="go(1)">Tiếp ▶</button></div>
<script>let i=0,els=[...document.querySelectorAll('.slide')];function go(d){els[i].classList.remove('active');i=(i+d+els.length)%els.length;els[i].classList.add('active');}document.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')go(1);if(e.key==='ArrowLeft')go(-1);});</script>
</body></html>`;
  triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), safeFileName(title, 'html'));
}

export function exportPptToPdf(title: string, slides: OfficeSlide[], theme: PptTheme) {
  const html = slides
    .map(
      (s, i) => `
      <div class="slide-page" style="background:${theme.cssBg};color:#${theme.textHex}">
        <div style="font-size:12px;opacity:.7;margin-bottom:12px">Slide ${i + 1} / ${slides.length}</div>
        <h1 style="font-size:28px;margin-bottom:10px">${s.title}</h1>
        ${s.subtitle ? `<p style="font-size:16px;color:#${theme.subHex};margin-bottom:18px">${s.subtitle}</p>` : ''}
        ${
          s.bullets.length
            ? `<ul style="font-size:16px;line-height:1.7">${s.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>`
            : ''
        }
        ${s.notes ? `<div style="margin-top:24px;font-size:12px;opacity:.75;border-top:1px dashed rgba(148,163,184,.4);padding-top:8px">Ghi chú: ${s.notes}</div>` : ''}
      </div>`
    )
    .join('');
  exportHtmlToPdfPrint(title, html, true);
}
