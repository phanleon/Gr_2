import { spawn, ChildProcess } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { EventEmitter } from 'events';
import { gistDiscovery, DiscoveryRecord } from './gistDiscovery';

export interface NamedTunnelConfig {
  enabled: boolean;
  tunnelToken: string;
  customDomain: string;
}

export interface TunnelStatus {
  isRunning: boolean;
  activeUrl: string | null;
  wsUrl: string | null;
  lastChanged: string | null;
  localPort: number;
  ipAddresses: string[];
  reconnectCount: number;
  mode: 'cloudflared' | 'cloudflared_named' | 'backup_https' | 'local_lan';
  isPermanentDomain: boolean;
  customDomain: string | null;
  message: string;
}

export class TunnelWatchdog extends EventEmitter {
  private tunnelProcess: ChildProcess | null = null;
  private localPort: number;
  private activeUrl: string | null = null;
  private activeMode: 'cloudflared' | 'cloudflared_named' | 'backup_https' | 'local_lan' = 'local_lan';
  private checkInterval: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private restartTimer: NodeJS.Timeout | null = null;
  private lastNetworkSignature: string = '';
  private reconnectCount: number = 0;
  private consecutiveFailures: number = 0;
  private cloudflaredRateLimitedUntil: number = 0;
  private isShuttingDown: boolean = false;
  private isRespawning: boolean = false;
  private binaryPath: string | null = null;
  private configDir: string = process.cwd();
  private namedConfig: NamedTunnelConfig = { enabled: false, tunnelToken: '', customDomain: '' };

  constructor(localPort: number = 8080) {
    super();
    this.localPort = localPort;
    this.resolveBinaryPath();
    this.loadNamedTunnelConfig();
  }

  public setConfigDir(dir: string) {
    if (dir) {
      this.configDir = dir;
      this.loadNamedTunnelConfig();
    }
  }

  private getConfigFilePath(): string {
    return path.join(this.configDir, 'cloudflare-tunnel-config.json');
  }

  private loadNamedTunnelConfig() {
    try {
      const cfgPath = this.getConfigFilePath();
      if (fs.existsSync(cfgPath)) {
        const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        this.namedConfig = {
          enabled: Boolean(raw.enabled && raw.tunnelToken),
          tunnelToken: String(raw.tunnelToken || '').trim(),
          customDomain: String(raw.customDomain || '').trim(),
        };
        return;
      }
    } catch (err) {
      console.warn('[TunnelWatchdog] Could not read named tunnel config:', err);
    }

    // Fallback to environment variables if present
    if (process.env.CLOUDFLARE_TUNNEL_TOKEN) {
      this.namedConfig = {
        enabled: true,
        tunnelToken: process.env.CLOUDFLARE_TUNNEL_TOKEN.trim(),
        customDomain: (process.env.CLOUDFLARE_CUSTOM_DOMAIN || '').trim(),
      };
    }
  }

  public getNamedTunnelConfig() {
    const token = this.namedConfig.tunnelToken || '';
    return {
      enabled: this.namedConfig.enabled,
      customDomain: this.namedConfig.customDomain,
      hasToken: token.length > 0,
      tokenPreview: token.length > 14 ? `${token.slice(0, 8)}...${token.slice(-6)}` : token ? '••••••' : '',
    };
  }

  public async saveAndApplyNamedTunnelConfig(input: {
    enabled: boolean;
    tunnelToken?: string;
    customDomain?: string;
  }): Promise<TunnelStatus> {
    const nextToken =
      input.tunnelToken !== undefined && input.tunnelToken.trim() !== ''
        ? input.tunnelToken.trim()
        : input.enabled
        ? this.namedConfig.tunnelToken
        : '';

    let cleanDomain = (input.customDomain ?? this.namedConfig.customDomain ?? '').trim();
    if (cleanDomain) {
      cleanDomain = cleanDomain.replace(/\/+$/, '');
      if (!cleanDomain.startsWith('http://') && !cleanDomain.startsWith('https://')) {
        cleanDomain = `https://${cleanDomain}`;
      }
    }

    this.namedConfig = {
      enabled: Boolean(input.enabled && nextToken),
      tunnelToken: nextToken,
      customDomain: cleanDomain,
    };

    try {
      fs.mkdirSync(this.configDir, { recursive: true });
      fs.writeFileSync(this.getConfigFilePath(), JSON.stringify(this.namedConfig, null, 2), 'utf-8');
    } catch (err) {
      console.error('[TunnelWatchdog] Failed to save named tunnel config:', err);
    }

    // Restart tunnel immediately with new configuration
    this.stopTunnelProcess();
    if (this.binaryPath && fs.existsSync(this.binaryPath)) {
      await this.spawnCloudflareTunnel();
    }
    const st = this.getStatus();
    this.emit('status', st);
    return st;
  }

