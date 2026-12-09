export interface SpellIssue {
  word: string;
  suggestion: string;
  reason: string;
}

/**
 * Common Vietnamese typo / missing-diacritic / telex-mistake dictionary
 */
const COMMON_VI_TYPOS: Record<string, string> = {
  // Missing diacritics & common typing mistakes
  duoc: 'được',
  dược: 'được',
  đươc: 'được',
  khong: 'không',
  kô: 'không',
  ko: 'không',
  nguoi: 'người',
  ngươi: 'người',
  truong: 'trường',
  trương: 'trường',
  cong: 'công',
  viec: 'việc',
  viêc: 'việc',
  nhan: 'nhân',
  vien: 'viên',
  thong: 'thông',
  bao: 'báo',
  cao: 'cáo',
  ke: 'kế',
  hoach: 'hoạch',
  hoạh: 'hoạch',
  chinh: 'chính',
  chínhh: 'chính',
  ta: 'tả',
  loi: 'lỗi',
  lôi: 'lỗi',
  saii: 'sai',
  du: 'dự',
  an: 'án',
  quan: 'quản',
  ly: 'lý',
  he: 'hệ',
  thốngg: 'thống',
  phat: 'phát',
  trien: 'triển',
  triên: 'triển',
  tai: 'tài',
  lieu: 'liệu',
  liêu: 'liệu',
  lam: 'làm',
  ngay: 'ngày',
  thang: 'tháng',
  nam: 'năm',
  phong: 'phòng',
  ban: 'ban',
  giam: 'giám',
  doc: 'đốc',
  đôc: 'đốc',
  truởng: 'trưởng',
  nhiem: 'nhiệm',
  nhiêm: 'nhiệm',
  vu: 'vụ',
  hoan: 'hoàn',
  thanh: 'thành',
  thànhh: 'thành',
  chuong: 'chương',
  trinh: 'trình',
  trìnhh: 'trình',
  ket: 'kết',
  qua: 'quả',
  thuc: 'thực',
  hien: 'hiện',
  hiên: 'hiện',
  nghien: 'nghiên',
  cuu: 'cứu',
  cưu: 'cứu',
  de: 'đề',
  xuat: 'xuất',
  xuât: 'xuất',
  phe: 'phê',
  duyet: 'duyệt',
  duyêt: 'duyệt',
  kien: 'kiến',
  nghi: 'nghị',
  thoi: 'thời',
  gian: 'gian',
  dia: 'địa',
  diem: 'điểm',
  điêm: 'điểm',
  noi: 'nội',
  dung: 'dung',
  chi: 'chi',
  tiet: 'tiết',
  tiêt: 'tiết',
  tong: 'tổng',
  hop: 'hợp',
  hơp: 'hợp',
  họpp: 'họp',
  gui: 'gửi',
  gưi: 'gửi',
  cam: 'cảm',
  on: 'ơn',
  tran: 'trân',
  trong: 'trọng',
  kinh: 'kính',
  chao: 'chào',
  chào: 'chào',
  // Common Vietnamese spelling confusions
  'suất sắc': 'xuất sắc',
  'xát nhập': 'sáp nhập',
  'sát nhập': 'sáp nhập',
  'chẩn đoán': 'chẩn đoán',
  'chuẩn đoán': 'chẩn đoán',
  'dành dụm': 'dành dụm',
  'giành dụm': 'dành dụm',
  'sử lý': 'xử lý',
  'xử lí': 'xử lý',
  'bỗ sung': 'bổ sung',
  'bổ xung': 'bổ sung',
  'chỉnh sữa': 'chỉnh sửa',
  'sữa chữa': 'sửa chữa',
  'hổ trợ': 'hỗ trợ',
  'hổ chợ': 'hỗ trợ',
  'kỹ năng': 'kỹ năng',
  'nghành': 'ngành',
  'ngàng': 'ngành',
  'tuy nhiên': 'tuy nhiên',
  'mặc dù': 'mặc dù',
  'mặt dù': 'mặc dù',
  'dữ liệu': 'dữ liệu',
  'dử liệu': 'dữ liệu',
  'nhân sự': 'nhân sự',
  'kế toán': 'kế toán',
  'công nghệ': 'công nghệ',
  'nguyên nhân': 'nguyên nhân',
  'vấn đê': 'vấn đề',
  'giải phap': 'giải pháp',
  'trách nhiêm': 'trách nhiệm',
  'tiến đọ': 'tiến độ',
  'chất luợng': 'chất lượng',
  'hiệu qua': 'hiệu quả',
  'đảm bao': 'đảm bảo',
  'bảo mât': 'bảo mật',
  'an toan': 'an toàn',
  'chính xac': 'chính xác',
  'chuyên nghiêp': 'chuyên nghiệp',
  'thiết kê': 'thiết kế',
  'sản phâm': 'sản phẩm',
  'khách hang': 'khách hàng',
  'doanh nghiêp': 'doanh nghiệp',
  'thương hiêu': 'thương hiệu',
  'điện thoai': 'điện thoại',
  'máy tinh': 'máy tính',
  'phần mêm': 'phần mềm',
  'ứng dung': 'ứng dụng',
  'chức nang': 'chức năng',
  'giao diên': 'giao diện',
  'màn hinh': 'màn hình',
  'kết nôi': 'kết nối',
};

