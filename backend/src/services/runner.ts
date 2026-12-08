import fs from 'fs-extra';
import path from 'path';
import { docker, demuxDockerLogBuffer, createDockerLogDemuxer } from '@codehost/docker';
import { logger } from '@codehost/logger';
import { prisma } from '@codehost/database';
import { env, RESOURCE_TIERS } from '@codehost/config';
import { redis } from '@codehost/redis';
import { getSocketServer } from '../lib/socket-registry.js';
import { sendServerStatusEmail } from '../lib/email.js';
import { sanitizeUserEnvVars, validateCustomDomain } from '../lib/validation.js';
import { getEffectiveUserTier } from './billing-guard.js';

function isDockerDnsProcIp(ipHex: string): boolean {
  // 127.0.0.11 (0B00007F) is Docker's embedded DNS forwarder inside user-defined bridge networks
  return ipHex.toUpperCase() === '0B00007F';
}

function isLoopbackProcIp(ipHex: string): boolean {
  const upper = ipHex.toUpperCase();
  if (upper.length === 8 && upper.endsWith('7F')) {
    return true; // All 127.0.0.0/8 IPv4 loopback addresses
  }
  return (
    upper === '00000000000000000000000001000000' ||
    upper === '00000000000000000000000000000001' ||
    upper === '0000000000000000FFFF00000100007F'
  );
}

/**
 * Scan Linux `/proc/net/tcp` and `/proc/net/tcp6` TCP_LISTEN (`0A`) sockets,
 * separating publicly reachable sockets from user loopback bindings (ignoring Docker DNS 127.0.0.11 and port 53).
 */
export function scanProcNetTcp(content: string): { publicPorts: number[]; loopbackPorts: number[] } {
  if (!content) return { publicPorts: [], loopbackPorts: [] };
  const publicPorts = new Set<number>();
  const loopbackPorts = new Set<number>();

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    const match = trimmed.match(/^\d+:\s+([0-9A-Fa-f]+):([0-9A-Fa-f]{4})\s+[0-9A-Fa-f]+:[0-9A-Fa-f]+\s+([0-9A-Fa-f]{2})/);
    if (!match) continue;
    const [, ipHex, portHex, stateHex] = match;
    if (stateHex.toUpperCase() !== '0A') continue; // 0A = TCP_LISTEN
    if (isDockerDnsProcIp(ipHex)) continue; // Docker embedded DNS socket (ephemeral port)
    const port = parseInt(portHex, 16);
    if (port <= 0 || port > 65535 || port === 53) continue;

    if (isLoopbackProcIp(ipHex)) {
      loopbackPorts.add(port);
    } else {
      publicPorts.add(port);
    }
  }

  return {
    publicPorts: Array.from(publicPorts),
    loopbackPorts: Array.from(loopbackPorts),
  };
}

/**
 * Parse publicly listening ports from Linux `/proc/net/tcp` and `/proc/net/tcp6` output.
 * Extracts TCP_LISTEN sockets (`st === '0A'`) while skipping loopback and DNS port 53.
 */
export function parseProcNetTcpPorts(content: string): number[] {
  return scanProcNetTcp(content).publicPorts;
}

/**
 * Parse both publicly bound ports (`0.0.0.0`, `*`, `:::`) and loopback-only bound ports
 * (`127.0.0.1`, `::1`) from `netstat`, `ss`, or `/proc/net/tcp*` output.
 */
export function parseListeningSocketsOutput(output: string): {
  publicPorts: number[];
  loopbackPorts: number[];
} {
  if (!output) return { publicPorts: [], loopbackPorts: [] };
  const publicPorts = new Set<number>();
  const loopbackPorts = new Set<number>();

  const addPort = (target: Set<number>, rawPort?: string) => {
    if (!rawPort) return;
    const parsed = parseInt(rawPort, 10);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 && parsed !== 53) {
      target.add(parsed);
    }
  };

  for (const match of output.matchAll(/(?:0\.0\.0\.0|\*|:::|\[::\])[:.](\d+)/g)) {
    addPort(publicPorts, match[1]);
  }
  for (const match of output.matchAll(/(127\.\d+\.\d+\.\d+|localhost|\[::1\]|::1)[:.](\d+)/gi)) {
    if (match[1] === '127.0.0.11') continue; // Ignore Docker embedded DNS listener
    addPort(loopbackPorts, match[2]);
  }

  const proc = scanProcNetTcp(output);
  for (const p of proc.publicPorts) publicPorts.add(p);
  for (const p of proc.loopbackPorts) {
    if (!publicPorts.has(p)) loopbackPorts.add(p);
  }

  return {
    publicPorts: Array.from(publicPorts),
    loopbackPorts: Array.from(loopbackPorts),
  };
}

