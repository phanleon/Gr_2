import React, { useRef, useState } from 'react';
import { X, PenTool, Trash2, Check, Mail, BookOpen, History, RotateCcw } from 'lucide-react';

// 1. Freehand Draw & Signature Pad Modal (Tab: Draw)
export const SignatureDrawModal: React.FC<{
  onClose: () => void;
  onInsert: (dataUrl: string) => void;
}> = ({ onClose, onInsert }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#1d4ed8');
  const [penWidth, setPenWidth] = useState(3);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };

  return (
    <div className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
        <div className="bg-[#2B579A] text-white px-4 py-2.5 flex items-center justify-between text-xs font-black">
          <span className="flex items-center space-x-1.5"><PenTool className="w-4 h-4" /><span>Vẽ tay &amp; Ký tên trực tiếp vào tài liệu</span></span>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/20"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-2">
              <span className="font-bold">Màu mực:</span>
              {['#1d4ed8', '#0f172a', '#dc2626', '#059669'].map((c) => (
                <button key={c} type="button" onClick={() => setPenColor(c)} className={`w-6 h-6 rounded-full border-2 ${penColor === c ? 'border-amber-400 scale-110' : 'border-slate-300'}`} style={{ backgroundColor: c }} />
              ))}
            </div>
            <div className="flex items-center space-x-1.5">
              <span>Nét:</span>
              <input type="range" min={1} max={8} value={penWidth} onChange={(e) => setPenWidth(Number(e.target.value))} className="w-20" />
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={460}
            height={210}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={() => { drawingRef.current = false; }}
            onPointerLeave={() => { drawingRef.current = false; }}
            className="w-full h-[210px] border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 cursor-crosshair touch-none"
          />

          <div className="flex items-center justify-between">
            <button type="button" onClick={clearCanvas} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center space-x-1">
              <Trash2 className="w-3.5 h-3.5" /><span>Xóa vẽ lại</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (canvasRef.current) onInsert(canvasRef.current.toDataURL('image/png'));
                onClose();
              }}
              className="px-4 py-1.5 rounded-lg bg-[#2B579A] hover:bg-[#1E447C] text-white text-xs font-black flex items-center space-x-1"
            >
              <Check className="w-3.5 h-3.5" /><span>Chèn vào trang Word</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 2. Mail Merge Modal (Tab: Mailings)