// Phrases that are definitely wrong (multi-word)
const PHRASE_TYPOS: Array<[RegExp, string, string]> = [
  [/\bsuất\s+sắc\b/gi, 'xuất sắc', 'Chính tả: "xuất sắc"'],
  [/\b[sx]át\s+nhập\b/gi, 'sáp nhập', 'Chính tả: "sáp nhập"'],
  [/\bchuẩn\s+đoán\b/gi, 'chẩn đoán', 'Chính tả: "chẩn đoán"'],
  [/\bsử\s+lý\b/gi, 'xử lý', 'Chính tả: "xử lý"'],
  [/\bbổ\s+xung\b/gi, 'bổ sung', 'Chính tả: "bổ sung"'],
  [/\bchỉnh\s+sữa\b/gi, 'chỉnh sửa', 'Chính tả: "chỉnh sửa"'],
  [/\bsữa\s+chữa\b/gi, 'sửa chữa', 'Chính tả: "sửa chữa"'],
  [/\bhổ\s+trợ\b/gi, 'hỗ trợ', 'Chính tả: "hỗ trợ"'],
  [/\bmặt\s+dù\b/gi, 'mặc dù', 'Chính tả: "mặc dù"'],
  [/\bdử\s+liệu\b/gi, 'dữ liệu', 'Chính tả: "dữ liệu"'],
  [/\bcong\s+ty\b/gi, 'công ty', 'Thiếu dấu: "công ty"'],
  [/\bbáo\s+cao\b/gi, 'báo cáo', 'Thiếu dấu: "báo cáo"'],
  [/\bkế\s+hoach\b/gi, 'kế hoạch', 'Thiếu dấu: "kế hoạch"'],
  [/\bnhan\s+vien\b/gi, 'nhân viên', 'Thiếu dấu: "nhân viên"'],
  [/\blam\s+viec\b/gi, 'làm việc', 'Thiếu dấu: "làm việc"'],
  [/\bchinh\s+ta\b/gi, 'chính tả', 'Thiếu dấu: "chính tả"'],
  [/\bhe\s+thong\b/gi, 'hệ thống', 'Thiếu dấu: "hệ thống"'],
  [/\btai\s+lieu\b/gi, 'tài liệu', 'Thiếu dấu: "tài liệu"'],
  [/\bquan\s+ly\b/gi, 'quản lý', 'Thiếu dấu: "quản lý"'],
  [/\bdu\s+an\b/gi, 'dự án', 'Thiếu dấu: "dự án"'],
  [/\bphat\s+trien\b/gi, 'phát triển', 'Thiếu dấu: "phát triển"'],
];

// Single-word strict typo lookup (only words that are never valid Vietnamese words as-is)
const STRICT_SINGLE_TYPOS: Record<string, string> = {
  duoc: 'được',
  đươc: 'được',
  khong: 'không',
  kô: 'không',
  ko: 'không',
  nguoi: 'người',
  truong: 'trường',
  viêc: 'việc',
  hoach: 'hoạch',
  trien: 'triển',
  triên: 'triển',
  liêu: 'liệu',
  nhiem: 'nhiệm',
  nhiêm: 'nhiệm',
  trinh: 'trình',
  thuc: 'thực',
  hien: 'hiện',
  hiên: 'hiện',
  nghien: 'nghiên',
  cuu: 'cứu',
  xuat: 'xuất',
  xuât: 'xuất',
  duyet: 'duyệt',
  duyêt: 'duyệt',
  diem: 'điểm',
  điêm: 'điểm',
  tiet: 'tiết',
  tiêt: 'tiết',
  hơp: 'hợp',
  gưi: 'gửi',
  nghành: 'ngành',
  ngàng: 'ngành',
  bỗ: 'bổ',
  đôc: 'đốc',
  truởng: 'trưởng',
  nhiêmj: 'nhiệm',
  chuyênn: 'chuyên',
  nghiêp: 'nghiệp',
  phâm: 'phẩm',
  thoai: 'thoại',
  mêm: 'mềm',
  diên: 'diện',
  nôi: 'nối',
};