export function isValidPort(p?: string | null): p is string {
  if (!p) return false;
  const trimmed = p.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const n = parseInt(trimmed, 10);
  return Number.isInteger(n) && n > 0 && n <= 65535;
}

export async function detectPortFromSource(options: {
  sourceDir: string;
  imageExposedPorts?: string[];
  envPort?: string | null;
}): Promise<string> {
  const { sourceDir, imageExposedPorts = [], envPort } = options;

  let dockerfileContent: string | null = null;
  try {
    dockerfileContent = await fs.readFile(path.join(sourceDir, 'Dockerfile'), 'utf8');
  } catch {}

  // 1. Check Dockerfile for explicit EXPOSE (last one wins in multi-stage)
  if (dockerfileContent) {
    const exposeMatches = dockerfileContent.match(/^\s*EXPOSE\s+([^\r\n#]+)/gim);
    if (exposeMatches && exposeMatches.length > 0) {
      const lastExpose = exposeMatches[exposeMatches.length - 1];
      const port = lastExpose.match(/\b(\d+)\b/)?.[1];
      if (isValidPort(port)) {
        logger.info(`Port ${port} from Dockerfile EXPOSE`);
        return port;
      }
    }

    // 2. Check ENV PORT in Dockerfile (e.g. ENV PORT=8000 or ENV FLASK_APP=app.py PORT=5000)
    const envPortMatch = dockerfileContent.match(/^\s*ENV\s+[^\r\n#]*\bPORT[=\s]+["']?(\d+)["']?/im);
    if (envPortMatch && isValidPort(envPortMatch[1])) {
      logger.info(`Port ${envPortMatch[1]} from Dockerfile ENV PORT`);
      return envPortMatch[1];
    }
  }

  // 3. Check explicit PORT set in sanitized project environment variables
  if (isValidPort(envPort)) {
    logger.info(`Port ${envPort.trim()} from project env PORT`);
    return envPort.trim();
  }

  // 4. Check for nginx.conf with a custom non-80 listen port
  try {
    const files = await fs.readdir(sourceDir);
    for (const file of files) {
      if (file.includes('nginx') && file.endsWith('.conf')) {
        const content = await fs.readFile(path.join(sourceDir, file), 'utf8');
        const listenMatch = content.match(/listen\s+(?:\[::\]:)?(\d+)/);
        if (listenMatch && isValidPort(listenMatch[1]) && listenMatch[1] !== '80') {
          logger.info(`Port ${listenMatch[1]} from ${file} listen directive`);
          return listenMatch[1];
        }
      }
    }
  } catch {}

  // 5. Fall back to Docker image ExposedPorts
  for (const rawPort of imageExposedPorts) {
    const port = rawPort.split('/')[0];
    if (isValidPort(port)) {
      logger.info(`Port ${port} from image ExposedPorts`);
      return port;
    }
  }

  logger.info('No port detected, defaulting to 80');
  return '80';
}

export class RunnerService {
  private static activeLogStreams: Map<string, any> = new Map();

  public static isTrackingProject(projectId: string): boolean {
    return this.activeLogStreams.has(projectId);
  }

  public static async imageExists(imageName: string): Promise<boolean> {
    if (!imageName) return false;
    try {
      await docker.getImage(imageName).inspect();
      return true;
    } catch {
      return false;
    }
  }

  public static async containerExists(projectId: string): Promise<boolean> {
    if (!projectId) return false;
    try {
      await docker.getContainer(`codehost-run-${projectId}`).inspect();
      return true;
    } catch {
      return false;
    }
  }

  public static async startContainer(
    projectId: string,
    deploymentId: string,
    imageName: string,
    options?: { skipStatusEmail?: boolean }
  ) {
    let logCountInWindow = 0;
    let logWindowStart = Date.now();
    let throttledInWindow = false;

    const emitLog = (message: string, bypassThrottle = false) => {
      const trimmed = message.trim();
      if (!trimmed) return;
      const io = getSocketServer();
      if (!io) return;
      if (!bypassThrottle) {
        const room = io.sockets.adapter.rooms.get(`project:${projectId}`);
        if (!room || room.size === 0) return;

        const now = Date.now();
        if (now - logWindowStart >= 1000) {
          logWindowStart = now;
          logCountInWindow = 0;
          throttledInWindow = false;
        }
        logCountInWindow++;
        if (logCountInWindow > 60) {
          if (!throttledInWindow) {
            throttledInWindow = true;
            io.to(`project:${projectId}`).emit('log', {
              type: 'run',
              message: '[Log rate limit exceeded — throttling burst output]',
              timestamp: new Date().toISOString(),
            });
          }
          return;
        }
      }

      io.to(`project:${projectId}`).emit('log', {
        type: 'run',
        message: trimmed.slice(0, 4096),
        timestamp: new Date().toISOString(),
      });
    };

    let oldImageToPrune: string | null = null;
    try {
      const hasImage = await this.imageExists(imageName);
      if (!hasImage) {
        const missingErr: any = new Error(
          'Saved container image is no longer available. Click Redeploy to rebuild from your saved code.'
        );
        missingErr.code = 'IMAGE_MISSING';
        throw missingErr;
      }

      const containerName = `codehost-run-${projectId}`;

      try {
        const existing = docker.getContainer(containerName);
        const info = await existing.inspect().catch(() => null);
        if (info) {
          oldImageToPrune = info.Config?.Image || null;
          if (info.State.Running) {
            await existing.stop();
          }
          await existing.remove({ force: true });
          logger.info(`Removed old container ${containerName}`);
        }
      } catch (e: any) {
        logger.warn(`Failed to remove old container: ${e.message}`);
      }

      emitLog('> Preparing your app...', true);

      const project = await prisma.project.findUnique({
        where: { id: projectId },
        include: { user: true }
      });

      if (!project) {
        throw new Error('Project not found');
      }

      const projectSlug = project.name.toLowerCase();
      const domain = env.DOMAIN || 'code-host.online';
      const host = domain;

      const userEffectiveTier = getEffectiveUserTier(project.user);
      const effectiveTier =
        project.tier === 'free' && userEffectiveTier !== 'free' ? userEffectiveTier : project.tier || 'free';

      const customDomainCheck = validateCustomDomain(project.customDomain, host);
      const validCustomDomain =
        customDomainCheck.valid && customDomainCheck.normalized && effectiveTier !== 'free'
          ? customDomainCheck.normalized
          : null;
      const virtualHosts = `${projectSlug}.${host}${validCustomDomain ? `,${validCustomDomain}` : ''}`;
      const sanitizedEnv = sanitizeUserEnvVars(project.envVars);
      const userEnvEntries = Object.entries(sanitizedEnv).map(([k, v]) => `${k}=${v}`);

      const containerPort = await this.detectPort(projectId, imageName, sanitizedEnv.PORT);

      const tierConfig = RESOURCE_TIERS[effectiveTier] || RESOURCE_TIERS['free'];
      const memoryLimit = tierConfig.memory;
      const nanoCpus = tierConfig.cpus * 1e9;

      const hostConfig = {
        PublishAllPorts: false,
        Memory: memoryLimit,
        MemorySwap: memoryLimit,
        NanoCpus: nanoCpus,
        PidsLimit: 128,
        CapDrop: ['ALL'],
        CapAdd: ['CHOWN', 'SETGID', 'SETUID', 'NET_BIND_SERVICE'],
        SecurityOpt: ['no-new-privileges:true'],
        Tmpfs: { '/tmp': 'rw,noexec,nosuid,size=64m' },
        Ulimits: [
          { Name: 'core', Soft: 0, Hard: 0 },
          { Name: 'nofile', Soft: 1024, Hard: 4096 },
        ],
        NetworkMode: 'proxy',
        RestartPolicy: { Name: 'on-failure', MaximumRetryCount: 3 },
        LogConfig: {
          Type: 'json-file',
          Config: { 'max-size': '10m', 'max-file': '3' },
        },
        ...(process.env.ENABLE_DOCKER_STORAGE_OPT === 'true'
          ? { StorageOpt: { size: `${Math.round(tierConfig.storage / (1024 * 1024))}M` } }
          : {}),
      };

      const createWithPort = (targetPort: string) =>
        docker.createContainer({
          Image: imageName,
          name: containerName,
          Env: this.buildProxyEnv(userEnvEntries, virtualHosts, targetPort, host),
          HostConfig: hostConfig,
          Labels: {
            'codehost.project.id': projectId,
            'codehost.deployment.id': deploymentId,
          },
        });

      let container = await createWithPort(containerPort);
      await container.start();

      // Poll briefly so slower startups (e.g. DB migrations before Gunicorn/server bind) still verify ports
      const probeResult = await this.waitForListeningPorts(
        container,
        parseInt(containerPort, 10) || 80,
        { maxAttempts: 6, intervalMs: 1500 }
      );
      let actualPort: string | null = probeResult.actualPort;

      if (probeResult.running && probeResult.publicPorts.length === 0 && probeResult.loopbackPorts.length > 0) {
        emitLog(
          `> [WARNING] App is listening only on loopback (127.0.0.1:${probeResult.loopbackPorts.join(',')}) instead of 0.0.0.0 — proxy requests will fail with 502.`,
          true
        );
      }

      // Recreate only if listening ports were found and the configured VIRTUAL_PORT is not among them
      if (probeResult.running && actualPort && !probeResult.matched) {
        logger.info(`Port mismatch: proxy port=${containerPort}, actual=${actualPort}. Recreating container...`);
        emitLog(`> Detected app listening on port ${actualPort}, reconfiguring...`, true);

        await container.stop().catch((err: any) => {
          if (err?.statusCode !== 304 && err?.statusCode !== 404) throw err;
        });
        await container.remove({ force: true });

        const fixedContainer = await createWithPort(actualPort);
        await fixedContainer.start();
        await this.waitForListeningPorts(fixedContainer, parseInt(actualPort, 10), {
          maxAttempts: 4,
          intervalMs: 1500,
        });
        container = fixedContainer;
      }

      const containerInfo = await container.inspect();
      if (!containerInfo.State?.Running) {
        let crashOutput = '';
        try {
          const logsBuf = await container.logs({ stdout: true, stderr: true, tail: 50 });
          crashOutput = demuxDockerLogBuffer(logsBuf).trim();
        } catch {}
        if (crashOutput) {
          emitLog(crashOutput, true);
        }
        await container.remove({ force: true }).catch(() => {});
        throw new Error(
          `Container exited during startup (exit code ${containerInfo.State?.ExitCode ?? 'unknown'}). Check runtime logs for errors.`
        );
      }

      // Prune previous deployment image ONLY after the new container is verified running (preserves rollback on startup failure)
      if (
        oldImageToPrune &&
        oldImageToPrune !== imageName &&
        oldImageToPrune.toLowerCase().startsWith(`codehost-project-${projectId.toLowerCase()}:`)
      ) {
        docker.getImage(oldImageToPrune).remove({ force: true })
          .then(() => logger.info(`Pruned old deployment image ${oldImageToPrune}`))
          .catch((err: any) => logger.warn(`Failed to prune old image ${oldImageToPrune}: ${err.message}`));
      }

      let mappedPort: number | null = null;
      if (containerInfo.NetworkSettings.Ports) {
        const keys = Object.keys(containerInfo.NetworkSettings.Ports);
        if (keys.length > 0 && containerInfo.NetworkSettings.Ports[keys[0]]?.[0]?.HostPort) {
          mappedPort = parseInt(containerInfo.NetworkSettings.Ports[keys[0]][0].HostPort, 10);
        }
      }
      mappedPort = mappedPort || (actualPort ? parseInt(actualPort, 10) : parseInt(containerPort, 10) || null);

      emitLog('> Your app is now live!', true);
      logger.info(`Started container ${containerName} (internal: ${actualPort || containerPort})`);

      if (this.activeLogStreams.has(projectId)) {
        try {
          const oldStream = this.activeLogStreams.get(projectId);
          if (oldStream && typeof oldStream.destroy === 'function') {
            oldStream.destroy();
          }
        } catch {}
        this.activeLogStreams.delete(projectId);
      }

      const logStream = await container.logs({
        stdout: true,
        stderr: true,
        follow: true,
        tail: 50,
      });

      this.activeLogStreams.set(projectId, logStream);

      const cleanupStreamRef = () => {
        if (this.activeLogStreams.get(projectId) === logStream) {
          this.activeLogStreams.delete(projectId);
        }
      };
      (logStream as any).on?.('end', cleanupStreamRef);
      (logStream as any).on?.('close', cleanupStreamRef);
      (logStream as any).on?.('error', cleanupStreamRef);

      docker.modem.demuxStream(logStream,
        { write: (chunk: any) => { emitLog(chunk.toString()); return true; } } as any,
        { write: (chunk: any) => {
          const msg = chunk.toString();
          const isError = /error|fatal|exception/i.test(msg);
          emitLog(isError ? `[ERROR] ${msg}` : msg);
          return true;
        } } as any
      );

      await prisma.deployment.update({
        where: { id: deploymentId },
        data: { status: 'success' }
      });

      await prisma.project.update({
        where: { id: projectId },
        data: {
          status: 'running',
          containerId: container.id,
          port: mappedPort
        }
      });

      await redis.del(`free-renew-warn:${projectId}`).catch(() => {});

      if (!options?.skipStatusEmail) {
        prisma.project.findUnique({
          where: { id: projectId },
          include: { user: { select: { email: true } } }
        }).then((p) => {
          if (p?.user?.email) {
            sendServerStatusEmail(p.user.email, {
              projectName: p.name,
              status: 'running',
              projectId: p.id
            }).catch(() => {});
          }
        }).catch(() => {});
      }

      return { containerId: container.id, port: mappedPort };
    } catch (error: any) {
      if (error?.code === 'IMAGE_MISSING') {
        emitLog(`> ${error.message}`, true);
        logger.warn(`Runner skipped for project ${projectId}: missing Docker image ${imageName}`);
        throw error;
      }

      emitLog(`> Failed to launch app: ${error.message || 'Unknown error'}`, true);
      logger.error(`Runner failed for project ${projectId}`, error);
      // Clean up failed container & image if different from prior working image
      await docker.getContainer(`codehost-run-${projectId}`).remove({ force: true }).catch(() => {});
      if (imageName && imageName !== oldImageToPrune && imageName.toLowerCase().startsWith(`codehost-project-${projectId.toLowerCase()}:`)) {
        await docker.getImage(imageName).remove({ force: true }).catch(() => {});
      }
      await prisma.project.update({ where: { id: projectId }, data: { status: 'failed', containerId: null } }).catch(() => {});
      await prisma.deployment.update({ where: { id: deploymentId }, data: { status: 'failed' } }).catch(() => {});

      if (!options?.skipStatusEmail) {
        prisma.project.findUnique({
          where: { id: projectId },
          include: { user: { select: { email: true } } }
        }).then((p) => {
          if (p?.user?.email) {
            sendServerStatusEmail(p.user.email, {
              projectName: p.name,
              status: 'failed',
              projectId: p.id
            }).catch(() => {});
          }
        }).catch(() => {});
      }

      throw error;
    }
  }

  private static buildProxyEnv(
    userEnvEntries: string[],
    virtualHosts: string,
    targetPort: string,
    host: string
  ): string[] {
    return [
      ...userEnvEntries,
      `VIRTUAL_HOST=${virtualHosts}`,
      `VIRTUAL_PORT=${targetPort}`,
      `LETSENCRYPT_HOST=${virtualHosts}`,
      `LETSENCRYPT_EMAIL=admin@${host}`,
      `VIRTUAL_NETWORK=proxy`,
    ];
  }

  public static async probeContainerSockets(container: any): Promise<{
    publicPorts: number[];
    loopbackPorts: number[];
  }> {
    try {
      const exec = await container.exec({
        Cmd: [
          'sh',
          '-c',
          'netstat -tlnp 2>/dev/null || ss -tlnp 2>/dev/null || cat /proc/net/tcp /proc/net/tcp6 2>/dev/null || true',
        ],
        AttachStdout: true,
        AttachStderr: true,
      });
      const stream = await exec.start({ hijack: true, stdin: false });
      const output = await new Promise<string>((resolve) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) =>
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        );
        stream.on('end', () => resolve(demuxDockerLogBuffer(Buffer.concat(chunks))));
        setTimeout(() => resolve(demuxDockerLogBuffer(Buffer.concat(chunks))), 3000);
      });
      return parseListeningSocketsOutput(output);
    } catch {
      return { publicPorts: [], loopbackPorts: [] };
    }
  }

  public static async waitForListeningPorts(
    container: any,
    expectedPort: number,
    options: { maxAttempts?: number; intervalMs?: number } = {}
  ): Promise<{
    running: boolean;
    matched: boolean;
    actualPort: string | null;
    publicPorts: number[];
    loopbackPorts: number[];
  }> {
    const maxAttempts = Math.max(1, options.maxAttempts ?? 6);
    const intervalMs = Math.max(250, options.intervalMs ?? 1500);
    let lastLoopback: number[] = [];

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((r) => setTimeout(r, intervalMs));

      const info = await container.inspect().catch(() => null);
      if (!info?.State?.Running) {
        return {
          running: false,
          matched: false,
          actualPort: null,
          publicPorts: [],
          loopbackPorts: [],
        };
      }

      const { publicPorts, loopbackPorts } = await this.probeContainerSockets(container);
      lastLoopback = loopbackPorts;

      if (publicPorts.includes(expectedPort)) {
        return {
          running: true,
          matched: true,
          actualPort: String(expectedPort),
          publicPorts,
          loopbackPorts,
        };
      }

      if (publicPorts.length > 0) {
        return {
          running: true,
          matched: false,
          actualPort: String(publicPorts[0]),
          publicPorts,
          loopbackPorts,
        };
      }
    }

    return {
      running: true,
      matched: false,
      actualPort: null,
      publicPorts: [],
      loopbackPorts: lastLoopback,
    };
  }

  /**
   * Detect the actual port an app listens on by scanning source files,
   * project env PORT, then falling back to Docker image metadata.
   */
  private static async detectPort(
    projectId: string,
    imageName: string,
    envPort?: string
  ): Promise<string> {
    const sourceDir = path.join(process.cwd(), 'storage', 'projects', projectId, 'source');
    let imageExposedPorts: string[] = [];
    try {
      const imageDetail = await docker.getImage(imageName).inspect();
      imageExposedPorts = Object.keys(imageDetail.Config?.ExposedPorts || {});
    } catch {}

    return detectPortFromSource({
      sourceDir,
      imageExposedPorts,
      envPort,
    });
  }

  public static async getStats(projectId: string) {
    try {
      const containerName = `codehost-run-${projectId}`;
      const container = docker.getContainer(containerName);
      
      const stats = await container.stats({ stream: false });
      
      // Calculate CPU percentage
      // Formula: (cpu_delta / system_delta) * number_of_cpus * 100.0
      const cpuDelta = (stats.cpu_stats?.cpu_usage?.total_usage || 0) - (stats.precpu_stats?.cpu_usage?.total_usage || 0);
      const systemDelta = (stats.cpu_stats?.system_cpu_usage || 0) - (stats.precpu_stats?.system_cpu_usage || 0);
      const onlineCpus = stats.cpu_stats?.online_cpus || stats.cpu_stats?.cpu_usage?.percpu_usage?.length || 1;
      
      let cpuPercent = 0;
      if (systemDelta > 0 && cpuDelta > 0) {
        cpuPercent = (cpuDelta / systemDelta) * onlineCpus * 100.0;
      }

      // Memory usage (subtract reclaimable page cache on cgroup v2 / v1)
      const totalMemUsage = stats.memory_stats?.usage || 0;
      const cacheBytes =
        stats.memory_stats?.stats?.inactive_file ??
        stats.memory_stats?.stats?.cache ??
        0;
      const memUsage = Math.max(0, totalMemUsage - cacheBytes);
      const memLimit = stats.memory_stats?.limit || 0;
      const memPercent = memLimit > 0 ? (memUsage / memLimit) * 100.0 : 0;

      return {
        cpu: parseFloat((Number.isFinite(cpuPercent) ? cpuPercent : 0).toFixed(2)),
        memory: {
          usage: memUsage,
          limit: memLimit,
          percent: parseFloat((Number.isFinite(memPercent) ? memPercent : 0).toFixed(2))
        }
      };
    } catch (e) {
      return null;
    }
  }

  public static async stopContainer(projectId: string) {
    if (this.activeLogStreams.has(projectId)) {
      try {
        const stream = this.activeLogStreams.get(projectId);
        if (stream && typeof stream.destroy === 'function') {
          stream.destroy();
        }
      } catch {}
      this.activeLogStreams.delete(projectId);
    }

    try {
      const containerName = `codehost-run-${projectId}`;
      const container = docker.getContainer(containerName);
      try {
        await container.stop();
      } catch (stopErr: any) {
        // HTTP 304 means container already stopped; 404 means container absent
        if (stopErr?.statusCode !== 304 && stopErr?.statusCode !== 404) {
          throw stopErr;
        }
      }
      try {
        await container.remove({ force: true });
      } catch (rmErr: any) {
        if (rmErr?.statusCode !== 404) {
          throw rmErr;
        }
      }
      logger.info(`Stopped and removed container ${containerName}`);
    } catch (e: any) {
      logger.warn(`Could not stop container for ${projectId}: ${e.message}`);
    }
  }

  public static async restartContainer(projectId: string): Promise<boolean> {
    try {
      const containerName = `codehost-run-${projectId}`;
      const container = docker.getContainer(containerName);
      await container.restart({ t: 10 });

      const info = await container.inspect().catch(() => null);
      const envMap = new Map<string, string>();
      for (const entry of info?.Config?.Env || []) {
        const idx = entry.indexOf('=');
        if (idx > 0) envMap.set(entry.slice(0, idx), entry.slice(idx + 1));
      }
      const virtualPortStr = envMap.get('VIRTUAL_PORT') || '';
      const expectedPort = parseInt(virtualPortStr, 10) || 80;
      const onProxyNetwork = Boolean(info?.NetworkSettings?.Networks?.['proxy']);

      const probe = await this.waitForListeningPorts(container, expectedPort, {
        maxAttempts: 4,
        intervalMs: 1500,
      });

      const needsProxyReconcile =
        probe.running && (!onProxyNetwork || (probe.actualPort && !probe.matched));

      if (needsProxyReconcile) {
        const lastSuccess = await prisma.deployment.findFirst({
          where: { projectId, status: 'success' },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (lastSuccess) {
          const imageName = `codehost-project-${projectId.toLowerCase()}:${lastSuccess.id}`;
          if (await this.imageExists(imageName)) {
            logger.warn(
              `Restart detected proxy/port drift for ${projectId} (onProxy=${onProxyNetwork}, VIRTUAL_PORT=${virtualPortStr}, actual=${probe.actualPort}). Recreating container...`
            );
            await this.startContainer(projectId, lastSuccess.id, imageName, { skipStatusEmail: true });
            return true;
          }
        }
        logger.warn(
          `Container ${containerName} restarted with proxy/port drift (onProxy=${onProxyNetwork}, VIRTUAL_PORT=${virtualPortStr}, actual=${probe.actualPort}) and no saved image to recreate.`
        );
      }

      const resolvedPort = probe.actualPort
        ? parseInt(probe.actualPort, 10)
        : isValidPort(virtualPortStr)
          ? parseInt(virtualPortStr, 10)
          : undefined;

      await prisma.project.update({
        where: { id: projectId },
        data: {
          status: 'running',
          ...(resolvedPort ? { port: resolvedPort } : {}),
        },
      });
      return true;
    } catch (e: any) {
      logger.error(`Restart container failed for ${projectId}: ${e.message}`);
      throw e;
    }
  }

  public static async startExistingContainer(projectId: string): Promise<boolean> {
    try {
      const containerName = `codehost-run-${projectId}`;
      const container = docker.getContainer(containerName);
      await container.start();
      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'running' }
      });
      return true;
    } catch (e: any) {
      logger.error(`Start container failed for ${projectId}: ${e.message}`);
      throw e;
    }
  }

  public static async getLogs(projectId: string, tail: number = 100): Promise<string> {
    try {
      const containerName = `codehost-run-${projectId}`;
      const container = docker.getContainer(containerName);
      const logsBuffer = await container.logs({
        stdout: true,
        stderr: true,
        tail,
        timestamps: true,
      });
      return demuxDockerLogBuffer(logsBuffer);
    } catch (e: any) {
      return `[System] Could not retrieve container logs: ${e.message}`;
    }
  }
}
