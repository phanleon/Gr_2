const envTurnUrl = (import.meta as any)?.env?.VITE_TURN_URL;
const envTurnUser = (import.meta as any)?.env?.VITE_TURN_USERNAME;
const envTurnCred = (import.meta as any)?.env?.VITE_TURN_CREDENTIAL;

export const FREE_STUN_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.cloudflare.com:3478',
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
      'stun:openrelay.metered.ca:80',
    ],
  },
  ...(envTurnUrl
    ? [
        {
          urls: String(envTurnUrl)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          username: envTurnUser || undefined,
          credential: envTurnCred || undefined,
        },
      ]
    : [
        // Public TURN relay fallback so 4G <-> Wi-Fi & Symmetric NAT calls always connect!
        {
          urls: [
            'turn:openrelay.metered.ca:80',
            'turn:openrelay.metered.ca:443',
            'turn:openrelay.metered.ca:443?transport=tcp',
          ],
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
      ]),
];

/**
 * Ultra-Low Latency WebRTC PeerConnection configuration:
 * - max-bundle: multiplexes audio + video + data over a single ICE transport (faster setup, lower jitter)
 * - require rtcpMux: eliminates separate RTCP port negotiation
 * - iceCandidatePoolSize: pre-gathers ICE candidates immediately for near-instant connection
 */
export const LOW_LATENCY_RTC_CONFIG: RTCConfiguration = {
  iceServers: FREE_STUN_SERVERS,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
  iceCandidatePoolSize: 10,
};

/**
 * Fetch dynamic STUN/TURN ICE configuration from backend (supports runtime TURN credentials via server .env)
 */
export async function fetchDynamicRtcConfig(
  serverUrl?: string | null,
  token?: string | null
): Promise<RTCConfiguration> {
  if (!serverUrl || !token) return LOW_LATENCY_RTC_CONFIG;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${serverUrl}/api/webrtc/ice-servers`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
        return {
          ...LOW_LATENCY_RTC_CONFIG,
          iceServers: data.iceServers,
        };
      }
    }
  } catch {}
  return LOW_LATENCY_RTC_CONFIG;
}