function preserveCase(original: string, replacement: string): string {
  if (!original) return replacement;
  if (original === original.toUpperCase() && original !== original.toLowerCase()) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Checks Vietnamese orthographic rules on a single word (e.g., ng+i/e/ê, ngh+a/o/u, c+i/e/ê, telex leftovers).
 */
function checkSingleWordRule(word: string): { suggestion: string; reason: string } | null {
  const lower = word.toLowerCase();
  if (lower.length < 2) return null;

  // 1. Direct typo dictionary
  if (STRICT_SINGLE_TYPOS[lower]) {
    const sug = preserveCase(word, STRICT_SINGLE_TYPOS[lower]);
    if (sug !== word) {
      return { suggestion: sug, reason: `Gợi ý sửa: "${sug}"` };
    }
  }

  // 2. Telex leftover patterns inside Vietnamese words (dd, aa, ee, oo, uw, ow, aw)
  if (/^(dd)[a-zà-ỹ]+$/i.test(lower)) {
    const sug = preserveCase(word, 'đ' + lower.slice(2));
    return { suggestion: sug, reason: `Lỗi gõ Telex: "${sug}"` };
  }
  if (/[a-zà-ỹ]*(uw|ow|aw)[a-zà-ỹ]*/i.test(lower) && !/^(how|now|new|low|row|pow|cow|bow|saw|law|raw|draw|show|flow|grow|know|slow|view|review|preview|power|tower|lower|owner|allow|below|window|follow|yellow|shadow|arrow|narrow|borrow|tomorrow|browser|download|network|password|software|hardware|forward|toward|award|aware|awake|away|awesome)$/i.test(lower)) {
    const fixed = lower
      .replace(/uw/g, 'ư')
      .replace(/ow/g, 'ơ')
      .replace(/aw/g, 'ă');
    const sug = preserveCase(word, fixed);
    return { suggestion: sug, reason: `Lỗi gõ Telex: "${sug}"` };
  }

  // 3. Vietnamese orthographic rule: ngh + (a, ă, â, o, ô, ơ, u, ư) -> ng + ...
  if (/^ngh[aăâoôơuưàằầòồờùừáắấóốớúứảẳẩỏổởủửãẵẫõỗỡũữạặậọộợụự]/i.test(lower)) {
    const sug = preserveCase(word, 'ng' + lower.slice(3));
    return { suggestion: sug, reason: `Quy tắc chính tả (ng/ngh): "${sug}"` };
  }

  // 4. Vietnamese orthographic rule: gh + (a, ă, â, o, ô, ơ, u, ư) -> g + ...
  if (/^gh[aăâoôơuưàằầòồờùừáắấóốớúứảẳẩỏổởủửãẵẫõỗỡũữạặậọộợụự]/i.test(lower)) {
    const sug = preserveCase(word, 'g' + lower.slice(2));
    return { suggestion: sug, reason: `Quy tắc chính tả (g/gh): "${sug}"` };
  }

  return null;
}

/**
 * Scan plain text and return a list of spelling issues found.
 */
export function scanVietnameseSpelling(plainText: string): SpellIssue[] {
  const issues: SpellIssue[] = [];
  const seen = new Set<string>();

  // 1. Multi-word phrase typos
  for (const [regex, suggestion, reason] of PHRASE_TYPOS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(plainText)) !== null) {
      const key = `${m[0].toLowerCase()}=>${suggestion}`;
      if (!seen.has(key)) {
        seen.add(key);
        issues.push({ word: m[0], suggestion: preserveCase(m[0], suggestion), reason });
      }
    }
  }

  // 2. Duplicate consecutive words (e.g., "của của", "và và")
  const dupRegex = /\b([a-zA-ZÀ-ỹ]{2,})\s+\1\b/gi;
  let dm: RegExpExecArray | null;
  while ((dm = dupRegex.exec(plainText)) !== null) {
    const key = `dup:${dm[0].toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      issues.push({ word: dm[0], suggestion: dm[1], reason: `Lặp từ: "${dm[1]}"` });
    }
  }

  // 3. Single-word rules
  const wordRegex = /[a-zA-ZÀ-ỹ]+/g;
  let wm: RegExpExecArray | null;
  while ((wm = wordRegex.exec(plainText)) !== null) {
    const w = wm[0];
    const hit = checkSingleWordRule(w);
    if (hit) {
      const key = `${w.toLowerCase()}=>${hit.suggestion.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        issues.push({ word: w, suggestion: hit.suggestion, reason: hit.reason });
      }
    }
  }

  return issues;
}

