import React, { useState, useEffect } from 'react';
import {
  Laptop,
  Key,
  Plus,
  Search,
  Download,
  Trash2,
  Edit2,
  Shield,
  User,
  CheckCircle2,
  AlertCircle,
  Wrench,
  Archive,
  RefreshCw,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const ItAssetManagementView: React.FC = () => {
  const { user, token, serverUrl } = useAuth();
  const [activeTab, setActiveTab] = useState<'hardware' | 'licenses'>('hardware');
  const [assets, setAssets] = useState<any[]>([]);
  const [licenses, setLicenses] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals state
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<any | null>(null);
  const [isLicenseModalOpen, setIsLicenseModalOpen] = useState(false);
  const [visibleKeyId, setVisibleKeyId] = useState<string | null>(null);

  // Asset Form state
  const [assetTag, setAssetTag] = useState('');
  const [assetName, setAssetName] = useState('');
  const [category, setCategory] = useState('LAPTOP');
  const [serialNumber, setSerialNumber] = useState('');
  const [assignedToUserId, setAssignedToUserId] = useState('');
  const [status, setStatus] = useState('AVAILABLE');
  const [specsInfo, setSpecsInfo] = useState('');
  const [notes, setNotes] = useState('');

  // License Form state
  const [softwareName, setSoftwareName] = useState('');
  const [licenseType, setLicenseType] = useState('PER_SEAT');
  const [licenseKey, setLicenseKey] = useState('');
  const [totalSeats, setTotalSeats] = useState(1);
  const [assignedSeats, setAssignedSeats] = useState(1);
  const [expiryDate, setExpiryDate] = useState('');
  const [licenseNotes, setLicenseNotes] = useState('');

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [aRes, lRes, uRes] = await Promise.all([
        fetch(`${serverUrl}/api/assets/hardware`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${serverUrl}/api/assets/licenses`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${serverUrl}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
      ]);

      if (aRes.ok) {
        const aData = await aRes.json();
        setAssets(aData.assets || []);
      }
      if (lRes.ok) {
        const lData = await lRes.json();
        setLicenses(lData.licenses || []);
      }
      if (uRes && uRes.ok) {
        const uData = await uRes.json();
        setUsersList(uData.users || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token, serverUrl]);

  const handleOpenAddAsset = () => {
    setEditingAsset(null);
    setAssetTag(`AST-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
    setAssetName('');
    setCategory('LAPTOP');
    setSerialNumber('');
    setAssignedToUserId('');
    setStatus('AVAILABLE');
    setSpecsInfo('');
    setNotes('');
    setIsAssetModalOpen(true);
  };

  const handleOpenEditAsset = (asset: any) => {
    setEditingAsset(asset);
    setAssetTag(asset.asset_tag);
    setAssetName(asset.asset_name);
    setCategory(asset.category);
    setSerialNumber(asset.serial_number || '');
    setAssignedToUserId(asset.assigned_to_user_id || '');
    setStatus(asset.status);
    setSpecsInfo(asset.specs_info || '');
    setNotes(asset.notes || '');
    setIsAssetModalOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingAsset
        ? `${serverUrl}/api/assets/hardware/${editingAsset.id}`
        : `${serverUrl}/api/assets/hardware`;
      const method = editingAsset ? 'PATCH' : 'POST';

      const payload = {
        assetTag,
        assetName,
        category,
        serialNumber,
        assignedToUserId: assignedToUserId || null,
        status,
        specsInfo,
        notes,
      };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsAssetModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Thao tác thất bại');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa thiết bị này khỏi danh mục tài sản?')) return;
    try {
      const res = await fetch(`${serverUrl}/api/assets/hardware/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${serverUrl}/api/assets/licenses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          softwareName,
          licenseType,
          licenseKey,
          totalSeats: Number(totalSeats),
          assignedSeats: Number(assignedSeats),
          expiryDate: expiryDate || null,
          notes: licenseNotes || null,
        }),
      });
      if (res.ok) {
        setIsLicenseModalOpen(false);
        setSoftwareName('');
        setLicenseKey('');
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Lỗi thêm bản quyền');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteLicense = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa bản quyền phần mềm này?')) return;
    try {
      const res = await fetch(`${serverUrl}/api/assets/licenses/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportCsv = () => {
    window.open(`${serverUrl}/api/assets/export?token=${token}`, '_blank');
  };

  // Filtered Assets
  const filteredAssets = assets.filter((a) => {
    const matchesSearch =
      a.asset_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.asset_tag.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.serial_number && a.serial_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (a.assigned_user_name && a.assigned_user_name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'ALL' || a.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden text-slate-100 select-none">
      {/* Header */}
      <div className="p-4 md:px-6 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-3">
          <span className="text-2xl">💻</span>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-100 flex items-center space-x-2">
              <span>Quản Lý Tài Sản Thiết Bị & Bản Quyền IT</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-bold border border-indigo-500/30">
                Asset Hub
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              Kiểm kê phần cứng cấp phát cho nhân viên làm việc từ xa và theo dõi license bản quyền phần mềm
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          {/* Tabs */}
          <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center space-x-1">
            <button
              onClick={() => setActiveTab('hardware')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'hardware'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              💻 Phần Cứng ({assets.length})
            </button>
            <button
              onClick={() => setActiveTab('licenses')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'licenses'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🔑 License ({licenses.length})
            </button>
          </div>

          {activeTab === 'hardware' && (
            <>
              <button
                onClick={handleExportCsv}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition border border-slate-700"
                title="Xuất bảng kiểm kê thiết bị CSV (UTF-8 BOM)"
              >
                <Download className="w-3.5 h-3.5 text-purple-400" />
                <span className="hidden sm:inline">Xuất CSV</span>
              </button>

              {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
                <button
                  onClick={handleOpenAddAsset}
                  className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm Thiết Bị</span>
                </button>
              )}
            </>
          )}

          {activeTab === 'licenses' && (user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
            <button
              onClick={() => setIsLicenseModalOpen(true)}
              className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm Bản Quyền</span>
            </button>
          )}

          <button
            onClick={fetchData}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
        {activeTab === 'hardware' && (
          <div className="space-y-4 max-w-6xl mx-auto">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
              <div className="flex items-center space-x-2 flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm theo mã, tên máy tính, serial, người dùng..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500 transition"
                />
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-xs text-slate-400">Trạng thái:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-xs text-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-purple-500"
                >
                  <option value="ALL">Tất cả ({assets.length})</option>
                  <option value="IN_USE">Đang Cấp Phát</option>
                  <option value="AVAILABLE">Sẵn Sàng Trong Kho</option>
                  <option value="MAINTENANCE">Bảo Hành / Sửa Chữa</option>
                  <option value="RETIRED">Thanh Lý</option>
                </select>
              </div>
            </div>

            {/* Assets Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredAssets.map((asset) => {
                const isAssigned = asset.status === 'IN_USE';
                const statusColor =
                  asset.status === 'IN_USE'
                    ? 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                    : asset.status === 'AVAILABLE'
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30';

                const statusLabel =
                  asset.status === 'IN_USE'
                    ? 'Đang Cấp Phát'
                    : asset.status === 'AVAILABLE'
                    ? 'Sẵn Sàng'
                    : asset.status === 'MAINTENANCE'
                    ? 'Bảo Hành'
                    : 'Thanh Lý';

                return (
                  <div
                    key={asset.id}
                    className="p-4 bg-slate-900/80 border border-slate-800 hover:border-purple-500/40 rounded-2xl transition space-y-3 shadow-lg flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-purple-400">
                          {asset.asset_tag}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusColor}`}>
                          {statusLabel}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-100 mt-2 line-clamp-1">
                        {asset.asset_name}
                      </h3>

                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                        {asset.specs_info || 'Chưa cập nhật thông số kỹ thuật.'}
                      </p>

                      {asset.serial_number && (
                        <div className="mt-2 text-[10px] text-slate-500 font-mono">
                          SN: {asset.serial_number}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                      <div className="flex items-center space-x-1.5 min-w-0 pr-2">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-xs text-slate-300 truncate">
                          {asset.assigned_user_name || 'Chưa bàn giao'}
                        </span>
                      </div>

                      {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            onClick={() => handleOpenEditAsset(asset)}
                            className="p-1 text-slate-400 hover:text-purple-300 rounded transition"
                            title="Sửa thông tin"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {user?.role === 'SERVER_ADMIN' && (
                            <button
                              onClick={() => handleDeleteAsset(asset.id)}
                              className="p-1 text-slate-400 hover:text-rose-400 rounded transition"
                              title="Xóa thiết bị"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredAssets.length === 0 && (
                <div className="col-span-full py-12 text-center text-xs text-slate-500 bg-slate-900/30 rounded-2xl border border-slate-800/80">
                  Không tìm thấy thiết bị nào phù hợp với bộ lọc
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'licenses' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {licenses.map((lic) => {
                const isKeyVisible = visibleKeyId === lic.id;
                return (
                  <div
                    key={lic.id}
                    className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3 shadow-lg"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-100">{lic.software_name}</h3>
                        <span className="text-[10px] text-purple-400 font-semibold uppercase">
                          Loại: {lic.license_type}
                        </span>
                      </div>
                      {user?.role === 'SERVER_ADMIN' && (
                        <button
                          onClick={() => handleDeleteLicense(lic.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 rounded transition"
                          title="Xóa license"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Key box */}
                    <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                      <span className="font-mono text-xs text-indigo-300 truncate pr-2">
                        {isKeyVisible ? lic.license_key : '••••••••••••••••••••••••••••'}
                      </span>
                      <button
                        onClick={() => setVisibleKeyId(isKeyVisible ? null : lic.id)}
                        className="text-slate-400 hover:text-slate-200"
                        title={isKeyVisible ? 'Ẩn khóa' : 'Hiện khóa'}
                      >
                        {isKeyVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        Số lượng cấp: <strong className="text-slate-200">{lic.assigned_seats} / {lic.total_seats} ghế</strong>
                      </span>
                      <span>
                        Hết hạn: <strong className="text-slate-200">{lic.expiry_date || 'Vĩnh viễn'}</strong>
                      </span>
                    </div>

                    {lic.notes && <p className="text-[11px] text-slate-500 italic">{lic.notes}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Hardware Asset Modal */}
      {isAssetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <form
            onSubmit={handleSaveAsset}
            className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                <span>💻</span>
                <span>{editingAsset ? 'Chỉnh Sửa Thiết Bị IT' : 'Thêm Thiết Bị Mới Vào Kho'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsAssetModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 font-semibold">Mã Tài Sản (Asset Tag)</label>
                <input
                  type="text"
                  required
                  value={assetTag}
                  onChange={(e) => setAssetTag(e.target.value)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 font-mono uppercase focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold">Phân Loại</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                >
                  <option value="LAPTOP">Máy Tính Xách Tay (Laptop)</option>
                  <option value="MONITOR">Màn Hình (Monitor)</option>
                  <option value="WORKSTATION">Máy Trạm (PC / Workstation)</option>
                  <option value="PERIPHERAL">Phụ Kiện (Bàn phím, Tai nghe...)</option>
                  <option value="NETWORK">Thiết Bị Mạng (Router, Switch)</option>
                  <option value="OTHER">Thiết Bị Khác</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 font-semibold">Tên Thiết Bị / Model</label>
              <input
                type="text"
                required
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                placeholder="VD: MacBook Pro 16 M3 Max, Dell UltraSharp 32..."
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 font-semibold">Số Serial Thiết Bị</label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="VD: C02G9988..."
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold">Trạng Thái</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                >
                  <option value="AVAILABLE">Sẵn Sàng Trong Kho</option>
                  <option value="IN_USE">Đang Cấp Phát Sử Dụng</option>
                  <option value="MAINTENANCE">Bảo Hành / Sửa Chữa</option>
                  <option value="RETIRED">Thanh Lý / Hỏng</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 font-semibold">Người Nắm Giữ / Bàn Giao</label>
              <select
                value={assignedToUserId}
                onChange={(e) => {
                  setAssignedToUserId(e.target.value);
                  if (e.target.value) setStatus('IN_USE');
                }}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
              >
                <option value="">-- Để trống (Chưa bàn giao cho ai) --</option>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.username} - {u.department || 'Nhân sự'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 font-semibold">Thông Số Kỹ Thuật (Specs)</label>
              <textarea
                value={specsInfo}
                onChange={(e) => setSpecsInfo(e.target.value)}
                placeholder="VD: CPU 16-Core, 64GB RAM, 1TB SSD..."
                rows={2}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsAssetModalOpen(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold shadow-md"
              >
                {editingAsset ? 'Cập Nhật' : 'Lưu Thiết Bị'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Software License Modal */}
      {isLicenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <form
            onSubmit={handleSaveLicense}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                <span>🔑</span>
                <span>Thêm Bản Quyền Phần Mềm</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsLicenseModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-400 font-semibold">Tên Phần Mềm</label>
              <input
                type="text"
                required
                value={softwareName}
                onChange={(e) => setSoftwareName(e.target.value)}
                placeholder="VD: JetBrains All Products, Figma, Windows 11 Pro..."
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 font-semibold">Khóa Bản Quyền (License Key / Code)</label>
              <input
                type="text"
                required
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="VD: JB-CORP-98821-XXXXX"
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-indigo-300 font-mono focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 font-semibold">Số Ghế Cấp (Seats)</label>
                <input
                  type="number"
                  min="1"
                  value={totalSeats}
                  onChange={(e) => setTotalSeats(Number(e.target.value))}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold">Ngày Hết Hạn</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsLicenseModalOpen(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold shadow-md"
              >
                Lưu License
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