export const MailMergeModal: React.FC<{
  onClose: () => void;
  onRunMerge: (rows: { HoTen: string; ChucVu: string; PhongBan: string }[]) => void;
}> = ({ onClose, onRunMerge }) => {
  const [rawList, setRawList] = useState(
    'Nguyễn Văn An | Trưởng phòng | Kỹ thuật IT\nTrần Thị Bích | Chuyên viên | Kinh doanh\nLê Hoàng Minh | Thiết kế UI/UX | Sản phẩm'
  );

  const handleRun = () => {
    const rows = rawList
      .split('\n')
      .map((line) => line.split('|').map((s) => s.trim()))
      .filter((parts) => parts[0])
      .map((parts) => ({
        HoTen: parts[0] || '',
        ChucVu: parts[1] || '',
        PhongBan: parts[2] || '',
      }));
    if (rows.length > 0) onRunMerge(rows);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
        <div className="bg-[#2B579A] text-white px-4 py-2.5 flex items-center justify-between text-xs font-black">
          <span className="flex items-center space-x-1.5"><Mail className="w-4 h-4" /><span>Trộn Thư Hàng Loạt (Mail Merge)</span></span>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/20"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <p className="text-slate-600">
            Sử dụng các biến <code className="px-1 bg-slate-100 rounded">{'{{HoTen}}'}</code>,{' '}
            <code className="px-1 bg-slate-100 rounded">{'{{ChucVu}}'}</code>,{' '}
            <code className="px-1 bg-slate-100 rounded">{'{{PhongBan}}'}</code> trong văn bản. Nhập mỗi người 1 dòng theo định dạng <strong>Họ tên | Chức vụ | Phòng ban</strong>:
          </p>
          <textarea value={rawList} onChange={(e) => setRawList(e.target.value)} rows={5} className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-xs" />
          <div className="flex justify-end space-x-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-100 font-bold">Hủy</button>
            <button type="button" onClick={handleRun} className="px-4 py-1.5 rounded-lg bg-[#2B579A] text-white font-black">Trộn thư ngay</button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 3. Citations & Bibliography Modal (Tab: References)
export const CitationModal: React.FC<{
  onClose: () => void;
  onInsert: (inlineRef: string, bibEntry: string) => void;
}> = ({ onClose, onInsert }) => {
  const [style, setStyle] = useState<'APA' | 'IEEE' | 'Harvard'>('APA');
  const [author, setAuthor] = useState('Nguyễn Văn A');
  const [year, setYear] = useState('2026');
  const [workTitle, setWorkTitle] = useState('Kiến trúc Bảo mật Zero-Trust trong Doanh nghiệp');
  const [publisher, setPublisher] = useState('NXB Khoa học & Kỹ thuật');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (style === 'IEEE') {
      onInsert('[1]', `[1] ${author}, "${workTitle}," ${publisher}, ${year}.`);
    } else if (style === 'Harvard') {
      onInsert(`(${author}, ${year})`, `${author} (${year}) <em>${workTitle}</em>. ${publisher}.`);
    } else {
      onInsert(`(${author}, ${year})`, `${author} (${year}). <em>${workTitle}</em>. ${publisher}.`);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden text-xs">
        <div className="bg-[#2B579A] text-white px-4 py-2.5 flex items-center justify-between font-black">
          <span className="flex items-center space-x-1.5"><BookOpen className="w-4 h-4" /><span>Trích dẫn &amp; Tài liệu tham khảo</span></span>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/20"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-2.5">
          <div className="flex items-center space-x-2">
            <span className="font-bold">Chuẩn trích dẫn:</span>
            {(['APA', 'IEEE', 'Harvard'] as const).map((st) => (
              <button key={st} type="button" onClick={() => setStyle(st)} className={`px-2.5 py-1 rounded border font-bold ${style === st ? 'bg-[#E8EEF7] border-[#2B579A] text-[#2B579A]' : 'border-slate-300'}`}>{st}</button>
            ))}
          </div>
          <input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Tác giả" className="w-full px-2.5 py-1.5 rounded border border-slate-300" required />
          <input type="text" value={year} onChange={(e) => setYear(e.target.value)} placeholder="Năm xuất bản" className="w-full px-2.5 py-1.5 rounded border border-slate-300" required />
          <input type="text" value={workTitle} onChange={(e) => setWorkTitle(e.target.value)} placeholder="Tên sách / Bài báo" className="w-full px-2.5 py-1.5 rounded border border-slate-300" required />
          <input type="text" value={publisher} onChange={(e) => setPublisher(e.target.value)} placeholder="Nhà xuất bản / Tạp chí" className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
          <div className="flex justify-end space-x-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-100 font-bold">Hủy</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#2B579A] text-white font-black">Chèn trích dẫn</button>
          </div>
        </div>
      </form>
    </div>
  );
};

// 4. Version History Modal (Tab: File)
export interface WordVersionSnapshot {
  id: string;
  label: string;
  at: string;
  html: string;
}

export const VersionHistoryModal: React.FC<{
  versions: WordVersionSnapshot[];
  onClose: () => void;
  onSaveSnapshot: () => void;
  onRestore: (html: string) => void;
}> = ({ versions, onClose, onSaveSnapshot, onRestore }) => (
  <div className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden text-xs">
      <div className="bg-[#2B579A] text-white px-4 py-2.5 flex items-center justify-between font-black">
        <span className="flex items-center space-x-1.5"><History className="w-4 h-4" /><span>Lịch sử Phiên bản (Version History)</span></span>
        <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/20"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-4 space-y-3">
        <button type="button" onClick={onSaveSnapshot} className="w-full py-2 rounded-lg bg-[#2B579A] hover:bg-[#1E447C] text-white font-black">
          + Lưu mốc phiên bản hiện tại (Snapshot)
        </button>
        <div className="max-h-64 overflow-y-auto space-y-2">
          {versions.length === 0 ? (
            <div className="text-center text-slate-400 py-6">Chưa có bản lưu nào.</div>
          ) : (
            versions.map((v) => (
              <div key={v.id} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-bold">{v.label}</div>
                  <div className="text-[10px] text-slate-500">{v.at}</div>
                </div>
                <button
                  type="button"
                  onClick={() => { onRestore(v.html); onClose(); }}
                  className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-[#2B579A] font-bold flex items-center space-x-1"
                >
                  <RotateCcw className="w-3 h-3" /><span>Khôi phục</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  </div>
);