  private resolveBinaryPath() {
    const isWin = process.platform === 'win32';
    const binName = isWin ? 'cloudflared.exe' : 'cloudflared';

    const resourcesPath = (process as any).resourcesPath || '';
    const candidates = [
      path.resolve(resourcesPath, 'bin', binName),
      path.resolve(path.dirname(process.execPath), 'resources', 'bin', binName),
      path.resolve(path.dirname(process.execPath), 'bin', binName),
      path.resolve(process.cwd(), 'bin', binName),
      path.resolve(__dirname, '..', '..', 'bin', binName),
      path.resolve(__dirname, '..', 'bin', binName),
      path.resolve(resourcesPath, 'app.asar.unpacked', 'bin', binName),
    ];

    for (const p of candidates) {
      if (fs.existsSync(p)) {
        this.binaryPath = p;
        console.log(`[TunnelWatchdog] Located cloudflared binary at: ${p}`);
        if (!isWin) {
          try {
            fs.chmodSync(p, 0o755);
          } catch (e) {}
        }
        return;
      }
    }

    console.warn('[TunnelWatchdog] Cloudflared binary not found in standard paths. Fallback to Local LAN.');
    this.binaryPath = null;
  }

  private getNetworkSignature(): { signature: string; ips: string[] } {
    const interfaces = os.networkInterfaces();
    const ips: string[] = [];

    for (const name of Object.keys(interfaces)) {
      for (const net of interfaces[name] || []) {
        if (!net.internal && net.family === 'IPv4') {
          ips.push(net.address);
        }
      }
    }

    const signature = ips.sort().join(',');
    return { signature, ips };
  }

  public async start(): Promise<TunnelStatus> {
    this.isShuttingDown = false;
    const { signature, ips } = this.getNetworkSignature();
    this.lastNetworkSignature = signature;

    if (this.binaryPath && fs.existsSync(this.binaryPath)) {
      await this.spawnCloudflareTunnel();
    } else {
      // Local LAN / Loopback fallback
      const primaryIp = ips[0] || '127.0.0.1';
      this.activeUrl = `http://${primaryIp}:${this.localPort}`;
      const wsUrl = `ws://${primaryIp}:${this.localPort}`;
      console.log(`[TunnelWatchdog] Operating in High-Speed Local LAN mode: ${this.activeUrl}`);

      await gistDiscovery.publishEndpoint({
        serverUrl: this.activeUrl,
        wsUrl,
        updatedAt: new Date().toISOString(),
        hostName: os.hostname(),
        activeInterfaces: ips,
        version: '1.0.0',
      });

      this.emit('status', this.getStatus());
    }

    // Start 5-second network watchdog health check loop
    this.startWatchdogLoop();

    // Start 60-second heartbeat loop to keep discovery record active
    this.startHeartbeatLoop();

    return this.getStatus();
  }

  private killOrphanCloudflared() {
    try {
      const { execSync } = require('child_process');
      if (process.platform === 'win32') {
        execSync('taskkill /F /IM cloudflared.exe /T 2>nul || exit 0', { stdio: 'ignore' });
      } else {
        // Use exact binary name (-x) so pkill never matches its own shell command line
        execSync('pkill -x cloudflared 2>/dev/null || true', { stdio: 'ignore' });
      }
    } catch (e) {}
  }

