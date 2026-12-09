import * as fs from 'fs';
import * as path from 'path';

export interface DiscoveryRecord {
  serverUrl: string;
  wsUrl: string;
  updatedAt: string;
  hostName: string;
  activeInterfaces: string[];
  version: string;
}

const LOCAL_DISCOVERY_FILE = path.resolve(process.cwd(), 'discovery.json');
const DEFAULT_CHANNEL = process.env.WORKSPACE_CHANNEL_ID || 'netacc-company-channel';

export class GistDiscoveryService {
  private gistId: string | null;
  private githubToken: string | null;
  private channelId: string;

  constructor() {
    this.gistId = process.env.GITHUB_GIST_ID || null;
    this.githubToken = process.env.GITHUB_TOKEN || null;
    this.channelId = DEFAULT_CHANNEL;
  }

  public setCredentials(gistId: string, githubToken?: string) {
    this.gistId = gistId;
    if (githubToken) {
      this.githubToken = githubToken;
    }
  }

  public setChannelId(channelId: string) {
    if (channelId && channelId.trim()) {
      this.channelId = channelId.trim();
    }
  }

  public getChannelId(): string {
    return this.channelId;
  }

  /**
   * Helper to verify if an endpoint is alive within timeout, with retry for Cloudflare edge warm-up
   */
  public async checkLiveServer(url: string, timeoutMs = 1800): Promise<boolean> {
    if (!url || !url.startsWith('http')) return false;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(`${url}/api/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) return true;
    } catch (e) {}
    return false;
  }

  /**
   * Publish the active tunnel URL to:
   * 1. Global Public Sync Channel A (ntfy.sh) - Ultra-fast, zero-rate-limit global channel
   * 2. Global Public Sync Channel B (dweet.cc) - Base64 encoded payload fallback
   * 3. Local discovery.json file
   * 4. GitHub Gist (if configured)
   */
  public async publishEndpoint(record: DiscoveryRecord): Promise<boolean> {
    // 1. Always save locally for LAN/local testing fallback
    try {
      fs.writeFileSync(LOCAL_DISCOVERY_FILE, JSON.stringify(record, null, 2), 'utf-8');
      console.log(`[Discovery] Local discovery file updated: ${record.serverUrl}`);
    } catch (err) {
      console.error('[Discovery] Failed to write local discovery file:', err);
    }

    // 2. Publish to Global Public Sync Channel A (ntfy.sh)
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      await fetch(`https://ntfy.sh/${encodeURIComponent(this.channelId)}`, {
        method: 'POST',
        headers: { 'Title': 'WorkspaceServer', 'Tags': 'server,url' },
        body: JSON.stringify(record),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      console.log(`[Discovery] Published to Global Channel A (ntfy.sh/${this.channelId}): ${record.serverUrl}`);
    } catch (ntfyErr: any) {
      console.warn('[Discovery] Channel A (ntfy.sh) publish warning:', ntfyErr?.message || ntfyErr);
    }

    // 3. Publish to Global Public Sync Channel B (dweet.cc) using Base64 URL + LAN IPs for Tier-1 LAN-first discovery
    try {
      const b64 = Buffer.from(record.serverUrl).toString('base64');
      const lanParam = (record.activeInterfaces || []).filter((ip) => ip && !ip.startsWith('127.')).slice(0, 4).join(',');
      const dweetEndpoint = `https://dweet.cc/dweet/for/${encodeURIComponent(this.channelId)}?b64=${encodeURIComponent(b64)}&lan=${encodeURIComponent(lanParam)}&host=${encodeURIComponent(record.hostName)}&ts=${Date.now()}`;
      
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const dweetRes = await fetch(dweetEndpoint, { signal: controller.signal });
      clearTimeout(timeout);
      
      if (dweetRes.ok) {
        console.log(`[Discovery] Published to Global Channel B (dweet.cc/${this.channelId}): ${record.serverUrl}`);
      } else {
        console.warn(`[Discovery] Dweet channel responded with status: ${dweetRes.status}`);
      }
    } catch (dweetErr: any) {
      console.warn('[Discovery] Global Channel publish warning:', dweetErr?.message || dweetErr);
    }

    // 3. Publish to GitHub Gist if credentials exist
    if (this.gistId && this.githubToken) {
      try {
        const payload = {
          description: 'Secure Remote Workspace - Dynamic Tunnel Discovery Record',
          files: {
            'workspace_endpoint.json': {
              content: JSON.stringify(record, null, 2),
            },
          },
        };

        const res = await fetch(`https://api.github.com/gists/${this.gistId}`, {
          method: 'PATCH',
          headers: {
            'Authorization': `token ${this.githubToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'SecureRemoteWorkspace-Watchdog',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          console.log(`[Discovery] Successfully synced to GitHub Gist: ${this.gistId}`);
          return true;
        }
      } catch (err) {
        console.error('[Discovery] Error pushing to GitHub Gist:', err);
      }
    }

    return true;
  }

  /**
   * Resolves the active server URL for Client Edition across any network
   */
  public async resolveEndpoint(): Promise<DiscoveryRecord | null> {
    // 1. Check local loopback server first (same PC testing)
    const localLoopback = 'http://127.0.0.1:8080';
    if (await this.checkLiveServer(localLoopback, 500)) {
      console.log('[Discovery] Local server is running on 127.0.0.1:8080');
      return {
        serverUrl: localLoopback,
        wsUrl: 'ws://127.0.0.1:8080',
        updatedAt: new Date().toISOString(),
        hostName: 'localhost',
        activeInterfaces: ['127.0.0.1'],
        version: '1.0.0',
      };
    }

    // 2. Query Global Public Sync Channel B (dweet.cc) FIRST (Instant single-record lookup, no dead backlog)
    try {
      const dweetUrl = `https://dweet.cc/get/latest/dweet/for/${encodeURIComponent(this.channelId)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(dweetUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const data: any = await res.json();
        const latest = data?.with?.[0]?.content;
        // Tier 1: Try Server's LAN IPs first (ultra-fast <5ms if on same company Wi-Fi/LAN)
        if (latest?.lan && typeof latest.lan === 'string') {
          const lanIps = latest.lan.split(',').map((s: string) => s.trim()).filter(Boolean);
          for (const ip of lanIps) {
            const lanUrl = `http://${ip}:8080`;
            if (await this.checkLiveServer(lanUrl, 700)) {
              console.log(`[Discovery] Tier-1 LAN-first connected: ${lanUrl}`);
              return {
                serverUrl: lanUrl,
                wsUrl: `ws://${ip}:8080`,
                updatedAt: data.with[0]?.created || new Date().toISOString(),
                hostName: latest.host || 'lan-server',
                activeInterfaces: lanIps,
                version: '1.0.0',
              };
            }
          }
        }
        // Tier 2/3: Public HTTPS Tunnel (Named Domain / Quick Tunnel / Backup HTTPS)
        if (latest?.b64) {
          const decodedUrl = Buffer.from(latest.b64, 'base64').toString('utf-8').trim();
          if (decodedUrl.startsWith('http')) {
            if (await this.checkLiveServer(decodedUrl, 4000)) {
              console.log(`[Discovery] Discovered live global tunnel URL via Channel B (dweet.cc): ${decodedUrl}`);
              const wsUrl = decodedUrl.startsWith('https://')
                ? decodedUrl.replace('https://', 'wss://')
                : decodedUrl.replace('http://', 'ws://');

              return {
                serverUrl: decodedUrl,
                wsUrl,
                updatedAt: data.with[0]?.created || new Date().toISOString(),
                hostName: latest.host || 'remote-server',
                activeInterfaces: [],
                version: '1.0.0',
              };
            }
          }
        }
      }
    } catch (err: any) {
      console.warn('[Discovery] Channel B (dweet.cc) query error:', err?.message || err);
    }

    // 3. Query Global Public Sync Channel A (ntfy.sh) with deduplication & max 3 unique checks
    try {
      const ntfyUrl = `https://ntfy.sh/${encodeURIComponent(this.channelId)}/json?poll=1&since=60m`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(ntfyUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const text = await res.text();
        const lines = text.trim().split('\n');
        const checkedUrls = new Set<string>();

        for (let i = lines.length - 1; i >= 0 && checkedUrls.size < 3; i--) {
          try {
            const evt = JSON.parse(lines[i]);
            if (evt.event === 'message' && evt.message) {
              let urlCandidate = '';
              try {
                const parsed = JSON.parse(evt.message);
                if (parsed.serverUrl) urlCandidate = parsed.serverUrl.trim();
              } catch {
                if (evt.message.startsWith('http')) urlCandidate = evt.message.trim();
              }

              if (urlCandidate && urlCandidate.startsWith('http') && !checkedUrls.has(urlCandidate)) {
                checkedUrls.add(urlCandidate);
                if (await this.checkLiveServer(urlCandidate, 1800)) {
                  console.log(`[Discovery] Discovered live global tunnel URL via Channel A (ntfy.sh): ${urlCandidate}`);
                  const wsUrl = urlCandidate.startsWith('https://')
                    ? urlCandidate.replace('https://', 'wss://')
                    : urlCandidate.replace('http://', 'ws://');

                  return {
                    serverUrl: urlCandidate,
                    wsUrl,
                    updatedAt: new Date((evt.time || Date.now() / 1000) * 1000).toISOString(),
                    hostName: 'remote-server',
                    activeInterfaces: [],
                    version: '1.0.0',
                  };
                }
              }
            }
          } catch (e) {}
        }
      }
    } catch (ntfyErr: any) {
      console.warn('[Discovery] Channel A (ntfy.sh) query error:', ntfyErr?.message || ntfyErr);
    }

    // 3. Fallback to GitHub Gist if configured
    if (this.gistId) {
      try {
        const headers: Record<string, string> = {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'SecureRemoteWorkspace-Client',
        };
        if (this.githubToken) {
          headers['Authorization'] = `token ${this.githubToken}`;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(`https://api.github.com/gists/${this.gistId}`, { headers, signal: controller.signal });
        clearTimeout(timeout);

        if (res.ok) {
          const gistData: any = await res.json();
          const file = gistData.files?.['workspace_endpoint.json'];
          if (file && file.content) {
            const parsed = JSON.parse(file.content) as DiscoveryRecord;
            console.log(`[Discovery] Resolved active server from Gist: ${parsed.serverUrl}`);
            return parsed;
          }
        }
      } catch (err) {
        console.warn('[Discovery] Failed to fetch endpoint from GitHub Gist:', err);
      }
    }

    // 4. Fallback to local discovery.json (only if verified alive)
    try {
      if (fs.existsSync(LOCAL_DISCOVERY_FILE)) {
        const raw = fs.readFileSync(LOCAL_DISCOVERY_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DiscoveryRecord;
        if (parsed?.serverUrl && (await this.checkLiveServer(parsed.serverUrl, 1500))) {
          console.log(`[Discovery] Resolved verified live server from local discovery.json: ${parsed.serverUrl}`);
          return parsed;
        }
      }
    } catch (err) {
      console.warn('[Discovery] Failed to read local discovery file:', err);
    }

    // 5. Ultimate fallback
    return {
      serverUrl: 'http://127.0.0.1:8080',
      wsUrl: 'ws://127.0.0.1:8080',
      updatedAt: new Date().toISOString(),
      hostName: 'localhost',
      activeInterfaces: ['127.0.0.1'],
      version: '1.0.0',
    };
  }
}

export const gistDiscovery = new GistDiscoveryService();
