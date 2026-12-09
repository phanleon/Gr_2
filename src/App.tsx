import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  Layers,
  Terminal,
  Monitor,
  Activity,
  LogOut,
  Users,
  Video,
  Settings,
  MessageSquare,
  Sparkles,
  Lock,
  Share2,
  Key,
  Check,
  Copy,
  PanelLeftClose,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  HardDrive,
  ShieldCheck,
  Radio,
  Smartphone,
  BarChart3,
  Eye,
  EyeOff,
  Server,
  Briefcase,
  ScanFace,
} from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useSocket } from './context/SocketContext';
import { useTheme } from './context/ThemeContext';
import { RoomSidebar } from './components/rooms/RoomSidebar';
import { DepartmentFeed } from './components/rooms/DepartmentFeed';
import { CompanyCalendarView } from './components/calendar/CompanyCalendarView';
import { LunarCalendarView } from './components/calendar/LunarCalendarView';
import { ApprovalWorkflowView } from './components/approvals/ApprovalWorkflowView';
import { ProjectTaskBoardView } from './components/tasks/ProjectTaskBoardView';
import { RemoteAttendanceView } from './components/attendance/RemoteAttendanceView';
import { FaceEnrollModal } from './components/attendance/FaceEnrollModal';
import { SharedVaultView } from './components/vault/SharedVaultView';
import { ExecutiveDashboardView } from './components/analytics/ExecutiveDashboardView';
import { InteractiveWhiteboardView } from './components/whiteboard/InteractiveWhiteboardView';
import { ItAssetManagementView } from './components/assets/ItAssetManagementView';
import { KnowledgeBaseView } from './components/wiki/KnowledgeBaseView';
import { BackupManagementView } from './components/backup/BackupManagementView';
import { NetworkDiagnosticsModal } from './components/system/NetworkDiagnosticsModal';
import { WorkspaceDriveModal } from './components/drive/WorkspaceDriveModal';
import { NotificationBell } from './components/notifications/NotificationBell';
import { AdminDashboard } from './components/server/AdminDashboard';
import { LiveAuditMonitor } from './components/server/LiveAuditMonitor';
import { RoomManagementView } from './components/rooms/RoomManagementView';
import { ChatPanel } from './components/communication/ChatPanel';
import { VideoCallGrid } from './components/communication/VideoCallGrid';
import { VoiceLoungeBar } from './components/communication/VoiceLoungeBar';
import { ColleaguesDirectoryView, ColleagueInfo } from './components/communication/ColleaguesDirectoryView';
import { AiChatboxView } from './components/ai/AiChatboxView';
import { OfficeSuiteView } from './components/office/OfficeSuiteView';
import { FloatingAiBubble } from './components/ai/FloatingAiBubble';
import { ThemeStudioView } from './components/theme/ThemeStudioView';
import { LoginThemeSwitcher } from './components/theme/ThemedLoginElements';
import { LanguageSwitcher } from './components/i18n/LanguageSwitcher';
import { ThemeAmbientDecor } from './components/theme/ThemeAmbientDecor';
import { BuddhaMeditation3DView } from './components/buddha/BuddhaMeditation3DView';
import { RoomPollsPanel } from './components/communication/RoomPollsPanel';
import { TwoFactorSetupModal } from './components/profile/TwoFactorSetupModal';
import { SshTerminalModal } from './components/remote/SshTerminalModal';
import { UltraViewerCanvas } from './components/remote/UltraViewerCanvas';
import { UltraViewerModal } from './components/remote/UltraViewerModal';
import { UltraViewerHostAgent } from './components/remote/UltraViewerHostAgent';
import { RoomModerationBar } from './components/rooms/RoomModerationBar';
import { ChangePasswordModal } from './components/profile/ChangePasswordModal';
import { audioNotification } from './utils/audioNotification';
import { ServerLoginPortal } from './components/auth/ServerLoginPortal';
import { ClientLoginPortal } from './components/auth/ClientLoginPortal';
import { MobileBottomNav, MobileTabId } from './components/mobile/MobileBottomNav';
import { MobileProfileView } from './components/mobile/MobileProfileView';
import { MobileAppHubView } from './components/mobile/MobileAppHubView';
import { isNativeMobile, useIsMobileLayout } from './utils/platform';
import { useLiveAutoUpdater } from './utils/liveAutoUpdater';
import {
  initMobileNotifications,
  showIncomingMessageNotification,
  showIncomingCallNotification,
} from './utils/mobileNotifications';