  private spawnCloudflareTunnel(): Promise<string> {
    if (this.isRespawning) {
      return Promise.resolve(this.activeUrl || `http://127.0.0.1:${this.localPort}`);
    }
    this.isRespawning = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    return new Promise((resolve) => {
      if (!this.binaryPath) {
        this.isRespawning = false;
        return resolve(this.activeUrl || '');
      }

      const customToken = this.namedConfig.enabled ? this.namedConfig.tunnelToken : process.env.CLOUDFLARE_TUNNEL_TOKEN;
      const customDomain = this.namedConfig.enabled ? this.namedConfig.customDomain : process.env.CLOUDFLARE_CUSTOM_DOMAIN;
      const isNamedMode = Boolean(customToken);

      // Tier 3B Failover: If Cloudflare Quick Tunnel is currently rate-limited (429), immediately use Backup HTTPS Tunnel (localhost.run)
      if (!isNamedMode && Date.now() < this.cloudflaredRateLimitedUntil) {
        this.isRespawning = false;
        return this.spawnBackupHttpsTunnel().then(resolve);
      }

      // Stop any existing child process managed by this watchdog cleanly
      this.stopTunnelProcess();
      this.killOrphanCloudflared();

      console.log(`[TunnelWatchdog] Spawning tunnel using binary: ${this.binaryPath}`);

      const args = isNamedMode
        ? ['tunnel', '--no-autoupdate', 'run', '--token', customToken as string]
        : ['tunnel', '--url', `http://127.0.0.1:${this.localPort}`, '--no-autoupdate'];

      if (isNamedMode && customDomain) {
        this.activeUrl = customDomain.startsWith('http') ? customDomain : `https://${customDomain}`;
        console.log(`[TunnelWatchdog] Using Permanent Named Domain: ${this.activeUrl}`);
      }

      const child = spawn(this.binaryPath, args, {
        windowsHide: true,
      });
      this.tunnelProcess = child;

      let tunnelUrlDetected = false;
      let hitRateLimit429 = false;
      let settled = false;
      const finishResolve = (url: string) => {
        if (!settled) {
          settled = true;
          this.isRespawning = false;
          resolve(url);
        }
      };

      const announceUrlReady = async (url: string) => {
        tunnelUrlDetected = true;
        this.consecutiveFailures = 0;
        this.activeUrl = url;
        this.activeMode = isNamedMode ? 'cloudflared_named' : 'cloudflared';
        const wsUrl = url.replace('https://', 'wss://').replace('http://', 'ws://');
        console.log(`[TunnelWatchdog] Tunnel URL Established (${isNamedMode ? 'PERMANENT' : 'QUICK'}): ${url}`);

        const { ips } = this.getNetworkSignature();
        await gistDiscovery.publishEndpoint({
          serverUrl: url,
          wsUrl,
          updatedAt: new Date().toISOString(),
          hostName: os.hostname(),
          activeInterfaces: ips,
          version: '1.0.0',
        });

        this.emit('tunnel_ready', url);
        this.emit('status', this.getStatus());
        finishResolve(url);
      };

      const handleOutput = async (data: Buffer) => {
        const text = data.toString();

        if (text.includes('429') || text.includes('Too Many Requests') || text.includes('quick tunnel provisioning failed')) {
          hitRateLimit429 = true;
          // Back off Quick Tunnel for 20 minutes and immediately fail over to Backup HTTPS Tunnel
          this.cloudflaredRateLimitedUntil = Date.now() + 20 * 60 * 1000;
          console.warn('[TunnelWatchdog] Cloudflare Quick Tunnel 429 rate-limit detected! Switching to Tier-3B Backup HTTPS Tunnel...');
        } else if (text.includes('ERR ')) {
          console.warn('[TunnelWatchdog][cloudflared]', text.trim().slice(0, 300));
        }

        // 1. Named Tunnel mode: detect Registered tunnel connection
        if (isNamedMode && !tunnelUrlDetected) {
          if (text.includes('Registered tunnel connection') || (text.includes('Connection ') && text.includes('registered'))) {
            const finalUrl = this.activeUrl || `http://127.0.0.1:${this.localPort}`;
            await announceUrlReady(finalUrl);
            return;
          }
        }

        // 2. Quick Tunnel mode: extract trycloudflare.com URL
        const match = text.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
        if (match && !tunnelUrlDetected) {
          await announceUrlReady(match[0]);
        }
      };

      child.stderr?.on('data', handleOutput);
      child.stdout?.on('data', handleOutput);

      child.on('exit', (code, signal) => {
        console.warn(`[TunnelWatchdog] Tunnel process exited (code=${code}, signal=${signal})`);
        // Only clear if this is still the active child process
        if (this.tunnelProcess === child) {
          this.tunnelProcess = null;
        }
        if (!this.isShuttingDown && !isNamedMode && hitRateLimit429) {
          this.isRespawning = false;
          this.spawnBackupHttpsTunnel().then(finishResolve);
          return;
        }
        finishResolve(this.activeUrl || `http://127.0.0.1:${this.localPort}`);
        if (!this.isShuttingDown && this.tunnelProcess === null) {
          this.consecutiveFailures++;
          if (!isNamedMode && this.consecutiveFailures >= 2) {
            // Fail over to Backup HTTPS Tunnel after 2 consecutive Quick Tunnel failures
            this.cloudflaredRateLimitedUntil = Date.now() + 10 * 60 * 1000;
            this.spawnBackupHttpsTunnel();
            return;
          }
          const backoffMs = Math.min(60000, 5000 * Math.pow(2, Math.min(this.consecutiveFailures - 1, 4)));
          this.emit('tunnel_disconnected');
          this.scheduleRestart(backoffMs);
        }
      });

      child.on('error', (err) => {
        console.error('[TunnelWatchdog] Process error:', err);
        if (this.tunnelProcess === child) {
          this.tunnelProcess = null;
        }
        if (!tunnelUrlDetected) {
          const { ips } = this.getNetworkSignature();
          const primaryIp = ips[0] || '127.0.0.1';
          this.activeUrl = `http://${primaryIp}:${this.localPort}`;
          finishResolve(this.activeUrl);
        }
      });

      // Timeout safety (15s for slow Cloudflare edge negotiation)
      setTimeout(() => {
        if (!tunnelUrlDetected) {
          console.warn('[TunnelWatchdog] Tunnel startup detection timed out. Using current active URL.');
          finishResolve(this.activeUrl || `http://127.0.0.1:${this.localPort}`);
        }
      }, 15000);
    });
  }