/**
 * Strip all `.spell-err` highlight spans from HTML before exporting or re-scanning.
 */
export function stripSpellingHighlights(html: string): string {
  if (!html || !html.includes('spell-err')) return html;
  return html.replace(/<span[^>]*class="[^"]*spell-err[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '$1');
}

/**
 * Highlight detected spelling issues directly in HTML text nodes (safely skipping HTML tags).
 */
export function highlightSpellingErrorsInHtml(rawHtml: string): { html: string; count: number } {
  const clean = stripSpellingHighlights(rawHtml);
  let count = 0;

  // Split by HTML tags so we only process text segments
  const parts = clean.split(/(<[^>]+>)/g);
  const processed = parts.map((segment) => {
    if (!segment || segment.startsWith('<')) return segment;

    let out = segment;

    // 1. Multi-word phrase typos
    for (const [regex, suggestion, reason] of PHRASE_TYPOS) {
      out = out.replace(regex, (match) => {
        count++;
        const sug = preserveCase(match, suggestion);
        return `<span class="spell-err" data-suggestion="${sug.replace(/"/g, '&quot;')}" title="${reason.replace(/"/g, '&quot;')} (Nhấn để sửa)">${match}</span>`;
      });
    }

    // 2. Duplicate consecutive words
    out = out.replace(/\b([a-zA-ZÀ-ỹ]{2,})\s+\1\b/gi, (match, single) => {
      count++;
      return `<span class="spell-err" data-suggestion="${single}" title="Lặp từ — nhấn để sửa thành '${single}'">${match}</span>`;
    });

    // 3. Single words (avoid touching text already inside a newly wrapped span)
    const subParts = out.split(/(<span[^>]*class="spell-err"[^>]*>[\s\S]*?<\/span>)/g);
    out = subParts
      .map((sub) => {
        if (sub.startsWith('<span')) return sub;
        return sub.replace(/[a-zA-ZÀ-ỹ]+/g, (word) => {
          const hit = checkSingleWordRule(word);
          if (!hit) return word;
          count++;
          return `<span class="spell-err" data-suggestion="${hit.suggestion.replace(/"/g, '&quot;')}" title="${hit.reason.replace(/"/g, '&quot;')} (Nhấn để sửa)">${word}</span>`;
        });
      })
      .join('');

    return out;
  });

  return { html: processed.join(''), count };
}

/**
 * Automatically replace all detected spelling errors in HTML with their suggestions.
 */
export function autoFixSpellingInHtml(rawHtml: string): { html: string; fixedCount: number } {
  const clean = stripSpellingHighlights(rawHtml);
  let fixedCount = 0;

  const parts = clean.split(/(<[^>]+>)/g);
  const processed = parts.map((segment) => {
    if (!segment || segment.startsWith('<')) return segment;
    let out = segment;

    for (const [regex, suggestion] of PHRASE_TYPOS) {
      out = out.replace(regex, (match) => {
        fixedCount++;
        return preserveCase(match, suggestion);
      });
    }

    out = out.replace(/\b([a-zA-ZÀ-ỹ]{2,})\s+\1\b/gi, (_match, single) => {
      fixedCount++;
      return single;
    });

    out = out.replace(/[a-zA-ZÀ-ỹ]+/g, (word) => {
      const hit = checkSingleWordRule(word);
      if (!hit) return word;
      fixedCount++;
      return hit.suggestion;
    });

    return out;
  });

  return { html: processed.join(''), fixedCount };
}

// Keep unused reference exported for future custom dictionary extensions
export { COMMON_VI_TYPOS };