export const App: React.FC = () => {
  const {
    user,
    token,
    serverUrl,
    login,
    logout,
    isConnecting,
    connectionStatus,
    recheckConnection,
    setCustomServerUrl,
    appMode,
    setAppMode,
  } = useAuth();
  const { socket, isConnected } = useSocket();
  const { theme } = useTheme();
  const isMobileApp = isNativeMobile();
  const isMobileLayout = useIsMobileLayout();
  const [mobileTab, setMobileTab] = useState<MobileTabId>('feed');
  const [isDesktopUserMenuOpen, setIsDesktopUserMenuOpen] = useState(false);
  const [unreadDmByUser, setUnreadDmByUser] = useState<Record<string, number>>({});
  const unreadDmCount = Object.values(unreadDmByUser).reduce((a, b) => a + b, 0);
  const clearUnreadDmForUser = (peerId: string) => {
    setUnreadDmByUser((prev) => {
      if (!prev[peerId]) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  };

  // Live OTA Auto-Update: syncs Client/APK to latest Server build without reinstalling
  const { isUpdating: isOtaUpdating, updateMessage: otaUpdateMessage } = useLiveAutoUpdater({
    serverUrl,
    connectionStatus,
    appMode,
    token,
  });

  useEffect(() => {
    if (isMobileApp) {
      document.body.classList.add('native-mobile');
    }
    return () => {
      document.body.classList.remove('native-mobile');
    };
  }, [isMobileApp]);

  // Navigation State: Default to 'feed' with Global company broadcast room
  const [currentView, setCurrentView] = useState<'feed' | 'ai_chat' | 'office' | 'colleagues' | 'themes' | 'buddha_meditation' | 'lunar_calendar' | 'calendar' | 'approvals' | 'tasks' | 'attendance' | 'vault' | 'analytics' | 'whiteboard' | 'assets' | 'wiki' | 'backup' | 'admin' | 'audit' | 'video' | 'room_management'>('feed');

  // Theme-exclusive guard: exit Buddha 3D view automatically if user switches away from Đạo Phật theme
  useEffect(() => {
    if (currentView === 'buddha_meditation' && theme.id !== 'dao_phat') {
      setCurrentView('feed');
    }
  }, [theme.id, currentView]);

  // Active Meeting / Direct Call Session & Incoming Direct Call State
  const [activeCallSession, setActiveCallSession] = useState<{
    roomId: string;
    roomName: string;
    initialVideoOff: boolean;
    meetingType: 'department' | 'direct_voice' | 'direct_video';
    targetUserId?: string;
  } | null>(null);
  const activeCallSessionRef = useRef(activeCallSession);
  activeCallSessionRef.current = activeCallSession;
  const [callStatusToast, setCallStatusToast] = useState<string | null>(null);
  const showCallToast = (msg: string) => {
    setCallStatusToast(msg);
    setTimeout(() => {
      setCallStatusToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };
  const [incomingDirectCall, setIncomingDirectCall] = useState<{
    callRoomId: string;
    callType: 'voice' | 'video';
    caller: { id: string; full_name: string; username: string; department: string; role: string };
  } | null>(null);

  // Mobile In-App Floating Message Toast & Unread Chat Badge
  const [inAppMessageBanner, setInAppMessageBanner] = useState<{
    senderName: string;
    content: string;
    isDirect?: boolean;
  } | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const mobileTabRef = React.useRef(mobileTab);
  mobileTabRef.current = mobileTab;
  const currentUserIdRef = React.useRef<string | undefined>(user?.id);
  currentUserIdRef.current = user?.id;

  // Request Android 13+ Notification permission & create Heads-Up Channels after login
  useEffect(() => {
    if (!user) return;
    initMobileNotifications((extra) => {
      if (extra?.type === 'message') {
        setMobileTab('chat');
        setUnreadChatCount(0);
      }
    });
  }, [user]);
  const [currentRoom, setCurrentRoom] = useState<any | null>({
    id: 'room_global_broadcast',
    room_code: 'GLOBAL',
    room_name: 'Kênh Truyền Chung Toàn Công Ty',
    is_global: 1,
  });
  const [userRoomState, setUserRoomState] = useState<any | null>({ is_allowed: true, is_moderator: true });

  // Latency & Diagnostics State
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);

  // Sidebar, Chat Panel & Drive Modals Visibility States
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [isDriveOpen, setIsDriveOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<'chat' | 'polls'>('chat');
  const [unreadPolls, setUnreadPolls] = useState(0);
  const rightPanelTabRef = React.useRef(rightPanelTab);
  rightPanelTabRef.current = rightPanelTab;

  // Login Form State
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [tunnelUrl, setTunnelUrl] = useState<string | null>(null);

  useEffect(() => {
    const isServer = appMode === 'SERVER';
    document.title = isServer
      ? 'Secure Workspace - BẢN MÁY CHỦ (SERVER EDITION)'
      : 'Secure Workspace - BẢN LÀM VIỆC (CLIENT EDITION)';
  }, [appMode]);

  useEffect(() => {
    // 1. Electron IPC listener
    if ((window as any).electronAPI?.getTunnelStatus) {
      (window as any).electronAPI.getTunnelStatus().then((status: any) => {
        if (status?.activeUrl) setTunnelUrl(status.activeUrl);
      });
    }
    if ((window as any).electronAPI?.onTunnelStatusChanged) {
      (window as any).electronAPI.onTunnelStatusChanged((status: any) => {
        if (status?.activeUrl) setTunnelUrl(status.activeUrl);
      });
    }

    // 2. Browser check: If current origin is a cloudflare tunnel URL
    if (typeof window !== 'undefined' && window.location.origin.includes('trycloudflare.com')) {
      setTunnelUrl(window.location.origin);
    }

    // 3. Polling /api/status to get publicUrl
    const fetchStatusUrl = async () => {
      try {
        const target = serverUrl || (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8080');
        const res = await fetch(`${target}/api/status`);
        if (res.ok) {
          const data = await res.json();
          if (data.publicUrl) setTunnelUrl(data.publicUrl);
        }
      } catch (e) {}
    };

    fetchStatusUrl();
    const interval = setInterval(fetchStatusUrl, 5000);
    return () => clearInterval(interval);
  }, [serverUrl]);

  // Modals State
  const [isSshOpen, setIsSshOpen] = useState(false);
  const [isUltraViewerModalOpen, setIsUltraViewerModalOpen] = useState(false);
  const [isUltraViewerOpen, setIsUltraViewerOpen] = useState(false);
  const [ultraTargetSocketId, setUltraTargetSocketId] = useState<string>('');
  const [ultraPartnerId, setUltraPartnerId] = useState<string>('');
  const [selectedPeer, setSelectedPeer] = useState<any | null>(null);
  const [isModerationOpen, setIsModerationOpen] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [is2FaModalOpen, setIs2FaModalOpen] = useState(false);
  const [isMobileFaceEnrollOpen, setIsMobileFaceEnrollOpen] = useState(false);
  const [isFaceEnrolled, setIsFaceEnrolled] = useState(false);

  const refreshFaceEnrollStatus = async () => {
    if (!token || !serverUrl) return;
    try {
      const res = await fetch(`${serverUrl}/api/attendance/face/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setIsFaceEnrolled(Boolean(data.enrolled));
      }
    } catch {}
  };

  useEffect(() => {
    refreshFaceEnrollStatus();
  }, [token, serverUrl]);
  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [isLinkCopied, setIsLinkCopied] = useState(false);

  // 2FA Challenge State for Login
  const [is2FaChallenge, setIs2FaChallenge] = useState(false);
  const [twoFaTempToken, setTwoFaTempToken] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [isVerifying2Fa, setIsVerifying2Fa] = useState(false);

  // Audio & Native Mobile Notification Hooks
  useEffect(() => {
    if (!socket) return;
    const handleIncomingMessage = (msg: any, isDirect: boolean) => {
      // Do not notify for messages sent by ourselves
      if (msg?.sender_id && msg.sender_id === currentUserIdRef.current) return;

      audioNotification.playMessageBeep();

      const senderName = msg?.sender_name || 'Đồng nghiệp';
      const content = msg?.content || 'Đã gửi một tệp đính kèm';

      // Trigger native Android heads-up notification / desktop notification
      showIncomingMessageNotification({
        senderName,
        content,
        roomId: msg?.room_id,
        isDirect,
      });

      // Track unread Direct Messages per colleague for the red dot badge
      if (isDirect && msg?.sender_id) {
        setUnreadDmByUser((prev) => ({
          ...prev,
          [msg.sender_id]: (prev[msg.sender_id] || 0) + 1,
        }));
      }

      // Show sleek in-app top banner on mobile when user is not currently on Chat tab
      if (mobileTabRef.current !== 'chat') {
        setUnreadChatCount((c) => c + 1);
        setInAppMessageBanner({ senderName, content, isDirect });
        setTimeout(() => {
          setInAppMessageBanner((prev) =>
            prev?.senderName === senderName && prev?.content === content ? null : prev
          );
        }, 4500);
      }
    };
    const handleRoomMessage = (msg: any) => handleIncomingMessage(msg, false);
    const handleDirectMessage = (msg: any) => handleIncomingMessage(msg, true);

    // Direct 1-1 colleague call signaling listeners
    const handleIncomingDirectCall = (payload: any) => {
      setIncomingDirectCall(payload);
      if (payload?.caller) {
        showIncomingCallNotification({
          callerName: payload.caller.full_name || 'Đồng nghiệp',
          department: payload.caller.department || 'Nội bộ',
          callType: payload.callType === 'video' ? 'video' : 'voice',
          callRoomId: payload.callRoomId || '',
        });
      }
    };
    const handleDirectCallDeclined = ({ callRoomId, declinedByName }: { callRoomId?: string; declinedByName: string }) => {
      if (!callRoomId || activeCallSessionRef.current?.roomId === callRoomId) {
        setActiveCallSession(null);
        setCurrentView('colleagues');
      }
      showCallToast(`${declinedByName} đã từ chối cuộc gọi.`);
    };
    const handleDirectCallOffline = ({ message }: { message: string }) => {
      setActiveCallSession(null);
      setCurrentView('colleagues');
      showCallToast(message || 'Đồng nghiệp hiện đang ngoại tuyến.');
    };
    const handleDirectCallEnded = ({ callRoomId, endedByName }: { callRoomId: string; endedByName?: string }) => {
      // Dismiss incoming ringing screen if caller cancelled before answer
      setIncomingDirectCall((prev) => (prev && prev.callRoomId === callRoomId ? null : prev));
      // Immediately exit call screen if currently in this 1-1 call
      if (activeCallSessionRef.current?.roomId === callRoomId) {
        setActiveCallSession(null);
        setCurrentView('colleagues');
        showCallToast(endedByName ? `${endedByName} đã kết thúc cuộc gọi.` : 'Cuộc gọi đã kết thúc.');
      }
    };

    socket.on('chat:room_message', handleRoomMessage);
    socket.on('chat:direct_message', handleDirectMessage);
    socket.on('call:direct_incoming', handleIncomingDirectCall);
    socket.on('call:direct_declined', handleDirectCallDeclined);
    socket.on('call:direct_offline', handleDirectCallOffline);
    socket.on('call:direct_ended', handleDirectCallEnded);

    // Call ringtone music removed as requested ("bỏ tiếng nhạc call")
    audioNotification.stopCallRingtone();

    return () => {
      socket.off('chat:room_message', handleRoomMessage);
      socket.off('chat:direct_message', handleDirectMessage);
      socket.off('call:direct_incoming', handleIncomingDirectCall);
      socket.off('call:direct_declined', handleDirectCallDeclined);
      socket.off('call:direct_offline', handleDirectCallOffline);
      socket.off('call:direct_ended', handleDirectCallEnded);
      audioNotification.stopCallRingtone();
    };
  }, [socket]);

  const handleOpenDepartmentMeet = () => {
    if (!currentRoom) return;
    setActiveCallSession({
      roomId: currentRoom.id,
      roomName: currentRoom.room_name,
      initialVideoOff: false,
      meetingType: 'department',
    });
    setCurrentView('video');
  };

  const handleStartDirectCall = (colleague: ColleagueInfo, callType: 'voice' | 'video') => {
    if (!user || !socket) return;
    const sortedIds = [user.id, colleague.id].sort();
    const callRoomId = `dm_call_${sortedIds[0]}_${sortedIds[1]}`;
    socket.emit('call:direct_invite', {
      targetUserId: colleague.id,
      callRoomId,
      callType,
    });
    setActiveCallSession({
      roomId: callRoomId,
      roomName: `${colleague.full_name} (${colleague.department || 'Nội bộ'})`,
      initialVideoOff: callType === 'voice',
      meetingType: callType === 'voice' ? 'direct_voice' : 'direct_video',
      targetUserId: colleague.id,
    });
    setCurrentView('video');
  };

  const handleCopyInviteLink = () => {
    const inviteUrl = serverUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl);
      setIsLinkCopied(true);
      setTimeout(() => setIsLinkCopied(false), 2500);
    }
  };

  const measureLatency = async () => {
    if (!token || !serverUrl) return;
    try {
      const start = Date.now();
      const res = await fetch(`${serverUrl}/api/system/ping`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ clientTimestamp: start }),
      });
      if (res.ok) {
        setLatencyMs(Date.now() - start);
      }
    } catch (e) {
      setLatencyMs(null);
    }
  };

  useEffect(() => {
    if (!token) return;
    measureLatency();
    const interval = setInterval(measureLatency, 30000); // Check every 30s
    return () => clearInterval(interval);
  }, [token, serverUrl]);

  const handleLogin = async (credentials: { username: string; password?: string }) => {
    setIsLoggingIn(true);
    setLoginError(null);

    try {
      const res = await fetch(`${serverUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-app-edition': appMode,
        },
        body: JSON.stringify(credentials),
      });

      let data: any = null;
      try {
        const text = await res.text();
        try {
          data = JSON.parse(text);
        } catch {
          // If response body is not JSON (e.g. Cloudflare HTML error page <!DOCTYPE html>...)
          throw new Error(
            appMode === 'SERVER'
              ? `Máy chủ nội bộ phản hồi mã HTTP ${res.status}. Vui lòng thử lại.`
              : 'Máy Chủ hiện không phản hồi (Đường link Cloudflare đã hết hạn hoặc Máy Chủ đang tắt). Vui lòng kiểm tra Bản Máy Chủ (Server Edition) đã mở chưa, sau đó bấm "Đổi Server" để dán đường link mới do Quản trị viên gửi.'
          );
        }
      } catch (parseErr: any) {
        throw parseErr;
      }

      if (res.ok && data?.token) {
        if (appMode === 'SERVER' && data.user?.role !== 'SERVER_ADMIN') {
          setLoginError('BẢN MÁY CHỦ (SERVER EDITION) chỉ cho phép tài khoản Quản trị viên (SERVER_ADMIN) đăng nhập. Vui lòng sử dụng Bản Client (Client Edition) để đăng nhập.');
          return;
        }
        if (appMode === 'CLIENT' && data.user?.role === 'SERVER_ADMIN') {
          setLoginError('BẢN CLIENT chỉ dành riêng cho Trưởng phòng và Nhân viên làm việc. Tài khoản Quản trị viên (admin) vui lòng đăng nhập trên Bản Máy Chủ (Server Edition).');
          return;
        }
        login(data.token, data.user);
      } else if (res.ok && data?.requires2Fa) {
        setTwoFaTempToken(data.tempToken);
        setIs2FaChallenge(true);
      } else {
        setLoginError(data?.error || 'Đăng nhập không thành công');
      }
    } catch (err: any) {
      if (
        err.message?.includes('Failed to fetch') ||
        err.message?.includes('NetworkError') ||
        err.name === 'TypeError' ||
        err.message?.includes('Unexpected token') ||
        err.message?.includes('not valid JSON') ||
        err.message?.includes('<!doctype') ||
        err.message?.includes('<!DOCTYPE') ||
        err.message?.includes('JSON.parse')
      ) {
        setLoginError(
          appMode === 'SERVER'
            ? 'Không thể kết nối tới Server nội bộ (127.0.0.1:8080). Vui lòng đợi vài giây để máy chủ khởi động hoàn tất.'
            : 'Máy Chủ hiện không phản hồi (Đường link Cloudflare đã hết hạn hoặc Máy Chủ đang tắt). Vui lòng kiểm tra Bản Máy Chủ (Server Edition) đã mở chưa, sau đó bấm "Đổi Server" để dán link mới.'
        );
      } else {
        setLoginError(err.message || 'Lỗi kết nối tới Server');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleVerify2Fa = async (code: string) => {
    setIsVerifying2Fa(true);
    setTwoFaError(null);

    try {
      const res = await fetch(`${serverUrl}/api/auth/2fa/authenticate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-app-edition': appMode,
        },
        body: JSON.stringify({ tempToken: twoFaTempToken, code }),
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch (_jsonErr) {
        if (!res.ok) {
          throw new Error(`Máy Chủ hiện không phản hồi (Mã lỗi ${res.status}). Vui lòng thử lại.`);
        }
      }
      if (res.ok && data?.token) {
        if (appMode === 'SERVER' && data.user?.role !== 'SERVER_ADMIN') {
          setTwoFaError('BẢN MÁY CHỦ (SERVER EDITION) chỉ cho phép tài khoản Quản trị viên (SERVER_ADMIN) đăng nhập.');
          return;
        }
        if (appMode === 'CLIENT' && data.user?.role === 'SERVER_ADMIN') {
          setTwoFaError('BẢN CLIENT chỉ dành riêng cho Trưởng phòng và Nhân viên làm việc.');
          return;
        }
        login(data.token, data.user);
        setIs2FaChallenge(false);
        setTwoFaCode('');
      } else {
        setTwoFaError(data?.error || 'Mã xác thực không hợp lệ');
      }
    } catch (err: any) {
      if (err.message?.includes('Unexpected token') || err.message?.includes('not valid JSON')) {
        setTwoFaError('Không thể kết nối tới Máy Chủ (Link đã hết hạn). Vui lòng bấm Đổi Server.');
      } else {
        setTwoFaError(err.message || 'Lỗi kết nối khi xác thực 2FA');
      }
    } finally {
      setIsVerifying2Fa(false);
    }
  };

  const handleCancel2Fa = () => {
    setIs2FaChallenge(false);
    setTwoFaError(null);
  };

  const handleNewPollNotification = React.useCallback(() => {
    audioNotification.playMessageBeep();
    if (rightPanelTabRef.current !== 'polls') setUnreadPolls((n) => n + 1);
  }, []);

  const handleSelectRoom = (room: any, userState?: any) => {
    setCurrentRoom(room);
    if (userState) {
      setUserRoomState(userState);
    }
    setCurrentView('feed');
  };

  // If unauthenticated: Show Dedicated Isolated Login Portal
  if (!token || !user) {
    if (appMode === 'SERVER') {
      return (
        <ServerLoginPortal
          tunnelUrl={tunnelUrl}
          onLogin={handleLogin}
          onVerify2Fa={handleVerify2Fa}
          isLoggingIn={isLoggingIn}
          loginError={loginError}
          is2FaChallenge={is2FaChallenge}
          twoFaError={twoFaError}
          isVerifying2Fa={isVerifying2Fa}
          onCancel2Fa={handleCancel2Fa}
        />
      );
    }

    return (
      <ClientLoginPortal
        serverUrl={serverUrl}
        connectionStatus={connectionStatus}
        onSetCustomServerUrl={setCustomServerUrl}
        onLogin={handleLogin}
        onVerify2Fa={handleVerify2Fa}
        isLoggingIn={isLoggingIn}
        loginError={loginError}
        is2FaChallenge={is2FaChallenge}
        twoFaError={twoFaError}
        isVerifying2Fa={isVerifying2Fa}
        onCancel2Fa={handleCancel2Fa}
      />
    );
  }

  // Get current view title & emoji for header
  const getCurrentHeaderTitle = () => {
    if (currentView === 'ai_chat') return { emoji: '🤖', title: 'Trợ Lý AI Chatbox — Trò chuyện & Hỗ trợ' };
    if (currentView === 'office') return { emoji: '📑', title: 'Bộ Văn Phòng Office AI (Word • Excel • PowerPoint)' };
    if (currentView === 'colleagues') return { emoji: '👥', title: 'Đồng Nghiệp & Đàm Thoại Trực Tiếp' };
    if (currentView === 'room_management') return { emoji: '🏢', title: 'Quản Lý Danh Sách & Thành Viên Các Phòng' };
    if (currentView === 'admin') return { emoji: '⚙️', title: 'Quản Trị Hệ Thống Server' };
    if (currentView === 'audit') return { emoji: '📊', title: 'Giám Sát An Ninh AI & Audit Logs' };
    if (currentView === 'lunar_calendar') return { emoji: '🗓️', title: 'Lịch Vạn Niên (Ngày Dương & Âm Lịch Việt Nam)' };
    if (currentView === 'calendar') return { emoji: '📅', title: 'Lịch Sự Kiện & Hội Nghị Doanh Nghiệp' };
    if (currentView === 'approvals') return { emoji: '📋', title: 'Trình Ký & Luồng Phê Duyệt Đề Xuất' };
    if (currentView === 'tasks') return { emoji: '🎯', title: 'Bảng Quản Lý Dự Án & Nhiệm Vụ (Kanban)' };
    if (currentView === 'attendance') return { emoji: '⏰', title: 'Điểm Danh Ca Làm Việc & Chấm Công Số' };
    if (currentView === 'vault') return { emoji: '🔐', title: 'Két Mật Khẩu & Bí Mật Dùng Chung' };
    if (currentView === 'analytics') return { emoji: '📊', title: 'Trung Tâm Báo Cáo Điều Hành & AI Digest' };
    if (currentView === 'whiteboard') return { emoji: '🎨', title: `Bảng Vẽ Ý Tưởng: ${currentRoom?.room_name || 'Họp Trực Tuyến'}` };
    if (currentView === 'assets') return { emoji: '💻', title: 'Quản Lý Tài Sản Thiết Bị & Bản Quyền Phần Mềm' };
    if (currentView === 'wiki') return { emoji: '📚', title: 'Thư Viện Kiến Thức & Cẩm Nang Doanh Nghiệp (Wiki)' };
    if (currentView === 'backup') return { emoji: '💾', title: 'Trung Tâm Sao Lưu & Phục Hồi Dữ Liệu An Toàn' };
    if (currentView === 'video') return { emoji: '📹', title: `Hội Nghị Video Call: ${currentRoom?.room_name || 'Phòng Họp'}` };
    if (currentRoom?.is_global === 1) return { emoji: '📢', title: 'Kênh Truyền Chung Toàn Công Ty' };
    return { emoji: '🏢', title: currentRoom ? currentRoom.room_name : 'Bảng Tin Doanh Nghiệp' };
  };

  const headerInfo = getCurrentHeaderTitle();

  return (
    <div className={`flex flex-col h-screen overflow-hidden font-sans ${isMobileLayout ? 'bg-slate-900 text-slate-100' : 'bg-[#f0f9ff] text-sky-950'}`}>
      {/* Top Main Navigation Header (Ultra-Compact Soft Dark Slate on Mobile) */}
      {isMobileLayout ? (
        <header className="pt-safe bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3 py-2 flex items-center justify-between gap-2 shrink-0 z-30 shadow-sm">
          <div className="flex items-center space-x-2 min-w-0 flex-1">
            {mobileTab === 'feed' && currentView !== 'feed' && (
              <button
                type="button"
                onClick={() => {
                  setCurrentView('feed');
                  setMobileTab('hub');
                }}
                className="h-8 w-8 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0 active:scale-95 transition"
                title="Quay lại Tiện ích"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <span
              className="relative flex h-2.5 w-2.5 shrink-0"
              title={isConnected ? 'Đã kết nối máy chủ' : 'Đang kết nối lại...'}
            >
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  isConnected ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  isConnected ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-100 truncate leading-tight">
                {mobileTab === 'rooms'
                  ? 'Phòng Ban & Kênh'
                  : mobileTab === 'chat'
                  ? `Chat • ${currentRoom?.room_name || 'Toàn Công Ty'}`
                  : mobileTab === 'hub'
                  ? 'Trung Tâm Tiện Ích'
                  : mobileTab === 'profile'
                  ? 'Hồ Sơ & Bảo Mật'
                  : currentView === 'attendance'
                  ? 'Điểm Danh Face ID'
                  : currentView === 'ai_chat'
                  ? 'Trợ Lý AI Chatbox'
                  : currentView === 'office'
                  ? 'Office AI'
                  : currentView === 'colleagues'
                  ? 'Đồng Nghiệp'
                  : currentView === 'themes'
                  ? 'Giao Diện & Theme'
                  : currentView === 'buddha_meditation'
                  ? 'Lạy Phật & Thiền 3D'
                  : currentView === 'lunar_calendar'
                  ? 'Lịch Vạn Niên'
                  : currentView === 'calendar'
                  ? 'Lịch Sự Kiện & Họp'
                  : currentView === 'tasks'
                  ? 'Kanban Dự Án'
                  : currentView === 'approvals'
                  ? 'Trình Ký & Đề Xuất'
                  : currentView === 'vault'
                  ? 'Két Mật Khẩu'
                  : currentView === 'wiki'
                  ? 'Cẩm Nang Nội Bộ'
                  : currentView === 'admin'
                  ? 'Quản Trị Tài Khoản'
                  : currentView === 'audit'
                  ? 'Giám Sát An Ninh AI'
                  : currentView === 'analytics'
                  ? 'Báo Cáo Điều Hành AI'
                  : currentView === 'whiteboard'
                  ? 'Bảng Vẽ Ý Tưởng'
                  : currentView === 'assets'
                  ? 'Tài Sản & License IT'
                  : currentView === 'backup'
                  ? 'Sao Lưu & Phục Hồi'
                  : currentView === 'room_management'
                  ? 'Quản Lý Phòng Ban'
                  : currentRoom?.room_name || 'Secure Workspace'}
              </div>
              <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                <span>{isConnected ? 'Online' : 'Đang kết nối...'}</span>
                {latencyMs !== null && <span className="font-mono text-emerald-400">• {latencyMs}ms</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            {mobileTab === 'feed' && currentView === 'feed' && currentRoom && (
              <button
                type="button"
                onClick={handleOpenDepartmentMeet}
                className="h-8 px-2.5 flex items-center space-x-1 rounded-xl bg-sky-500 active:bg-sky-400 text-white text-[11px] font-bold shadow-sm"
                title="Họp phòng ban (Meet)"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Họp</span>
              </button>
            )}
            <NotificationBell
              onNavigate={(view) => {
                setCurrentView(view as any);
                setMobileTab('feed');
              }}
            />
            <LanguageSwitcher variant="compact" />
            <LoginThemeSwitcher compact />
          </div>
        </header>
      ) : (
      <header className="h-14 px-3 md:px-4 bg-white/85 backdrop-blur-xl border-b border-sky-200/80 flex items-center justify-between shrink-0 select-none z-20 shadow-sm shadow-sky-100">
        {/* Left: Brand & Sidebar Toggle */}
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-1.5 text-sky-600 hover:text-sky-900 hover:bg-sky-100 rounded-xl transition"
            title={isSidebarOpen ? 'Thu gọn danh sách phòng' : 'Mở rộng danh sách phòng'}
          >
            {isSidebarOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeft className="w-5 h-5" />}
          </button>

          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-gradient-to-tr from-sky-400 via-cyan-400 to-teal-300 text-white rounded-xl shadow-md shadow-sky-200 gentle-float">
              <Shield className="w-4 h-4" />
            </div>
            <div className="hidden sm:block">
              <span className="font-black text-xs md:text-sm tracking-tight bg-gradient-to-r from-sky-700 via-cyan-700 to-teal-600 bg-clip-text text-transparent">
                SECURE WORKSPACE
              </span>
              <span className="ml-1.5 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-sky-700 shadow-sm">
                v1.0 🫧
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center space-x-2 pl-3 border-l border-sky-200/80">
            <span className="text-sm">{headerInfo.emoji}</span>
            <span className="text-xs font-bold text-sky-900 truncate max-w-xs">
              {headerInfo.title}
            </span>
          </div>
        </div>

        {/* Right Action Bar */}
        <div className="flex items-center space-x-2">
          {/* Back to Feed Button if not in Feed */}
          {currentView !== 'feed' && (
            <button
              onClick={() => setCurrentView('feed')}
              className="px-3 py-1.5 bg-sky-100/90 hover:bg-sky-200 text-sky-800 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition border border-sky-200 shadow-sm"
            >
              <span>⬅️ Bảng tin</span>
            </button>
          )}

          {/* Quick Department Meeting (Meet-style) shortcut if in feed */}
          {currentView === 'feed' && currentRoom && (
            <button
              onClick={handleOpenDepartmentMeet}
              className="px-3 py-1.5 bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-500 hover:to-cyan-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition shadow-sm shadow-sky-200"
              title="Mở phòng Họp Phòng Ban kiểu Meet (Bật/Tắt Cam, Mic, Chia sẻ màn hình, Giơ tay)"
            >
              <Video className="w-3.5 h-3.5 text-white" />
              <span className="hidden sm:inline">Họp phòng ban</span>
            </button>
          )}

          {/* Room Moderation Button */}
          {currentRoom && (user.role === 'SERVER_ADMIN' || userRoomState?.is_moderator) && (
            <button
              onClick={() => setIsModerationOpen(true)}
              className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shadow-sm"
              title="Quản lý thành viên & phân quyền phòng"
            >
              <Users className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden md:inline">Điều hành</span>
            </button>
          )}

          {/* Network Latency HUD & Diagnostics Trigger */}
          <button
            onClick={() => setIsDiagnosticsOpen(true)}
            className="px-2.5 py-1 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-xs font-mono flex items-center space-x-1.5 transition text-sky-800 shadow-sm"
            title="Nhấp để mở Giám Sát Hạ Tầng & Độ Trễ Mạng"
          >
            <span className={`w-2 h-2 rounded-full ${latencyMs === null ? 'bg-slate-400' : latencyMs < 50 ? 'bg-emerald-500 shadow-[0_0_8px_rgb(16,185,129)]' : latencyMs < 150 ? 'bg-amber-500' : 'bg-rose-500'} animate-pulse`} />
            <span className="font-bold text-[11px]">{latencyMs !== null ? `${latencyMs}ms` : 'Ping...'}</span>
          </button>

          {/* Copy Invite Link */}
          <button
            onClick={handleCopyInviteLink}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition border ${
              isLinkCopied
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-sm'
                : 'bg-white hover:bg-sky-50 text-sky-800 border-sky-200 shadow-sm'
            }`}
            title="Sao chép link Cloudflare gửi cho nhân viên / đồng nghiệp"
          >
            {isLinkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5 text-sky-500" />}
            <span className="hidden sm:inline">{isLinkCopied ? 'Đã chép link!' : 'Chép link mời'}</span>
          </button>

          {/* Quick UltraViewer Launch Button */}
          <button
            onClick={() => setIsUltraViewerModalOpen(true)}
            className="px-2.5 py-1 bg-sky-100 hover:bg-sky-200/80 text-sky-800 border border-sky-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition shadow-sm"
            title="Mở bảng UltraViewer điều khiển máy tính từ xa"
          >
            <Monitor className="w-3.5 h-3.5 text-sky-600" />
            <span className="hidden md:inline">UltraViewer</span>
          </button>

          {/* Language Switcher (VI, EN, DE, ZH, JA, KO) */}
          <LanguageSwitcher variant="compact" />

          {/* In-App Live Notification Bell */}
          <NotificationBell onNavigate={(view) => setCurrentView(view)} />

          {/* Toggle Real-Time Chat Sidebar */}
          <button
            onClick={() => setIsChatOpen(!isChatOpen)}
            className={`p-1.5 rounded-xl transition relative ${
              isChatOpen
                ? 'bg-sky-200 text-sky-900 border border-sky-300 shadow-sm'
                : 'text-sky-600 hover:text-sky-900 hover:bg-sky-100'
            }`}
            title={isChatOpen ? 'Ẩn ô trò chuyện' : 'Hiện ô trò chuyện'}
          >
            <MessageSquare className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full" />
          </button>

          {/* Compact Account Dropdown Menu (Password, 2FA, Lock, Logout) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsDesktopUserMenuOpen((v) => !v)}
              className="flex items-center space-x-1.5 px-2.5 py-1 bg-sky-100/80 hover:bg-sky-200/80 border border-sky-200 rounded-xl text-xs shadow-sm transition"
              title="Tài khoản & Bảo mật"
            >
              <span className="font-bold text-sky-900 truncate max-w-[110px]">{user.full_name}</span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-white text-sky-700 border border-sky-200 hidden lg:inline">
                {user.role}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-sky-600" />
            </button>

            {isDesktopUserMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsDesktopUserMenuOpen(false)} />
                <div className="absolute right-0 top-10 z-50 w-56 bg-white border border-sky-200 rounded-2xl shadow-2xl p-1.5 space-y-0.5 text-xs text-slate-700 animate-fade-in">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="font-bold text-slate-900 truncate">{user.full_name}</div>
                    <div className="text-[10px] text-slate-400 font-semibold">{user.role}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDesktopUserMenuOpen(false);
                      setIsChangePasswordOpen(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-sky-50 flex items-center space-x-2.5 text-left font-semibold"
                  >
                    <Key className="w-4 h-4 text-sky-600" />
                    <span>Đổi mật khẩu cá nhân</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDesktopUserMenuOpen(false);
                      setIs2FaModalOpen(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-emerald-50 flex items-center space-x-2.5 text-left font-semibold"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Bảo mật 2 bước (2FA)</span>
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsDesktopUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-rose-50 text-rose-600 flex items-center space-x-2.5 text-left font-bold"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Main Workspace: Mobile Single-Pane + Bottom Nav OR Desktop 3-Column Layout */}
      {isMobileLayout ? (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-900 text-slate-100 pb-16">
          {mobileTab === 'rooms' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <RoomSidebar
                currentRoom={currentRoom}
                onSelectRoom={(room) => {
                  handleSelectRoom(room);
                  setCurrentView('feed');
                  setMobileTab('feed');
                }}
                currentView={currentView}
                onViewChange={(v) => {
                  setCurrentView(v as any);
                  setMobileTab('feed');
                }}
                onOpenSsh={() => {
                  setSelectedPeer({ id: user.id, full_name: 'Remote SSH Target', username: user.username });
                  setActiveSessionId(`ssh_mobile_${Date.now()}`);
                  setIsSshOpen(true);
                }}
                onOpenUltraViewer={() => setIsUltraViewerModalOpen(true)}
                onOpenDrive={() => setIsDriveOpen(true)}
              />
            </div>
          ) : mobileTab === 'chat' ? (
            <div className="flex-1 flex flex-col overflow-hidden bg-slate-900">
              <div className="flex items-center p-2 gap-2 border-b border-slate-700 bg-slate-800 shrink-0">
                <button
                  onClick={() => setRightPanelTab('chat')}
                  className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition ${
                    rightPanelTab === 'chat'
                      ? 'bg-sky-500 text-white shadow'
                      : 'bg-slate-900 text-slate-300 border border-slate-700'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Trò chuyện</span>
                </button>
                <button
                  onClick={() => {
                    setRightPanelTab('polls');
                    setUnreadPolls(0);
                  }}
                  className={`relative flex-1 min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition ${
                    rightPanelTab === 'polls'
                      ? 'bg-sky-500 text-white shadow'
                      : 'bg-slate-900 text-slate-300 border border-slate-700'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Bình chọn</span>
                  {unreadPolls > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                      {unreadPolls}
                    </span>
                  )}
                </button>
              </div>
              <div className={`flex-1 min-h-0 flex-col ${rightPanelTab === 'chat' ? 'flex' : 'hidden'}`}>
                <ChatPanel
                  roomId={currentRoom?.id || 'room_global_broadcast'}
                  isMuted={userRoomState?.is_muted}
                />
              </div>
              <div className={`flex-1 min-h-0 flex-col ${rightPanelTab === 'polls' ? 'flex' : 'hidden'}`}>
                <RoomPollsPanel
                  roomId={currentRoom?.id || 'room_global_broadcast'}
                  isMuted={!!userRoomState?.is_muted}
                  onNewPoll={handleNewPollNotification}
                />
              </div>
            </div>
          ) : mobileTab === 'hub' ? (
            <MobileAppHubView
              userRole={user.role}
              unreadDmCount={unreadDmCount}
              onNavigateView={(view) => {
                setCurrentView(view as any);
                setMobileTab('feed');
              }}
              onOpenUltraViewer={() => setIsUltraViewerModalOpen(true)}
              onOpenDrive={() => setIsDriveOpen(true)}
              onOpenSsh={() => {
                setSelectedPeer({ id: user.id, full_name: 'Remote Enterprise Server', username: user.username });
                setActiveSessionId(`ssh_mobile_${Date.now()}`);
                setIsSshOpen(true);
              }}
            />
          ) : mobileTab === 'profile' ? (
            <MobileProfileView
              user={user}
              serverUrl={serverUrl || ''}
              connectionStatus={connectionStatus}
              latencyMs={latencyMs}
              onSetCustomServerUrl={setCustomServerUrl}
              onRecheckConnection={recheckConnection}
              onOpenUltraViewer={() => setIsUltraViewerModalOpen(true)}
              onOpenAttendance={() => {
                setCurrentView('attendance');
                setMobileTab('feed');
              }}
              onOpenAiChat={() => {
                setCurrentView('ai_chat');
                setMobileTab('feed');
              }}
              onOpenLunarCalendar={() => {
                setCurrentView('lunar_calendar');
                setMobileTab('feed');
              }}
              onOpenBuddhaMeditation={() => {
                setCurrentView('buddha_meditation');
                setMobileTab('feed');
              }}
              onOpenFaceEnroll={() => setIsMobileFaceEnrollOpen(true)}
              faceEnrolled={isFaceEnrolled}
              onOpenChangePassword={() => setIsChangePasswordOpen(true)}
              onOpen2Fa={() => setIs2FaModalOpen(true)}
              onOpenModeration={
                (user.role === 'SERVER_ADMIN' || user.role === 'ROOM_OWNER') && currentRoom
                  ? () => setIsModerationOpen(true)
                  : undefined
              }
              onOpenVideoCall={currentRoom ? () => setCurrentView('video') : undefined}
              onLogout={logout}
            />
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative">
              {currentView === 'ai_chat' ? (
                <AiChatboxView onNavigateView={(v) => setCurrentView(v as any)} />
              ) : currentView === 'office' ? (
                <OfficeSuiteView />
              ) : currentView === 'colleagues' ? (
                <ColleaguesDirectoryView
                  onStartDirectCall={handleStartDirectCall}
                  unreadDmByUser={unreadDmByUser}
                  onClearUnreadDm={clearUnreadDmForUser}
                />
              ) : currentView === 'themes' ? (
                <ThemeStudioView />
              ) : currentView === 'buddha_meditation' ? (
                <BuddhaMeditation3DView />
              ) : currentView === 'lunar_calendar' ? (
                <LunarCalendarView />
              ) : currentView === 'calendar' ? (
                <CompanyCalendarView
                  onJoinMeetingRoom={(roomId) => {
                    setCurrentRoom({ id: roomId, room_name: 'Phòng Hội Nghị Trực Tuyến' });
                    setActiveCallSession({
                      roomId,
                      roomName: 'Phòng Hội Nghị Trực Tuyến',
                      initialVideoOff: false,
                      meetingType: 'department',
                    });
                    setCurrentView('video');
                  }}
                />
              ) : currentView === 'approvals' ? (
                <ApprovalWorkflowView />
              ) : currentView === 'tasks' ? (
                <ProjectTaskBoardView />
              ) : currentView === 'attendance' ? (
                <RemoteAttendanceView />
              ) : currentView === 'vault' ? (
                <SharedVaultView />
              ) : currentView === 'wiki' ? (
                <KnowledgeBaseView />
              ) : currentView === 'admin' ? (
                <AdminDashboard />
              ) : currentView === 'audit' ? (
                <LiveAuditMonitor />
              ) : currentView === 'analytics' ? (
                <ExecutiveDashboardView />
              ) : currentView === 'whiteboard' ? (
                <InteractiveWhiteboardView
                  roomId={currentRoom?.id || 'room_global_broadcast'}
                  roomName={currentRoom?.room_name || 'Phòng Họp Trực Tuyến'}
                />
              ) : currentView === 'assets' ? (
                <ItAssetManagementView />
              ) : currentView === 'backup' ? (
                <BackupManagementView />
              ) : currentView === 'room_management' ? (
                <RoomManagementView
                  onSelectRoom={(room) => {
                    handleSelectRoom(room);
                    setCurrentView('feed');
                  }}
                />
              ) : (
                <DepartmentFeed
                  roomId={currentRoom?.is_global === 1 ? null : currentRoom?.id || null}
                  roomName={currentRoom ? currentRoom.room_name : 'Kênh Truyền Chung Toàn Công Ty'}
                  roomOwnerId={currentRoom?.owner_id || null}
                  onOpenCalendar={() => setCurrentView('calendar')}
                />
              )}
            </div>
          )}

          <MobileBottomNav
            activeTab={mobileTab}
            onSelectTab={(tab) => {
              setMobileTab(tab);
              if (tab === 'feed') {
                setCurrentView('feed');
              }
              if (tab === 'chat') {
                setUnreadChatCount(0);
                setInAppMessageBanner(null);
              }
            }}
            unreadBadge={unreadPolls + unreadChatCount}
            unreadHubBadge={unreadDmCount}
          />
        </div>
      ) : (
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Room & Department Sidebar */}
        {isSidebarOpen && (
          <RoomSidebar
            currentRoom={currentRoom}
            onSelectRoom={handleSelectRoom}
            currentView={currentView}
            onViewChange={setCurrentView}
            onOpenSsh={() => {
              setSelectedPeer({ id: user.id, full_name: 'Local Shell / Remote Host', username: user.username });
              setActiveSessionId(`ssh_local_${Date.now()}`);
              setIsSshOpen(true);
            }}
            onOpenUltraViewer={() => {
              setIsUltraViewerModalOpen(true);
            }}
            onOpenDrive={() => setIsDriveOpen(true)}
            unreadDmCount={unreadDmCount}
          />
        )}

        {/* Center Column: General Event Feed & Workspace Content */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0 bg-gradient-to-b from-[#f0f9ff] via-[#e8f4fc] to-[#f4fbff] relative">
          {/* Real-time Department Meeting (Meet) Bar for Room */}
          {currentRoom && (
            <VoiceLoungeBar
              roomId={currentRoom.id}
              roomName={currentRoom.room_name}
              onOpenVideoCall={handleOpenDepartmentMeet}
            />
          )}

          {currentView === 'ai_chat' && (
            <AiChatboxView onNavigateView={(v) => setCurrentView(v as any)} />
          )}

          {currentView === 'office' && <OfficeSuiteView />}

          {currentView === 'colleagues' && (
            <ColleaguesDirectoryView
              onStartDirectCall={handleStartDirectCall}
              unreadDmByUser={unreadDmByUser}
              onClearUnreadDm={clearUnreadDmForUser}
            />
          )}

          {currentView === 'themes' && <ThemeStudioView />}
          {currentView === 'buddha_meditation' && <BuddhaMeditation3DView />}
          {currentView === 'lunar_calendar' && <LunarCalendarView />}

          {currentView === 'feed' && (
            <DepartmentFeed
              roomId={currentRoom?.is_global === 1 ? null : currentRoom?.id || null}
              roomName={currentRoom ? currentRoom.room_name : 'Kênh Truyền Chung Toàn Công Ty'}
              roomOwnerId={currentRoom?.owner_id || null}
              onOpenCalendar={() => setCurrentView('calendar')}
            />
          )}

          {currentView === 'calendar' && (
            <CompanyCalendarView
              onJoinMeetingRoom={(roomId) => {
                setCurrentRoom({ id: roomId, room_name: 'Phòng Hội Nghị Trực Tuyến' });
                setActiveCallSession({
                  roomId,
                  roomName: 'Phòng Hội Nghị Trực Tuyến',
                  initialVideoOff: false,
                  meetingType: 'department',
                });
                setCurrentView('video');
              }}
            />
          )}

          {currentView === 'approvals' && <ApprovalWorkflowView />}
          {currentView === 'tasks' && <ProjectTaskBoardView />}
          {currentView === 'attendance' && <RemoteAttendanceView />}
          {currentView === 'vault' && <SharedVaultView />}
          {currentView === 'analytics' && <ExecutiveDashboardView />}
          {currentView === 'whiteboard' && (
            <InteractiveWhiteboardView
              roomId={currentRoom?.is_global === 1 ? null : currentRoom?.id || null}
              roomName={currentRoom ? currentRoom.room_name : 'Toàn Công Ty'}
            />
          )}
          {currentView === 'assets' && <ItAssetManagementView />}
          {currentView === 'wiki' && <KnowledgeBaseView />}
          {currentView === 'backup' && <BackupManagementView />}

          {currentView === 'admin' && <AdminDashboard />}
          {currentView === 'audit' && <LiveAuditMonitor />}
          {currentView === 'room_management' && (
            <RoomManagementView
              onSelectRoom={(room) => {
                handleSelectRoom(room);
                setCurrentView('feed');
              }}
            />
          )}
        </div>

        {/* Right Column: Real-Time Chat Panel */}
        {isChatOpen && (
          <div className="w-80 md:w-88 h-full shrink-0 flex flex-col border-l border-sky-200/80 bg-white/80 backdrop-blur-xl transition-all duration-200 shadow-sm">
            {/* Chat / Polls tab switcher */}
            <div className="flex items-center p-1.5 gap-1 border-b border-sky-200/80 shrink-0 bg-sky-50/70">
              <button
                onClick={() => setRightPanelTab('chat')}
                className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center space-x-1.5 transition ${
                  rightPanelTab === 'chat'
                    ? 'bg-gradient-to-r from-sky-400 to-cyan-400 text-white shadow-md shadow-sky-200'
                    : 'text-sky-700 hover:text-sky-950 hover:bg-sky-100'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Trò chuyện</span>
              </button>
              <button
                onClick={() => {
                  setRightPanelTab('polls');
                  setUnreadPolls(0);
                }}
                className={`relative flex-1 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center space-x-1.5 transition ${
                  rightPanelTab === 'polls'
                    ? 'bg-gradient-to-r from-sky-400 to-cyan-400 text-white shadow-md shadow-sky-200'
                    : 'text-sky-700 hover:text-sky-950 hover:bg-sky-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Bình chọn</span>
                {unreadPolls > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center animate-bounce">
                    {unreadPolls}
                  </span>
                )}
              </button>
            </div>

            {/* Both panels stay mounted so the chat socket subscription & history are preserved */}
            <div className={`flex-1 min-h-0 flex-col ${rightPanelTab === 'chat' ? 'flex' : 'hidden'}`}>
              <ChatPanel
                roomId={currentRoom?.id || 'room_global_broadcast'}
                isMuted={userRoomState?.is_muted}
              />
            </div>
            <div className={`flex-1 min-h-0 flex-col ${rightPanelTab === 'polls' ? 'flex' : 'hidden'}`}>
              <RoomPollsPanel
                roomId={currentRoom?.id || 'room_global_broadcast'}
                isMuted={!!userRoomState?.is_muted}
                onNewPoll={handleNewPollNotification}
              />
            </div>
          </div>
        )}
      </div>
      )}

      {/* Persistent Active Call Layer — Automatically shrinks into a live Floating Call Bubble when switching tabs/views! */}
      {activeCallSession && (
        <VideoCallGrid
          roomId={activeCallSession.roomId}
          roomName={activeCallSession.roomName}
          currentUser={user}
          isForceMutedByModerator={activeCallSession.meetingType === 'department' ? userRoomState?.is_muted : false}
          initialVideoOff={activeCallSession.initialVideoOff}
          meetingType={activeCallSession.meetingType}
          targetUserId={activeCallSession.targetUserId}
          socket={socket}
          isMinimized={currentView !== 'video' || (isMobileLayout && mobileTab !== 'feed')}
          onMinimize={() => {
            setCurrentView('feed');
          }}
          onExpand={() => {
            setCurrentView('video');
            if (isMobileLayout) setMobileTab('feed');
          }}
          onLeave={() => {
            setActiveCallSession(null);
            if (currentView === 'video') setCurrentView('feed');
          }}
        />
      )}

      {/* Network Diagnostics HUD Modal */}
      <NetworkDiagnosticsModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setIsDiagnosticsOpen(false)}
        latencyMs={latencyMs}
        onRefreshLatency={measureLatency}
      />

      {/* Workspace File Drive Modal */}
      <WorkspaceDriveModal
        isOpen={isDriveOpen}
        onClose={() => setIsDriveOpen(false)}
      />

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />

      {/* Remote Tools Modals */}
      {isSshOpen && selectedPeer && (
        <SshTerminalModal
          sessionId={activeSessionId}
          targetClient={selectedPeer}
          isOpen={isSshOpen}
          onClose={() => setIsSshOpen(false)}
          socket={socket}
        />
      )}

      {/* UltraViewer ID & Password Remote Control Modal */}
      <UltraViewerModal
        isOpen={isUltraViewerModalOpen}
        onClose={() => setIsUltraViewerModalOpen(false)}
        serverUrl={serverUrl || ''}
        token={token || ''}
        currentUser={user}
        onConnect={(targetClient, targetSocketId, partnerId) => {
          setSelectedPeer(targetClient);
          setUltraTargetSocketId(targetSocketId);
          setUltraPartnerId(partnerId);
          setIsUltraViewerModalOpen(false);
          setIsUltraViewerOpen(true);
        }}
      />

      {isUltraViewerOpen && selectedPeer && (
        <UltraViewerCanvas
          sessionId={`desk_${Date.now()}`}
          targetClient={selectedPeer}
          targetSocketId={ultraTargetSocketId || socket?.id || ''}
          partnerId={ultraPartnerId}
          isOpen={isUltraViewerOpen}
          onClose={() => {
            setIsUltraViewerOpen(false);
            setSelectedPeer(null);
            setUltraTargetSocketId('');
            setUltraPartnerId('');
          }}
          socket={socket}
        />
      )}

      {/* Target Host Agent: Desktop ONLY (Disabled on Android Mobile Companion) */}
      {!isMobileApp && <UltraViewerHostAgent socket={socket} currentUser={user} />}

      {isModerationOpen && currentRoom && (
        <RoomModerationBar
          roomId={currentRoom.id}
          roomName={currentRoom.room_name}
          isOpen={isModerationOpen}
          onClose={() => setIsModerationOpen(false)}
        />
      )}

      {/* Screen Lock Shield disabled across all editions */}

      {/* Two-Factor Authentication Setup Modal */}
      <TwoFactorSetupModal
        isOpen={is2FaModalOpen}
        onClose={() => setIs2FaModalOpen(false)}
      />

      {/* Mobile Profile Face ID Enrollment Modal */}
      <FaceEnrollModal
        isOpen={isMobileFaceEnrollOpen}
        onClose={() => setIsMobileFaceEnrollOpen(false)}
        serverUrl={serverUrl || ''}
        token={token || ''}
        onEnrolled={refreshFaceEnrollStatus}
      />

      {/* Mobile In-App Heads-Up Message Banner (Balanced Native Pill Card) */}
      {isMobileLayout && inAppMessageBanner && (
        <div className="fixed top-2 inset-x-3 pt-safe z-[9997] animate-fade-in">
          <div className="p-2.5 pl-3 rounded-2xl bg-slate-900/95 border border-sky-400/45 text-slate-100 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => {
                const isDirect = inAppMessageBanner.isDirect;
                setInAppMessageBanner(null);
                setUnreadChatCount(0);
                if (isDirect) {
                  setCurrentView('colleagues');
                  setMobileTab('feed');
                } else {
                  setMobileTab('chat');
                }
              }}
              className="flex items-center space-x-2.5 min-w-0 flex-1 text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0 text-base">
                💬
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-sky-300 truncate">
                  {inAppMessageBanner.senderName}
                </div>
                <div className="text-[11px] text-slate-200 truncate leading-snug">
                  {inAppMessageBanner.content}
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-sky-500/15 text-[10px] font-bold text-sky-300 shrink-0">
                Xem
              </span>
            </button>
            <button
              type="button"
              onClick={() => setInAppMessageBanner(null)}
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-white flex items-center justify-center shrink-0"
              title="Đóng thông báo"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Incoming Direct Colleague Call Screen (Full-Screen Native-Style on Mobile & Sleek Card on Desktop) */}
      {incomingDirectCall && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/90 backdrop-blur-xl p-4 pt-safe pb-safe">
          <div className="w-full max-w-sm bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 border border-slate-700/80 rounded-[36px] p-7 shadow-2xl text-center flex flex-col justify-between min-h-[420px] animate-fade-in">
            {/* Top Call Type Pill */}
            <div className="flex justify-center">
              <span className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>
                  {incomingDirectCall.callType === 'video'
                    ? '📹 Cuộc gọi thấy mặt đến'
                    : '📞 Cuộc đàm thoại đến'}
                </span>
              </span>
            </div>

            {/* Center Caller Avatar with Pulsing Call Rings & Info */}
            <div className="my-6 flex flex-col items-center space-y-4">
              <div className="relative flex items-center justify-center">
                <span className="absolute w-32 h-32 rounded-full bg-sky-500/15 animate-ping" />
                <span className="absolute w-28 h-28 rounded-full border-2 border-sky-400/30" />
                <div className="relative w-24 h-24 rounded-full bg-gradient-to-tr from-sky-500 via-cyan-400 to-teal-400 p-1 shadow-2xl shadow-sky-500/30">
                  <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-3xl font-black text-sky-300">
                    {incomingDirectCall.caller.full_name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-xl font-black text-slate-100 tracking-tight">
                  {incomingDirectCall.caller.full_name}
                </h3>
                <div className="pt-1">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-800 border border-slate-700 text-sky-300">
                    🏢 {incomingDirectCall.caller.department || 'Nội bộ'}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Large Ergonomic Decline / Accept Call Buttons */}
            <div className="grid grid-cols-2 gap-4 pt-2">
              <button
                type="button"
                onClick={() => {
                  socket?.emit('call:direct_decline', {
                    targetUserId: incomingDirectCall.caller.id,
                    callRoomId: incomingDirectCall.callRoomId,
                  });
                  setIncomingDirectCall(null);
                }}
                className="min-h-[58px] py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-sm font-black flex flex-col items-center justify-center space-y-0.5 shadow-lg shadow-rose-950/60 transition"
              >
                <span className="text-base">✕</span>
                <span>Từ chối</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const call = incomingDirectCall;
                  setIncomingDirectCall(null);
                  setActiveCallSession({
                    roomId: call.callRoomId,
                    roomName: `${call.caller.full_name} (${call.caller.department || 'Nội bộ'})`,
                    initialVideoOff: call.callType === 'voice',
                    meetingType: call.callType === 'voice' ? 'direct_voice' : 'direct_video',
                    targetUserId: call.caller.id,
                  });
                  setCurrentView('video');
                }}
                className="min-h-[58px] py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-95 text-white text-sm font-black flex flex-col items-center justify-center space-y-0.5 shadow-lg shadow-emerald-950/60 transition"
              >
                <span className="text-base">{incomingDirectCall.callType === 'video' ? '📹' : '📞'}</span>
                <span>Nhận cuộc gọi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call Status Toast (Ended / Declined / Offline) */}
      {callStatusToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-rose-500/40 text-slate-100 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center space-x-2 animate-fade-in">
          <span className="w-2 h-2 rounded-full bg-rose-400" />
          <span>{callStatusToast}</span>
        </div>
      )}

      {/* Global Animated Theme Hanging Ornaments & Corner Frames */}
      <ThemeAmbientDecor isMobile={isMobileLayout} />

      {/* Cute Floating Animated Multitasking AI Bubble on Right Side */}
      <FloatingAiBubble
        currentView={currentView}
        onNavigateView={(v) => {
          setCurrentView(v as any);
          setMobileTab('feed');
        }}
      />

      {/* Live OTA Auto-Update Toast Banner */}
      {isOtaUpdating && otaUpdateMessage && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-[9999] max-w-sm px-4 py-3 rounded-2xl bg-slate-900/95 border border-sky-500/50 text-sky-100 shadow-2xl backdrop-blur-md flex items-center space-x-3 animate-fade-in">
          <span className="w-3 h-3 rounded-full bg-sky-400 animate-ping shrink-0" />
          <div className="text-xs leading-snug">
            <div className="font-bold text-sky-300">🚀 Tự động cập nhật phiên bản mới</div>
            <div className="text-slate-300">{otaUpdateMessage}</div>
          </div>
        </div>
      )}
    </div>
  );
};