  /**
   * Tier-3B Backup HTTPS Tunnel via localhost.run (zero-config SSH reverse tunnel, full TLS, no 429 limit)
   */
  private spawnBackupHttpsTunnel(): Promise<string> {
    if (this.isRespawning) {
      return Promise.resolve(this.activeUrl || `http://127.0.0.1:${this.localPort}`);
    }
    this.isRespawning = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    return new Promise((resolve) => {
      this.stopTunnelProcess();
      const sshBin = process.platform === 'win32' ? 'ssh.exe' : 'ssh';
      const args = [
        '-T',
        '-o', 'StrictHostKeyChecking=no',
        '-o', 'UserKnownHostsFile=/dev/null',
        '-o', 'ServerAliveInterval=25',
        '-o', 'ServerAliveCountMax=3',
        '-o', 'ConnectTimeout=10',
        '-R', `80:127.0.0.1:${this.localPort}`,
        'nokey@localhost.run',
      ];

      console.log('[TunnelWatchdog] Spawning Tier-3B Backup HTTPS Tunnel (localhost.run)...');
      const child = spawn(sshBin, args, { windowsHide: true });
      this.tunnelProcess = child;

      let tunnelUrlDetected = false;
      let settled = false;
      const finishResolve = (url: string) => {
        if (!settled) {
          settled = true;
          this.isRespawning = false;
          resolve(url);
        }
      };

      const handleOutput = async (data: Buffer) => {
        const text = data.toString();
        const match = text.match(/https:\/\/[a-zA-Z0-9.-]+\.(?:lhr\.life|localhost\.run)/);
        if (match && !match[0].includes('admin.localhost.run') && !tunnelUrlDetected) {
          tunnelUrlDetected = true;
          this.consecutiveFailures = 0;
          const url = match[0];
          this.activeUrl = url;
          this.activeMode = 'backup_https';
          const wsUrl = url.replace('https://', 'wss://');
          console.log(`[TunnelWatchdog] Tier-3B Backup HTTPS Tunnel Established: ${url}`);

          const { ips } = this.getNetworkSignature();
          await gistDiscovery.publishEndpoint({
            serverUrl: url,
            wsUrl,
            updatedAt: new Date().toISOString(),
            hostName: os.hostname(),
            activeInterfaces: ips,
            version: '1.0.0',
          });

          this.emit('tunnel_ready', url);
          this.emit('status', this.getStatus());
          finishResolve(url);
        }
      };

      child.stdout?.on('data', handleOutput);
      child.stderr?.on('data', handleOutput);

      child.on('exit', (code, signal) => {
        console.warn(`[TunnelWatchdog] Backup HTTPS tunnel exited (code=${code}, signal=${signal})`);
        if (this.tunnelProcess === child) {
          this.tunnelProcess = null;
        }
        finishResolve(this.activeUrl || `http://127.0.0.1:${this.localPort}`);
        if (!this.isShuttingDown && this.tunnelProcess === null) {
          this.consecutiveFailures++;
          const backoffMs = Math.min(60000, 5000 * Math.pow(2, Math.min(this.consecutiveFailures - 1, 4)));
          this.emit('tunnel_disconnected');
          this.scheduleRestart(backoffMs);
        }
      });

      child.on('error', async (err) => {
        console.error('[TunnelWatchdog] Backup HTTPS SSH error (fallback to LAN):', err);
        if (this.tunnelProcess === child) {
          this.tunnelProcess = null;
        }
        const { ips } = this.getNetworkSignature();
        const primaryIp = ips[0] || '127.0.0.1';
        this.activeUrl = `http://${primaryIp}:${this.localPort}`;
        this.activeMode = 'local_lan';
        await gistDiscovery.publishEndpoint({
          serverUrl: this.activeUrl,
          wsUrl: `ws://${primaryIp}:${this.localPort}`,
          updatedAt: new Date().toISOString(),
          hostName: os.hostname(),
          activeInterfaces: ips,
          version: '1.0.0',
        });
        this.emit('status', this.getStatus());
        finishResolve(this.activeUrl);
      });

      setTimeout(() => {
        if (!tunnelUrlDetected) {
          console.warn('[TunnelWatchdog] Backup HTTPS tunnel startup timed out.');
          finishResolve(this.activeUrl || `http://127.0.0.1:${this.localPort}`);
        }
      }, 15000);
    });
  }

