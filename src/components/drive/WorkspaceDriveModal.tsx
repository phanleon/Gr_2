import React, { useState, useEffect } from 'react';
import {
  Folder,
  File,
  Download,
  Search,
  ShieldCheck,
  X,
  RefreshCw,
  HardDrive,
  FileText,
  FileCode,
  FileArchive,
  Image,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface WorkspaceDriveModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WorkspaceDriveModal: React.FC<WorkspaceDriveModalProps> = ({ isOpen, onClose }) => {
  const { token, serverUrl } = useAuth();
  const [files, setFiles] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'CHAT' | 'FEED'>('ALL');
  const [isLoading, setIsLoading] = useState(false);

  const fetchFiles = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/drive/files`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setFiles(data.files || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchFiles();
    }
  }, [isOpen, token, serverUrl]);

  if (!isOpen) return null;

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext || '')) {
      return <Image className="w-5 h-5 text-pink-400" />;
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext || '')) {
      return <FileArchive className="w-5 h-5 text-amber-400" />;
    }
    if (['js', 'ts', 'py', 'sh', 'ps1', 'json'].includes(ext || '')) {
      return <FileCode className="w-5 h-5 text-emerald-400" />;
    }
    return <FileText className="w-5 h-5 text-purple-400" />;
  };

  const filteredFiles = files.filter((f) => {
    const matchSearch =
      f.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.uploader.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchSearch) return false;

    if (sourceFilter === 'CHAT') return f.source.includes('Tin nhắn');
    if (sourceFilter === 'FEED') return f.source.includes('Bảng tin');
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="p-3 sm:p-4 md:p-5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <div className="p-2 bg-gradient-to-tr from-purple-600 to-indigo-600 text-white rounded-xl sm:rounded-2xl shadow-md shrink-0">
              <HardDrive className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-base font-bold text-slate-100 flex items-center space-x-2 truncate">
                <span className="truncate">Workspace Drive</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono shrink-0">
                  {files.length} tệp
                </span>
              </h2>
              <p className="hidden sm:block text-xs text-slate-400">
                Toàn bộ dữ liệu dự án, sao lưu và tài liệu được mã hóa và xác thực toàn vẹn bit-for-bit SHA-256
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar: Search & Filters */}
        <div className="p-3.5 border-b border-slate-800/80 bg-slate-950/30 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm theo tên tệp hoặc người tải lên..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex items-center space-x-2">
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'CHAT', label: '💬 Từ Chat' },
              { key: 'FEED', label: '📢 Từ Bảng Tin' },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => setSourceFilter(f.key as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  sourceFilter === f.key
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}

            <button
              onClick={fetchFiles}
              disabled={isLoading}
              className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-xl transition"
              title="Làm mới danh sách tệp"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* File Table / List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {filteredFiles.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 space-y-1">
              <Folder className="w-10 h-10 mx-auto text-slate-700 stroke-1 mb-2" />
              <p className="font-semibold text-slate-400">Không tìm thấy tệp tin nào</p>
              <p className="text-[11px] text-slate-600">
                Các tệp đính kèm khi nhắn tin hoặc đăng bài sẽ tự động đồng bộ vào đây.
              </p>
            </div>
          ) : (
            filteredFiles.map((file) => (
              <div
                key={file.id}
                className="p-3 bg-slate-950/60 border border-slate-800/80 hover:border-purple-500/40 rounded-2xl flex items-center justify-between gap-4 transition group"
              >
                {/* File Icon & Info */}
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                    {getFileIcon(file.name)}
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100 truncate flex items-center space-x-2">
                      <span className="truncate">{file.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        ({formatFileSize(file.size)})
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="text-purple-300 font-medium">{file.source}</span>
                      <span>•</span>
                      <span>Người tải: {file.uploader}</span>
                      <span>•</span>
                      <span>{new Date(file.created_at).toLocaleDateString('vi-VN')}</span>
                    </div>

                    {file.sha256 && file.sha256 !== 'N/A' && (
                      <div className="text-[9px] text-emerald-400/90 font-mono flex items-center space-x-1 mt-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-400" />
                        <span className="truncate max-w-xs">SHA-256: {file.sha256}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Download Button */}
                <a
                  href={`${serverUrl}${file.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={file.name}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-purple-600 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shrink-0 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Tải về</span>
                </a>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

