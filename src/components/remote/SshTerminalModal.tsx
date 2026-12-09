import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import {
  Terminal as TerminalIcon,
  X,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Cpu,
  Columns,
  Maximize2,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SshTerminalModalProps {
  sessionId: string;
  targetClient: { id: string; full_name: string; username: string; department?: string };
  isOpen: boolean;
  onClose: () => void;
  socket: any;
}

export const SshTerminalModal: React.FC<SshTerminalModalProps> = ({
  sessionId,
  targetClient,
  isOpen,
  onClose,
  socket,
}) => {
  const { serverUrl, token } = useAuth();
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermInstance = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  const [latency, setLatency] = useState<number>(18);
  const [isSplitScreen, setIsSplitScreen] = useState<boolean>(false);
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [firewallBlockedAlert, setFirewallBlockedAlert] = useState<string | null>(null);
  const [isCtrlActive, setIsCtrlActive] = useState<boolean>(false);
  const isCtrlActiveRef = useRef<boolean>(false);
  isCtrlActiveRef.current = isCtrlActive;

  const sendRawSequence = (seq: string) => {
    if (!socket) return;
    socket.emit('ssh:operator_input', { sessionId, data: seq });
    xtermInstance.current?.focus();
  };

  useEffect(() => {
    if (!isOpen || !terminalRef.current) return;

    // Initialize xterm
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'Consolas, "Fira Code", monospace',
      fontSize: 14,
      theme: {
        background: '#090d16',
        foreground: '#e2e8f0',
        cursor: '#38bdf8',
        selectionBackground: 'rgba(56, 189, 248, 0.3)',
        black: '#000000',
        red: '#ef4444',
        green: '#22c55e',
        yellow: '#eab308',
        blue: '#3b82f6',
        magenta: '#a855f7',
        cyan: '#06b6d4',
        white: '#ffffff',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(terminalRef.current);
    fitAddon.fit();

    xtermInstance.current = term;
    fitAddonRef.current = fitAddon;

    term.writeln('\x1b[36;1m╔══════════════════════════════════════════════════════════════════════╗\x1b[0m');
    term.writeln('\x1b[36;1m║       ZERO-TRUST AUDITED REMOTE TERMINAL (NO OPEN PORT 22)           ║\x1b[0m');
    term.writeln(`\x1b[36;1m║ Target Client: ${targetClient.full_name.padEnd(53, ' ')} ║\x1b[0m`);
    term.writeln('\x1b[36;1m║ All commands are actively monitored & logged in ssh_command_logs     ║\x1b[0m');
    term.writeln('\x1b[36;1m╚══════════════════════════════════════════════════════════════════════╝\x1b[0m\r\n');

    // Handle user keyboard input (supports sticky mobile CTRL modifier)
    term.onData((data) => {
      if (!socket) return;
      if (isCtrlActiveRef.current && data.length === 1) {
        const upper = data.toUpperCase().charCodeAt(0);
        if (upper >= 64 && upper <= 95) {
          socket.emit('ssh:operator_input', { sessionId, data: String.fromCharCode(upper - 64) });
          setIsCtrlActive(false);
          return;
        }
        setIsCtrlActive(false);
      }
      socket.emit('ssh:operator_input', { sessionId, data });
    });

    // Listen for incoming remote shell data
    const handleTerminalData = (payload: { sessionId: string; data: string }) => {
      if (payload.sessionId === sessionId) {
        term.write(payload.data);
      }
    };

    const handleBlockedAlert = (payload: { sessionId: string; command: string }) => {
      if (payload.sessionId === sessionId) {
        setFirewallBlockedAlert(`Phát hiện & Chặn câu lệnh nguy hiểm: "${payload.command}"`);
        setTimeout(() => setFirewallBlockedAlert(null), 6000);
      }
    };

    const handleSessionActive = (payload: { sessionId: string; message: string }) => {
      if (payload.sessionId === sessionId) {
        term.writeln('\x1b[32;1m✔ Đã thiết lập kênh làm việc PTY mã hóa an toàn (Ready)\x1b[0m\r\n');
      }
    };

    const handleSshError = (err: { message: string }) => {
      term.writeln(`\r\n\x1b[31;1m[LỖI KHỞI TẠO] ${err.message}\x1b[0m\r\n`);
    };

    if (socket) {
      socket.on('ssh:terminal_data', handleTerminalData);
      socket.on('ssh:critical_alert', handleBlockedAlert);
      socket.on('ssh:session_active', handleSessionActive);
      socket.on('ssh:error', handleSshError);

      // Request server to start/link session
      socket.emit('ssh:request_session', {
        sessionId,
        targetClientId: targetClient.id,
      });
    }

    // Latency heartbeat check
    const pingInterval = setInterval(() => {
      if (socket) {
        const start = Date.now();
        socket.emit('ping', () => {
          setLatency(Date.now() - start);
        });
      }
    }, 4000);

    const handleResize = () => {
      fitAddon.fit();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      if (socket) {
        socket.emit('ssh:terminate_session', { sessionId });
        socket.off('ssh:terminal_data', handleTerminalData);
        socket.off('ssh:critical_alert', handleBlockedAlert);
        socket.off('ssh:session_active', handleSessionActive);
        socket.off('ssh:error', handleSshError);
      }
      clearInterval(pingInterval);
      window.removeEventListener('resize', handleResize);
      term.dispose();
      xtermInstance.current = null;
    };
  }, [isOpen, sessionId]);

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    setIsAiLoading(true);
    setAiSuggestion(null);

    try {
      const res = await fetch(`${serverUrl}/api/ai/ssh-copilot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token || localStorage.getItem('token') || ''}`,
        },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      const data = await res.json();
      if (res.ok && data.command) {
        setAiSuggestion(data.command);
      } else {
        // Fallback Linux Bash translation
        const promptLower = aiPrompt
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd');
        if (promptLower.includes('dung luong') || promptLower.includes('o dia') || promptLower.includes('disk')) {
          setAiSuggestion('df -h');
        } else if (promptLower.includes('tien trinh') || promptLower.includes('process') || promptLower.includes('ram')) {
          setAiSuggestion('free -h && ps aux --sort=-%mem | head -n 10');
        } else if (promptLower.includes('ip') || promptLower.includes('mang') || promptLower.includes('network')) {
          setAiSuggestion('ip -4 addr show');
        } else if (promptLower.includes('port') || promptLower.includes('cong')) {
          setAiSuggestion('ss -tulpn');
        } else {
          setAiSuggestion(`echo "[AI Copilot]: ${aiPrompt}"`);
        }
      }
    } catch (err) {
      setAiSuggestion('df -h && free -h');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleInjectAiCommand = () => {
    if (!aiSuggestion || !xtermInstance.current) return;
    socket.emit('ssh:operator_input', { sessionId, data: `${aiSuggestion}\r` });
    xtermInstance.current.focus();
    setAiSuggestion(null);
    setAiPrompt('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-0 md:p-4 pt-safe pb-safe">
      <div className="flex flex-col w-full max-w-5xl h-full md:h-[85vh] bg-slate-900 border-0 md:border md:border-slate-700 rounded-none md:rounded-xl shadow-2xl overflow-hidden">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg">
              <TerminalIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-semibold text-slate-100">Zero-Trust Audited SSH</span>
                <span className="px-2 py-0.5 text-xs font-medium bg-emerald-900/60 text-emerald-300 rounded-full border border-emerald-500/30">
                  WSS Encrypted
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Target: <span className="text-slate-200 font-medium">{targetClient.full_name}</span> ({targetClient.username})
              </p>
            </div>
          </div>

          {/* Right Status Controls */}
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-slate-900 rounded-md border border-slate-800 text-xs text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>{latency} ms</span>
            </div>

            <button
              onClick={() => setIsSplitScreen(!isSplitScreen)}
              title="Chia đôi màn hình terminal"
              className={`p-1.5 rounded-lg border text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition ${
                isSplitScreen ? 'bg-cyan-950 border-cyan-700 text-cyan-300' : 'border-slate-800'
              }`}
            >
              <Columns className="w-4 h-4" />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Security Firewall Alert Warning Banner */}
        {firewallBlockedAlert && (
          <div className="flex items-center justify-between px-4 py-2 bg-rose-950/90 border-b border-rose-800 text-rose-200 text-xs animate-shake">
            <div className="flex items-center space-x-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{firewallBlockedAlert}</span>
            </div>
            <span className="font-semibold px-2 py-0.5 bg-rose-900 text-rose-200 rounded">BLOCKED</span>
          </div>
        )}

        {/* Terminal Area */}
        <div className="flex-1 flex overflow-hidden p-2 bg-[#090d16]">
          <div ref={terminalRef} className="w-full h-full" />
          {isSplitScreen && (
            <div className="hidden md:flex w-1/2 h-full border-l border-slate-800 p-2 flex-col justify-center items-center text-slate-500 text-xs">
              <Cpu className="w-8 h-8 mb-2 opacity-40 text-cyan-400" />
              <span>Secondary Monitoring Terminal Ready</span>
            </div>
          )}
        </div>

        {/* Mandatory Mobile Virtual Keybar (Pinned above mobile keyboard) */}
        <div className="px-2 py-1.5 bg-slate-800 border-t border-slate-700 flex items-center gap-1.5 overflow-x-auto shrink-0 select-none">
          <button
            type="button"
            onClick={() => sendRawSequence('\x1b')}
            className="min-h-[44px] min-w-[46px] px-2.5 bg-slate-900 active:bg-sky-500 text-slate-100 border border-slate-700 rounded-lg text-xs font-mono font-bold shrink-0"
          >
            ESC
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\t')}
            className="min-h-[44px] min-w-[46px] px-2.5 bg-slate-900 active:bg-sky-500 text-slate-100 border border-slate-700 rounded-lg text-xs font-mono font-bold shrink-0"
          >
            TAB
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCtrlActive((prev) => !prev);
              xtermInstance.current?.focus();
            }}
            className={`min-h-[44px] min-w-[50px] px-2.5 border rounded-lg text-xs font-mono font-bold shrink-0 transition ${
              isCtrlActive
                ? 'bg-sky-500 text-white border-sky-400 shadow-md'
                : 'bg-slate-900 text-slate-100 border-slate-700'
            }`}
          >
            CTRL
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\x03')}
            className="min-h-[44px] px-2.5 bg-rose-500/15 active:bg-rose-500 text-rose-300 active:text-white border border-rose-500/30 rounded-lg text-xs font-mono font-bold shrink-0"
            title="Ngắt lệnh (Ctrl+C)"
          >
            ^C
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\x1b[A')}
            className="min-h-[44px] min-w-[44px] bg-slate-900 active:bg-sky-500 text-slate-100 border border-slate-700 rounded-lg text-sm font-bold shrink-0"
            aria-label="Arrow Up"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\x1b[B')}
            className="min-h-[44px] min-w-[44px] bg-slate-900 active:bg-sky-500 text-slate-100 border border-slate-700 rounded-lg text-sm font-bold shrink-0"
            aria-label="Arrow Down"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\x1b[D')}
            className="min-h-[44px] min-w-[44px] bg-slate-900 active:bg-sky-500 text-slate-100 border border-slate-700 rounded-lg text-sm font-bold shrink-0"
            aria-label="Arrow Left"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\x1b[C')}
            className="min-h-[44px] min-w-[44px] bg-slate-900 active:bg-sky-500 text-slate-100 border border-slate-700 rounded-lg text-sm font-bold shrink-0"
            aria-label="Arrow Right"
          >
            →
          </button>
          <button
            type="button"
            onClick={() => sendRawSequence('\r')}
            className="min-h-[44px] px-3.5 bg-sky-500 active:bg-sky-400 text-white border border-sky-400 rounded-lg text-xs font-bold shrink-0 ml-auto"
          >
            Enter ↵
          </button>
        </div>

        {/* Bottom AI Copilot Helper Bar */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 flex flex-col space-y-2">
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1.5 text-xs font-semibold text-purple-400">
              <Sparkles className="w-4 h-4" />
              <span title="Trợ lý SSH">✨</span>
            </div>
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAiGenerate()}
              placeholder="Nhập yêu cầu bằng tiếng Việt (Ví dụ: Kiểm tra dung lượng ổ đĩa, xem tiến trình ngốn RAM...)"
              className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />
            <button
              onClick={handleAiGenerate}
              disabled={isAiLoading || !aiPrompt.trim()}
              className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center space-x-1 transition"
            >
              {isAiLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Dịch lệnh</span>
            </button>
          </div>

          {/* AI Suggestion Preview */}
          {aiSuggestion && (
            <div className="flex items-center justify-between px-3 py-1.5 bg-purple-950/50 border border-purple-800/60 rounded-lg text-xs">
              <div className="flex items-center space-x-2 text-purple-200">
                <span className="font-mono text-purple-400 font-semibold">$ {aiSuggestion}</span>
              </div>
              <button
                onClick={handleInjectAiCommand}
                className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded font-medium flex items-center space-x-1 transition"
              >
                <Check className="w-3 h-3" />
                <span>Chèn vào Terminal</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