  private startWatchdogLoop() {
    if (this.checkInterval) clearInterval(this.checkInterval);

    this.checkInterval = setInterval(async () => {
      if (this.isShuttingDown) return;

      const { signature, ips } = this.getNetworkSignature();

      // Auto-heal: if cloudflared process is missing/dead and no backoff timer is pending, respawn it
      if (this.binaryPath && !this.tunnelProcess && !this.isRespawning && !this.restartTimer) {
        this.reconnectCount++;
        console.warn(`[TunnelWatchdog] cloudflared process missing! Auto-respawning (#${this.reconnectCount})...`);
        await this.spawnCloudflareTunnel();
        return;
      }

      // Check if network interface/IP has changed (e.g. Wi-Fi <-> 4G switch)
      if (signature !== this.lastNetworkSignature) {
        console.log(`[TunnelWatchdog] Network change detected! Old: [${this.lastNetworkSignature}], New: [${signature}]`);
        this.lastNetworkSignature = signature;
        this.reconnectCount++;

        this.emit('network_changed', { ips, reconnectCount: this.reconnectCount });

        // Respawn tunnel or re-publish endpoint
        if (this.binaryPath) {
          console.log('[TunnelWatchdog] Respawning Cloudflare Tunnel for new network interface...');
          this.stopTunnelProcess();
          await this.spawnCloudflareTunnel();
        } else {
          const primaryIp = ips[0] || '127.0.0.1';
          this.activeUrl = `http://${primaryIp}:${this.localPort}`;
          const wsUrl = `ws://${primaryIp}:${this.localPort}`;
          await gistDiscovery.publishEndpoint({
            serverUrl: this.activeUrl,
            wsUrl,
            updatedAt: new Date().toISOString(),
            hostName: os.hostname(),
            activeInterfaces: ips,
            version: '1.0.0',
          });
          this.emit('status', this.getStatus());
        }
      }
    }, 5000);
  }

