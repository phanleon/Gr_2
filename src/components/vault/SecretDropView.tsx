import React, { useState, useEffect } from 'react';
import {
  Flame,
  Lock,
  Key,
  Copy,
  Check,
  Eye,
  Trash2,
  Clock,
  Shield,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const SecretDropView: React.FC = () => {
  const { token, serverUrl } = useAuth();

  const [drops, setDrops] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Create Drop state
  const [title, setTitle] = useState('');
  const [secretContent, setSecretContent] = useState('');
  const [maxViews, setMaxViews] = useState(1);
  const [ttlMinutes, setTtlMinutes] = useState(60);
  const [pinCode, setPinCode] = useState('');
  const [createdDropId, setCreatedDropId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Redeem Drop state
  const [redeemId, setRedeemId] = useState('');
  const [redeemPin, setRedeemPin] = useState('');
  const [redeemedResult, setRedeemedResult] = useState<any | null>(null);
  const [redeemError, setRedeemError] = useState<string | null>(null);

  const fetchDrops = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/secrets/drops`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDrops(data.drops || []);
      }
    } catch (err) {
      console.error('[SecretDropView] Failed to fetch drops:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDrops();
  }, [token, serverUrl]);

  const handleCreateDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${serverUrl}/api/secrets/drops`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, secretContent, maxViews, ttlMinutes, pinCode }),
      });
      const data = await res.json();
      if (res.ok) {
        setCreatedDropId(data.drop.id);
        setTitle('');
        setSecretContent('');
        setPinCode('');
        fetchDrops();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRedeemDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setRedeemError(null);
    setRedeemedResult(null);
    if (!redeemId.trim()) return;

    try {
      const res = await fetch(`${serverUrl}/api/secrets/drops/${redeemId.trim()}/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pinCode: redeemPin }),
      });
      const data = await res.json();
      if (res.ok) {
        setRedeemedResult(data.secret);
        setRedeemPin('');
        fetchDrops();
      } else {
        setRedeemError(data.error || 'Failed to decrypt drop');
      }
    } catch (err: any) {
      setRedeemError(err.message);
    }
  };

  const handleBurnDrop = async (id: string) => {
    try {
      await fetch(`${serverUrl}/api/secrets/drops/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchDrops();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopy = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-950 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
            <Flame className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              Ephemeral Secret Drop (Burn-After-Reading)
            </h2>
            <p className="text-xs text-slate-400">
              AES-256-GCM encrypted one-time credential & SSH key sharing with automatic self-destruction
            </p>
          </div>
        </div>

        <button
          onClick={fetchDrops}
          className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-300 flex items-center space-x-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Split Panel: Create vs Redeem */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Secret Drop */}
        <form onSubmit={handleCreateDrop} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center space-x-2">
            <Lock className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-slate-100">Create Encrypted Secret Drop</h3>
          </div>

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Label (e.g., Production Root SSH Passphrase)"
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          />

          <textarea
            required
            rows={4}
            value={secretContent}
            onChange={(e) => setSecretContent(e.target.value)}
            placeholder="Paste sensitive token, API key, or password here (encrypted with AES-256-GCM)..."
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-300 focus:outline-none focus:border-amber-500"
          />

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Max Views (Burn)</label>
              <select
                value={maxViews}
                onChange={(e) => setMaxViews(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
              >
                <option value={1}>1 View (One-Time)</option>
                <option value={3}>3 Views</option>
                <option value={5}>5 Views</option>
                <option value={10}>10 Views</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Auto-Expire TTL</label>
              <select
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
              >
                <option value={5}>5 Minutes</option>
                <option value={60}>1 Hour</option>
                <option value={1440}>24 Hours</option>
                <option value={10080}>7 Days</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Optional PIN Lock</label>
              <input
                type="password"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="Optional PIN"
                className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 transition"
          >
            <Send className="w-4 h-4" />
            <span>Encrypt & Generate Drop Token</span>
          </button>

          {createdDropId && (
            <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-700 flex items-center justify-between">
              <div className="text-xs text-emerald-200">
                Drop ID ready: <code className="font-mono font-bold text-white">{createdDropId}</code>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(createdDropId)}
                className="px-2.5 py-1 bg-emerald-800/60 hover:bg-emerald-700 rounded-lg text-[11px] text-white flex items-center space-x-1"
              >
                {copiedId === createdDropId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === createdDropId ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </form>

        {/* Redeem / Decrypt Drop */}
        <form onSubmit={handleRedeemDrop} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center space-x-2">
            <Key className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-100">Unlock & Decrypt Secret Drop</h3>
          </div>

          <input
            required
            value={redeemId}
            onChange={(e) => setRedeemId(e.target.value)}
            placeholder="Paste Drop Token ID (e.g., drop_a1b2c3d4e5f6)"
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
          />

          <input
            type="password"
            value={redeemPin}
            onChange={(e) => setRedeemPin(e.target.value)}
            placeholder="Secondary PIN (if protected)"
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
          />

          <button
            type="submit"
            className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 transition"
          >
            <Eye className="w-4 h-4" />
            <span>Decrypt & Consume 1 View</span>
          </button>

          {redeemError && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
              {redeemError}
            </div>
          )}

          {redeemedResult && (
            <div className="p-4 rounded-xl bg-slate-950 border border-cyan-700 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-cyan-300">{redeemedResult.title}</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950 text-amber-300 font-bold">
                  {redeemedResult.burnedNow
                    ? '🔥 BURNED ON READ'
                    : `${redeemedResult.viewsRemaining} views left`}
                </span>
              </div>
              <pre className="p-3 rounded-lg bg-black/50 text-xs font-mono text-emerald-300 whitespace-pre-wrap break-all">
                {redeemedResult.content}
              </pre>
            </div>
          )}
        </form>
      </div>

      {/* Audit List */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Your Ephemeral Drops Audit Log
          </span>
          <Shield className="w-4 h-4 text-amber-400" />
        </div>
        <div className="divide-y divide-slate-800">
          {drops.map((d) => (
            <div key={d.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-800/40 transition">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-slate-100">{d.title}</span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                      d.status === 'ACTIVE'
                        ? 'bg-emerald-950 text-emerald-300'
                        : d.status === 'BURNED'
                        ? 'bg-rose-950 text-rose-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {d.status}
                  </span>
                  {d.has_pin === 1 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-300">
                      PIN LOCKED
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-400 flex items-center space-x-3">
                  <span>ID: {d.id}</span>
                  <span>
                    Views: {d.current_views}/{d.max_views}
                  </span>
                  <span className="flex items-center space-x-1">
                    <Clock className="w-3 h-3" />
                    <span>Expires: {new Date(d.expires_at).toLocaleString()}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                {d.status === 'ACTIVE' && (
                  <>
                    <button
                      onClick={() => handleCopy(d.id)}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs text-slate-200 flex items-center space-x-1"
                    >
                      {copiedId === d.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy ID</span>
                    </button>
                    <button
                      onClick={() => handleBurnDrop(d.id)}
                      className="p-2 bg-rose-950/60 hover:bg-rose-600 text-rose-300 hover:text-white rounded-xl transition"
                      title="Burn immediately"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
