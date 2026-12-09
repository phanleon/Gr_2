import { Server, Socket } from 'socket.io';
import { getUserById, getUserRoomPermission, getRoomById } from '../db/database';
import { logActivity } from '../middleware/auditLogger';
import { connectedUserSockets } from './chatSocket';

export const FREE_STUN_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
];

// Shared Multiplayer 3D Buddhist Sanctuary Hall state
const sanctuaryParticipants = new Map<
  string,
  {
    socketId: string;
    userId: string;
    fullName: string;
    x: number;
    z: number;
    facing: 'up' | 'down' | 'left' | 'right';
    pose: 'standing' | 'walking' | 'meditating' | 'bowing' | 'incense';
    seatId: number | null;
    robeColor: string;
    bowCount: number;
    meditateSeconds: number;
    statusText: string;
    joinedAt: string;
  }
>();

const SANCTUARY_ROBE_COLORS = ['#607d94', '#5c7c99', '#64829e', '#58768f', '#6b8aa6', '#5a7891'];

export function registerSignalingSocket(io: Server) {
  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user;
    if (!user) return;

    // 1. Join Video / Voice Call Room (supports both Department Meet rooms & 1-1 Direct Colleague Calls)
    socket.on('webrtc:join_call', ({ roomId }: { roomId: string }) => {
      const isDirectCall = typeof roomId === 'string' && roomId.startsWith('dm_call_');
      let isMuted = false;

      if (!isDirectCall) {
        const room = getRoomById(roomId);
        if (!room) return;

        const perm = room.is_global !== 1 && user.role !== 'SERVER_ADMIN' && room.owner_id !== user.id
          ? getUserRoomPermission(roomId, user.id)
          : null;

        isMuted = perm ? perm.is_muted === 1 : false;
      }

      socket.join(`call_room_${roomId}`);
      console.log(`[Signaling] ${user.username} joined call in room_${roomId} (Muted: ${isMuted})`);

      // Notify others in room
      socket.to(`call_room_${roomId}`).emit('webrtc:peer_joined', {
        peerId: user.id,
        peerName: user.full_name,
        peerRole: user.role,
        socketId: socket.id,
        isMuted,
      });

      // Send list of current peers in room to caller
      const roomSockets = io.sockets.adapter.rooms.get(`call_room_${roomId}`);
      const peers: any[] = [];
      if (roomSockets) {
        for (const sId of roomSockets) {
          if (sId !== socket.id) {
            const peerSock = io.sockets.sockets.get(sId);
            const peerUser = (peerSock as any)?.user;
            if (peerUser) {
              const peerPerm = isDirectCall ? null : getUserRoomPermission(roomId, peerUser.id);
              peers.push({
                peerId: peerUser.id,
                peerName: peerUser.full_name,
                peerRole: peerUser.role,
                socketId: sId,
                isMuted: peerPerm?.is_muted === 1,
              });
            }
          }
        }
      }

      socket.emit('webrtc:current_peers', { peers, isMuted });
    });

    // 1b. Meet-style live state sync (Hand Raise, Mic/Camera state)
    socket.on('webrtc:peer_state', ({ roomId, isMuted, isVideoOff, isHandRaised }: any) => {
      socket.to(`call_room_${roomId}`).emit('webrtc:peer_state', {
        socketId: socket.id,
        peerId: user.id,
        isMuted,
        isVideoOff,
        isHandRaised,
      });
    });

    // 1c. 1-1 Direct Call Invite & Decline (from Colleagues Directory)
    socket.on(
      'call:direct_invite',
      ({ targetUserId, callRoomId, callType }: { targetUserId: string; callRoomId: string; callType: 'voice' | 'video' }) => {
        const targetSockets = connectedUserSockets.get(targetUserId);
        if (!targetSockets || targetSockets.size === 0) {
          socket.emit('call:direct_offline', { targetUserId, message: 'Đồng nghiệp hiện đang ngoại tuyến.' });
          return;
        }
        const callerRecord = getUserById(user.id);
        for (const ts of targetSockets) {
          ts.emit('call:direct_incoming', {
            callRoomId,
            callType,
            caller: {
              id: user.id,
              full_name: user.full_name,
              username: user.username,
              role: user.role,
              department: callerRecord?.department || 'Nội bộ',
            },
          });
        }
      }
    );

    socket.on('call:direct_decline', ({ targetUserId, callRoomId }: { targetUserId: string; callRoomId: string }) => {
      const targetSockets = connectedUserSockets.get(targetUserId);
      if (targetSockets) {
        for (const ts of targetSockets) {
          ts.emit('call:direct_declined', {
            callRoomId,
            declinedByName: user.full_name,
          });
        }
      }
    });

    // 1d. 1-1 Direct Call Immediate Hangup / Cancel (ends call on BOTH sides immediately)
    socket.on('call:direct_end', ({ targetUserId, callRoomId }: { targetUserId?: string; callRoomId: string }) => {
      const payload = {
        callRoomId,
        endedById: user.id,
        endedByName: user.full_name,
      };
      if (callRoomId) {
        socket.to(`call_room_${callRoomId}`).emit('call:direct_ended', payload);
        socket.leave(`call_room_${callRoomId}`);
      }
      if (targetUserId) {
        const targetSockets = connectedUserSockets.get(targetUserId);
        if (targetSockets) {
          for (const ts of targetSockets) {
            ts.emit('call:direct_ended', payload);
          }
        }
      }
    });

    // 2. Leave Video Call
    socket.on('webrtc:leave_call', ({ roomId }: { roomId: string }) => {
      socket.leave(`call_room_${roomId}`);
      socket.to(`call_room_${roomId}`).emit('webrtc:peer_left', {
        peerId: user.id,
        socketId: socket.id,
      });
      if (typeof roomId === 'string' && roomId.startsWith('dm_call_')) {
        socket.to(`call_room_${roomId}`).emit('call:direct_ended', {
          callRoomId: roomId,
          endedById: user.id,
          endedByName: user.full_name,
        });
      }
    });

    // 2b. Handle abrupt disconnect / app close during a call or sanctuary session
    socket.on('disconnecting', () => {
      if (sanctuaryParticipants.has(socket.id)) {
        sanctuaryParticipants.delete(socket.id);
        socket.to('buddha_sanctuary_hall').emit('sanctuary:peer_left', { socketId: socket.id });
      }
      for (const room of socket.rooms) {
        if (room.startsWith('call_room_')) {
          const callRoomId = room.slice('call_room_'.length);
          socket.to(room).emit('webrtc:peer_left', {
            peerId: user.id,
            socketId: socket.id,
          });
          if (callRoomId.startsWith('dm_call_')) {
            socket.to(room).emit('call:direct_ended', {
              callRoomId,
              endedById: user.id,
              endedByName: user.full_name,
            });
          }
        }
      }
    });

    // 2c. Shared Multiplayer 3D Buddhist Sanctuary (Lạy Phật & Tọa Thiền chung phòng)
    socket.on(
      'sanctuary:join',
      (initial?: {
        x?: number;
        z?: number;
        facing?: any;
        pose?: any;
        seatId?: number | null;
        bowCount?: number;
        meditateSeconds?: number;
        statusText?: string;
      }) => {
        socket.join('buddha_sanctuary_hall');
        const colorIndex =
          Math.abs(
            String(user.id || socket.id)
              .split('')
              .reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
          ) % SANCTUARY_ROBE_COLORS.length;

        const entry = {
          socketId: socket.id,
          userId: user.id,
          fullName: user.full_name || user.username || 'Phật Tử',
          x: typeof initial?.x === 'number' ? initial.x : 0,
          z: typeof initial?.z === 'number' ? initial.z : 2.55,
          facing: (initial?.facing || 'up') as 'up' | 'down' | 'left' | 'right',
          pose: (initial?.pose || 'standing') as 'standing' | 'walking' | 'meditating' | 'bowing' | 'incense',
          seatId: initial?.seatId ?? null,
          robeColor: SANCTUARY_ROBE_COLORS[colorIndex],
          bowCount: typeof initial?.bowCount === 'number' ? initial.bowCount : 0,
          meditateSeconds: typeof initial?.meditateSeconds === 'number' ? initial.meditateSeconds : 0,
          statusText: typeof initial?.statusText === 'string' ? initial.statusText.slice(0, 60) : '🪷 Cầu bình an',
          joinedAt: new Date().toISOString(),
        };
        sanctuaryParticipants.set(socket.id, entry);

        // Send all current participants to the newly joined user
        socket.emit('sanctuary:state', {
          participants: Array.from(sanctuaryParticipants.values()),
        });
        // Notify others in hall
        socket.to('buddha_sanctuary_hall').emit('sanctuary:peer_update', entry);
      }
    );

    socket.on(
      'sanctuary:update',
      (patch: {
        x?: number;
        z?: number;
        facing?: any;
        pose?: any;
        seatId?: number | null;
        bowCount?: number;
        meditateSeconds?: number;
        statusText?: string;
      }) => {
        const existing = sanctuaryParticipants.get(socket.id);
        if (!existing) return;
        if (typeof patch.x === 'number') existing.x = patch.x;
        if (typeof patch.z === 'number') existing.z = patch.z;
        if (patch.facing) existing.facing = patch.facing;
        if (patch.pose) existing.pose = patch.pose;
        if (patch.seatId !== undefined) existing.seatId = patch.seatId;
        if (typeof patch.bowCount === 'number') existing.bowCount = patch.bowCount;
        if (typeof patch.meditateSeconds === 'number') existing.meditateSeconds = patch.meditateSeconds;
        if (typeof patch.statusText === 'string') existing.statusText = patch.statusText.slice(0, 60);
        socket.to('buddha_sanctuary_hall').emit('sanctuary:peer_update', existing);
      }
    );

    socket.on('sanctuary:incense_lit', () => {
      socket.to('buddha_sanctuary_hall').emit('sanctuary:incense_lit', {
        byName: user.full_name || user.username || 'Phật Tử',
      });
    });

    socket.on('sanctuary:leave', () => {
      socket.leave('buddha_sanctuary_hall');
      if (sanctuaryParticipants.has(socket.id)) {
        sanctuaryParticipants.delete(socket.id);
        socket.to('buddha_sanctuary_hall').emit('sanctuary:peer_left', { socketId: socket.id });
      }
    });

    // 3. WebRTC SDP Offer Relay
    socket.on('webrtc:offer', ({ toSocketId, offer, type }: { toSocketId: string; offer: any; type?: string }) => {
      io.to(toSocketId).emit('webrtc:offer', {
        fromSocketId: socket.id,
        fromUserId: user.id,
        fromUserName: user.full_name,
        offer,
        type: type || 'call',
      });
    });

    // 4. WebRTC SDP Answer Relay
    socket.on('webrtc:answer', ({ toSocketId, answer }: { toSocketId: string; answer: any }) => {
      io.to(toSocketId).emit('webrtc:answer', {
        fromSocketId: socket.id,
        fromUserId: user.id,
        answer,
      });
    });

    // 5. ICE Candidate Relay
    socket.on('webrtc:ice_candidate', ({ toSocketId, candidate }: { toSocketId: string; candidate: any }) => {
      io.to(toSocketId).emit('webrtc:ice_candidate', {
        fromSocketId: socket.id,
        candidate,
      });
    });

    // 5b. Tier-3 Ultra-Low-Latency WSS Binary Media Relay (100% works across 4G CGNAT & strict firewalls!)
    // Uses volatile emit so slow links drop stale frames instead of building latency queues.
    socket.on('webrtc:relay_audio', ({ roomId, sr, pcm }: { roomId: string; sr?: number; pcm: any }) => {
      if (!roomId || !pcm) return;
      socket.volatile.to(`call_room_${roomId}`).emit('webrtc:relay_audio', {
        fromSocketId: socket.id,
        fromUserName: user.full_name,
        sr: sr || 16000,
        pcm,
      });
    });

    socket.on('webrtc:relay_video', ({ roomId, frame }: { roomId: string; frame: string }) => {
      if (!roomId || !frame) return;
      socket.volatile.to(`call_room_${roomId}`).emit('webrtc:relay_video', {
        fromSocketId: socket.id,
        fromUserName: user.full_name,
        frame,
      });
    });

    // 6. UltraViewer Remote Desktop Signaling
    socket.on('desktop:start_remote_session', ({ targetSocketId, partnerId }: { targetSocketId: string; partnerId?: string }) => {
      io.to(targetSocketId).emit('desktop:start_remote_session', {
        operatorSocketId: socket.id,
        operator: {
          id: user.id,
          username: user.username,
          full_name: user.full_name,
          role: user.role,
        },
        partnerId,
      });
      logActivity(user, 'DESKTOP_SESSION_INITIATED', { targetSocketId, partnerId }, socket.handshake.address, 'LOW');
    });

    socket.on('desktop:request_control', ({ targetClientId }: { targetClientId: string }) => {
      const targetSockets = connectedUserSockets.get(targetClientId);
      if (!targetSockets || targetSockets.size === 0) {
        return socket.emit('desktop:error', { message: 'Máy trạm đích ngoại tuyến' });
      }

      const targetSocket = Array.from(targetSockets)[0];
      const sessionId = `desk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      targetSocket.emit('desktop:control_requested', {
        sessionId,
        operator: {
          id: user.id,
          username: user.username,
          full_name: user.full_name,
          role: user.role,
        },
      });

      logActivity(user, 'DESKTOP_CONTROL_REQUESTED', { sessionId, targetClientId }, socket.handshake.address, 'LOW');
      socket.emit('desktop:session_pending', { sessionId });
    });

    socket.on('desktop:accept_control', ({ sessionId, operatorSocketId }: { sessionId: string; operatorSocketId: string }) => {
      io.to(operatorSocketId).emit('desktop:control_accepted', {
        sessionId,
        targetSocketId: socket.id,
      });
      logActivity(user, 'DESKTOP_CONTROL_ACCEPTED', { sessionId }, socket.handshake.address, 'LOW');
    });

    // Remote mouse & keyboard input relay
    socket.on('desktop:input_event', ({ targetSocketId, event }: { targetSocketId: string; event: any }) => {
      io.to(targetSocketId).emit('desktop:input_event', event);
    });

    // Frame fallback relay (volatile = automatically drops stale frames if network congested -> ZERO bufferbloat!)
    socket.on('desktop:frame_data', ({ operatorSocketId, frameBase64, timestamp }: { operatorSocketId: string; frameBase64: string; timestamp: number }) => {
      io.to(operatorSocketId).volatile.emit('desktop:frame_data', { frameBase64, timestamp });
    });

    // Backpressure ACK: Viewer confirms frame rendered -> Host immediately sends next fresh frame
    socket.on('desktop:frame_ack', ({ targetSocketId, timestamp }: { targetSocketId: string; timestamp?: number }) => {
      if (targetSocketId) {
        io.to(targetSocketId).volatile.emit('desktop:frame_ack', { timestamp: timestamp || Date.now() });
      }
    });

    // UltraViewer Pro: Clipboard sync
    socket.on('desktop:clipboard_sync', ({ targetSocketId, text }: { targetSocketId: string; text: string }) => {
      io.to(targetSocketId).emit('desktop:clipboard_sync', { text, from: user.username });
    });

    // UltraViewer Pro: Quality / FPS adjustment
    socket.on('desktop:quality_change', ({ targetSocketId, quality, fps }: { targetSocketId: string; quality: 'low' | 'medium' | 'high'; fps: number }) => {
      io.to(targetSocketId).emit('desktop:quality_change', { quality, fps });
    });

    // UltraViewer Pro: Remote File Transfer during session
    socket.on('desktop:file_transfer', ({ targetSocketId, fileData, fileName, fileSize }: { targetSocketId: string; fileData: string; fileName: string; fileSize: number }) => {
      io.to(targetSocketId).emit('desktop:file_transfer', {
        from: user.full_name,
        fileName,
        fileSize,
        fileData,
      });
      logActivity(user, 'DESKTOP_FILE_TRANSFERRED', { fileName, fileSize }, socket.handshake.address, 'LOW');
    });

    // Emergency disconnect / Session terminate
    socket.on('desktop:terminate_control', ({ targetSocketId, sessionId }: { targetSocketId: string; sessionId?: string }) => {
      io.to(targetSocketId).emit('desktop:terminate_control', { sessionId });
      logActivity(user, 'DESKTOP_CONTROL_TERMINATED', { sessionId }, socket.handshake.address, 'LOW');
    });
  });
}