  private startHeartbeatLoop() {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);

    this.heartbeatInterval = setInterval(async () => {
      if (this.isShuttingDown || !this.activeUrl) return;
      // Do not keep broadcasting a dead Cloudflare Tunnel URL if cloudflared is not running
      if (this.binaryPath && !this.tunnelProcess) return;

      const { ips } = this.getNetworkSignature();
      const wsUrl = this.activeUrl.startsWith('https://')
        ? this.activeUrl.replace('https://', 'wss://')
        : this.activeUrl.replace('http://', 'ws://');

      await gistDiscovery.publishEndpoint({
        serverUrl: this.activeUrl,
        wsUrl,
        updatedAt: new Date().toISOString(),
        hostName: os.hostname(),
        activeInterfaces: ips,
        version: '1.0.0',
      });
    }, 180000); // Heartbeat every 3 minutes (safe from rate limits, keeps channels fresh)
  }

  private scheduleRestart(delayMs: number) {
    if (this.restartTimer) return;
    console.log(`[TunnelWatchdog] Scheduling auto-heal restart in ${Math.round(delayMs / 1000)}s...`);
    this.restartTimer = setTimeout(async () => {
      this.restartTimer = null;
      if (!this.isShuttingDown && !this.tunnelProcess && !this.isRespawning && this.binaryPath) {
        this.reconnectCount++;
        console.log(`[TunnelWatchdog] Attempting auto-heal restart (#${this.reconnectCount})...`);
        await this.spawnCloudflareTunnel();
      }
    }, delayMs);
  }

  private stopTunnelProcess() {
    if (this.tunnelProcess) {
      try {
        this.tunnelProcess.kill('SIGTERM');
      } catch (e) {}
      this.tunnelProcess = null;
    }
  }

  public stop() {
    this.isShuttingDown = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.stopTunnelProcess();
    this.killOrphanCloudflared();
  }

  public getStatus(): TunnelStatus {
    const { ips } = this.getNetworkSignature();
    const wsUrl = this.activeUrl
      ? (this.activeUrl.startsWith('https://')
          ? this.activeUrl.replace('https://', 'wss://')
          : this.activeUrl.replace('http://', 'ws://'))
      : null;

    const isNamed = this.namedConfig.enabled && Boolean(this.namedConfig.tunnelToken);
    const resolvedMode = !this.binaryPath
      ? 'local_lan'
      : isNamed
      ? 'cloudflared_named'
      : this.activeMode === 'backup_https'
      ? 'backup_https'
      : 'cloudflared';
    return {
      isRunning: !!this.tunnelProcess || !this.binaryPath,
      activeUrl: this.activeUrl,
      wsUrl,
      lastChanged: new Date().toISOString(),
      localPort: this.localPort,
      ipAddresses: ips,
      reconnectCount: this.reconnectCount,
      mode: resolvedMode,
      isPermanentDomain: isNamed && Boolean(this.namedConfig.customDomain),
      customDomain: this.namedConfig.customDomain || null,
      message:
        resolvedMode === 'local_lan'
          ? 'Running in Zero-Cost Local LAN / Loopback Discovery mode'
          : resolvedMode === 'cloudflared_named'
          ? 'Permanent Named Tunnel Active'
          : resolvedMode === 'backup_https'
          ? 'Backup HTTPS Tunnel Active (Cloudflare 429 Failover)'
          : 'Quick Tunnel active',
    };
  }
}

export const tunnelWatchdog = new TunnelWatchdog(8080);
