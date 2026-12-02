import fs from 'fs-extra';
import path from 'path';
import { prisma } from '@codehost/database';
import { docker } from '@codehost/docker';
import { logger } from '@codehost/logger';
import { redis } from '@codehost/redis';
import { RESOURCE_TIERS } from '@codehost/config';
import { RunnerService } from './runner.js';
import {
  sendLowCreditWarningEmail,
  sendServerRenewalReminderEmail,
  sendServerStartedEmail,
  sendServerStoppedEmail,
  sendSevenDayPolicyAnnouncementEmail,
} from '../lib/email.js';
import {
  ensureProjectBillingCurrent,
  getEffectiveUserTier,
  recalculateUserServerLimit,
} from './billing-guard.js';

export const DEFAULT_FREE_EXPIRY_DAYS = 7;
export const DEFAULT_FREE_IDLE_MINUTES = DEFAULT_FREE_EXPIRY_DAYS * 24 * 60; // 10080 (7 days)
export const RENEWAL_REMINDER_LEAD_MINUTES = 24 * 60; // 24 hours before expiry
const LIFECYCLE_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const BILLING_CHECK_INTERVAL_MS = 60 * 60 * 1000;  // 1 hour

let lifecycleTimer: NodeJS.Timeout | null = null;
let billingTimer: NodeJS.Timeout | null = null;
let startupReconcileTimer: NodeJS.Timeout | null = null;
let isReconciling = false;
let isHibernating = false;
let isEnforcingStorage = false;
let isExpiringTiers = false;
let isProcessingBilling = false;

async function getDirectorySizeBytes(dirPath: string): Promise<number> {
  try {
    const exists = await fs.pathExists(dirPath);
    if (!exists) return 0;

    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    let total = 0;

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += await getDirectorySizeBytes(fullPath);
      } else if (entry.isFile()) {
        const stat = await fs.lstat(fullPath).catch(() => null);
        if (stat) total += stat.size;
      }
    }

    return total;
  } catch {
    return 0;
  }
}

async function stopContainerIfUnlocked(projectId: string): Promise<boolean> {
  const locked = await redis.exists(`deploy-lock:${projectId}`).catch(() => 0);
  if (locked === 1) return false;
  await RunnerService.stopContainer(projectId);
  await prisma.project.update({
    where: { id: projectId },
    data: { status: 'stopped', containerId: null },
  });
  return true;
}

export type FreeTierExpiryAction = 'active' | 'send_warning' | 'wait_grace' | 'pause';

/**
 * Decide lifecycle action for a running free-tier project:
 * guarantees a 24h warning grace window before any automatic pause.
 */
export function evaluateFreeTierExpiry(params: {
  updatedAtMs: number;
  nowMs: number;
  ttlMs: number;
  reminderLeadMs: number;
  warnGraceUntilMs: number | null;
}): FreeTierExpiryAction {
  const expiresAtMs = params.updatedAtMs + params.ttlMs;
  if (params.nowMs < expiresAtMs - params.reminderLeadMs) return 'active';
  if (params.nowMs < expiresAtMs) {
    return params.warnGraceUntilMs !== null ? 'wait_grace' : 'send_warning';
  }
  if (params.warnGraceUntilMs === null) return 'send_warning';
  if (params.nowMs < params.warnGraceUntilMs) return 'wait_grace';
  return 'pause';
}

/**
 * Monitor free-tier servers on a 7-day renewal window:
 * - Send a renewal reminder email ~24h before expiration (or before any overdue pause).
 * - Pause containers past the 7-day + grace window without renewal and notify the owner.
 */
export async function hibernateIdleFreeProjects(): Promise<void> {
  if (isHibernating) return;
  isHibernating = true;
  try {
    const nowMs = Date.now();
    const ttlMinutes = Math.max(60, Number(process.env.FREE_TIER_IDLE_MINUTES) || DEFAULT_FREE_IDLE_MINUTES);
    const reminderLeadMinutes = Math.min(RENEWAL_REMINDER_LEAD_MINUTES, Math.floor(ttlMinutes / 7));
    const ttlMs = ttlMinutes * 60 * 1000;
    const reminderLeadMs = reminderLeadMinutes * 60 * 1000;
    const reminderCutoff = new Date(nowMs - (ttlMs - reminderLeadMs));

    const candidateProjects = await prisma.project.findMany({
      where: {
        tier: 'free',
        status: 'running',
        updatedAt: { lt: reminderCutoff },
      },
      include: {
        user: {
          select: {
            email: true,
            username: true,
            name: true,
            tier: true,
            tierExpiresAt: true,
          },
        },
      },
    });

    for (const project of candidateProjects) {
      // Do not auto-pause free projects currently boosted by an active paid/hackathon pass
      if (getEffectiveUserTier(project.user) !== 'free') {
        continue;
      }

      const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
      if (locked === 1) continue;

      try {
        const updatedAtMs = project.updatedAt.getTime();
        const expiresAtMs = updatedAtMs + ttlMs;
        const warnKey = `free-renew-warn:${project.id}`;
        const rawWarn = await redis.get(warnKey).catch(() => null);
        const parsedWarn = rawWarn !== null ? Number(rawWarn) : NaN;
        const warnGraceUntilMs =
          rawWarn === null
            ? null
            : Number.isFinite(parsedWarn) && parsedWarn > 1_000_000_000_000
              ? parsedWarn
              : expiresAtMs;

        let action = evaluateFreeTierExpiry({
          updatedAtMs,
          nowMs,
          ttlMs,
          reminderLeadMs,
          warnGraceUntilMs,
        });

        // If user has no email on file and is past expiry, pause directly instead of waiting to warn.
        if (action === 'send_warning' && !project.user?.email) {
          if (nowMs >= expiresAtMs) {
            action = 'pause';
          } else {
            continue;
          }
        }

        if (action === 'send_warning' && project.user?.email) {
          const graceUntilMs = Math.max(expiresAtMs, nowMs + reminderLeadMs);
          const ttlSeconds = Math.max(3600, Math.ceil((graceUntilMs - nowMs) / 1000) + 48 * 3600);
          await redis.set(warnKey, String(graceUntilMs), 'EX', ttlSeconds).catch(() => {});
          const hoursRemaining = Math.max(1, Math.ceil((graceUntilMs - nowMs) / (60 * 60 * 1000)));
          sendServerRenewalReminderEmail(project.user.email, {
            username: project.user.username,
            projectName: project.name,
            projectId: project.id,
            hoursRemaining,
            expiresAt: new Date(graceUntilMs),
          }).catch(() => {});
          logger.info(`Sent 7-day renewal reminder for free-tier project ${project.id} (${project.name})`);
        } else if (action === 'pause') {
          const stopped = await stopContainerIfUnlocked(project.id);
          if (!stopped) continue;
          await redis.del(`idle-net:${project.id}`, warnKey).catch(() => {});
          if (project.user?.email) {
            sendServerStoppedEmail(project.user.email, {
              username: project.user.username,
              projectName: project.name,
              projectId: project.id,
              reason: 'inactivity',
            }).catch(() => {});
          }
          logger.info(`Paused unrenewed free-tier project ${project.id} (${project.name}) after ${ttlMinutes}m window`);
        }
      } catch (err) {
        logger.error({ error: err }, `Failed to process 7-day lifecycle for free-tier project ${project.id}`);
      }
    }
  } finally {
    isHibernating = false;
  }
}

/**
 * Downgrade users whose time-limited tier (e.g. Hackathon Pass) has expired
 * and stop any running containers beyond their reverted server limit.
 */
export async function expireTimedTiers(): Promise<void> {
  if (isExpiringTiers) return;
  isExpiringTiers = true;
  try {
    const now = new Date();
    const expiredUsers = await prisma.user.findMany({
      where: {
        tier: { not: 'free' },
        tierExpiresAt: { lt: now },
      },
      select: { id: true, tier: true, serverLimit: true },
    });

    for (const user of expiredUsers) {
      try {
        await prisma.user.update({
          where: { id: user.id },
          data: { tier: 'free', tierExpiresAt: null },
        });

        const nextServerLimit = await recalculateUserServerLimit(prisma, user.id);

        const runningFreeProjects = await prisma.project.findMany({
          where: { userId: user.id, status: 'running', tier: 'free' },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, name: true },
        });

        const allProjectsCount = await prisma.project.count({ where: { userId: user.id } });
        if (allProjectsCount > nextServerLimit && runningFreeProjects.length > 0) {
          const paidCount = await prisma.project.count({
            where: { userId: user.id, tier: { not: 'free' } },
          });
          const allowedFreeRunning = Math.max(0, nextServerLimit - paidCount);
          const excess = runningFreeProjects.slice(allowedFreeRunning);
          for (const p of excess) {
            await stopContainerIfUnlocked(p.id).catch(() => {});
            logger.info(`Stopped excess free container ${p.id} (${p.name}) after Hackathon Pass expiration`);
          }
        }

        logger.info(`Expired timed tier (${user.tier}) for user ${user.id}; reverted to free (serverLimit=${nextServerLimit})`);
      } catch (err) {
        logger.error({ error: err }, `Failed to expire timed tier for user ${user.id}`);
      }
    }
  } finally {
    isExpiringTiers = false;
  }
}

/**
 * Enforce tier storage quotas on running projects by checking workspace + container writable layer disk usage.
 */
export async function enforceStorageQuotas(): Promise<void> {
  if (isEnforcingStorage) return;
  isEnforcingStorage = true;
  try {
    const runningProjects = await prisma.project.findMany({
      where: { status: 'running' },
      select: {
        id: true,
        name: true,
        tier: true,
        user: { select: { email: true, username: true } },
      },
    });

    const containersList: any[] = await (docker.listContainers({ all: false, size: true }) as unknown as Promise<any[]>).catch(() => []);
    const containerSizeByName = new Map<string, number>();
    for (const c of containersList) {
      const rwSize = Number(c?.SizeRw) || 0;
      for (const n of c?.Names || []) {
        containerSizeByName.set(String(n).replace(/^\//, ''), rwSize);
      }
    }

    for (const project of runningProjects) {
      const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
      if (locked === 1) continue;

      const tierConfig = RESOURCE_TIERS[project.tier] || RESOURCE_TIERS.free;
      const projectDir = path.join(process.cwd(), 'storage', 'projects', project.id);
      const workspaceBytes = await getDirectorySizeBytes(projectDir);
      const containerRwBytes = containerSizeByName.get(`codehost-run-${project.id}`) || 0;
      const usedBytes = workspaceBytes + containerRwBytes;

      if (usedBytes > tierConfig.storage) {
        logger.warn(
          `Project ${project.id} (${project.name}) exceeded ${tierConfig.label} storage quota (${usedBytes} > ${tierConfig.storage} bytes)`
        );

        try {
          const stopped = await stopContainerIfUnlocked(project.id);
          if (stopped) {
            logger.info(`Stopped project ${project.id} for exceeding storage quota`);
            if (project.user?.email) {
              sendServerStoppedEmail(project.user.email, {
                username: project.user.username,
                projectName: project.name,
                projectId: project.id,
                reason: 'storage',
              }).catch(() => {});
            }
          }
        } catch (err) {
          logger.error({ error: err }, `Failed to stop project ${project.id} exceeding storage quota`);
        }
      }
    }
  } finally {
    isEnforcingStorage = false;
  }
}

/**
 * Process recurring 30-day credit charges for active paid-tier projects.
 */
export async function processMonthlyBilling(): Promise<void> {
  if (isProcessingBilling) return;
  isProcessingBilling = true;
  try {
    await expireTimedTiers();

    const paidProjects = await prisma.project.findMany({
      where: { tier: { not: 'free' }, status: 'running' },
      include: { user: true },
    });

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const twentySevenDaysAgo = new Date(Date.now() - 27 * 24 * 60 * 60 * 1000);

    for (const project of paidProjects) {
      const tierConfig = RESOURCE_TIERS[project.tier];
      if (!tierConfig || tierConfig.creditsPerMonth === 0) continue;

      const wallet = await prisma.wallet.findUnique({ where: { userId: project.userId } });
      if (!wallet) {
        await stopContainerIfUnlocked(project.id).catch(() => {});
        logger.warn(`Stopped paid project ${project.id} because owner ${project.userId} has no wallet`);
        continue;
      }

      const billingOutcome = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${project.id}))`;

        const lastCharge = await tx.transaction.findFirst({
          where: { walletId: wallet.id, type: 'tier_charge', projectId: project.id },
          orderBy: { createdAt: 'desc' },
        });

        const referenceDate = lastCharge ? lastCharge.createdAt : project.createdAt;
        if (referenceDate > thirtyDaysAgo) {
          return { action: 'skip' as const, referenceDate };
        }

        const res = await tx.wallet.updateMany({
          where: { id: wallet.id, balance: { gte: tierConfig.creditsPerMonth } },
          data: { balance: { decrement: tierConfig.creditsPerMonth } },
        });
        if (res.count === 0) {
          return { action: 'insufficient' as const, referenceDate };
        }

        await tx.transaction.create({
          data: {
            walletId: wallet.id,
            amount: -tierConfig.creditsPerMonth,
            type: 'tier_charge',
            description: `Monthly charge for ${project.name} (${tierConfig.label} tier)`,
            projectId: project.id,
          },
        });
        return { action: 'charged' as const, referenceDate };
      });

      if (billingOutcome.action === 'skip') {
        if (
          billingOutcome.referenceDate <= twentySevenDaysAgo &&
          wallet.balance < tierConfig.creditsPerMonth &&
          project.user?.email
        ) {
          const warnKey = `low-credit-warn:${project.id}`;
          const alreadyWarned = await redis.get(warnKey).catch(() => null);
          if (!alreadyWarned) {
            await redis.set(warnKey, '1', 'EX', 24 * 60 * 60).catch(() => {});
            sendLowCreditWarningEmail(project.user.email, {
              balance: wallet.balance,
              projectName: project.name,
            }).catch(() => {});
            logger.info(`Sent pre-renewal low-credit warning for project ${project.id}`);
          }
        }
        continue;
      }

      if (billingOutcome.action === 'charged') {
        logger.info(`Charged ${tierConfig.creditsPerMonth} credits for project ${project.id}`);
      } else {
        try {
          const stopped = await stopContainerIfUnlocked(project.id);
          logger.info(`Stopped project ${project.id} due to insufficient credits`);
          if (stopped && project.user?.email) {
            sendServerStoppedEmail(project.user.email, {
              username: project.user.username,
              projectName: project.name,
              projectId: project.id,
              reason: 'billing',
            }).catch(() => {});
          }
        } catch (err) {
          logger.error({ error: err }, `Failed to stop project ${project.id} for billing`);
        }
      }
    }
  } finally {
    isProcessingBilling = false;
  }
}

/**
 * Reconcile DB project status ('running' / stale 'building') with actual Docker container state & deploy locks.
 */
export async function reconcileContainerStates(): Promise<void> {
  if (isReconciling) return;
  isReconciling = true;
  try {
    const runningProjects = await prisma.project.findMany({
      where: { status: 'running' },
      select: { id: true, name: true },
    });

    for (const project of runningProjects) {
      try {
        const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
        if (locked === 1) continue;

        const container = docker.getContainer(`codehost-run-${project.id}`);
        const info = await container.inspect().catch(() => null);

        if (!info || !info.State?.Running) {
          const nextStatus = info?.State?.ExitCode && info.State.ExitCode !== 0 ? 'failed' : 'stopped';
          await prisma.project.update({
            where: { id: project.id },
            data: { status: nextStatus, containerId: null },
          });
          logger.warn(`Reconciled crashed/missing container for ${project.id} (${project.name}) -> ${nextStatus}`);
        }
      } catch (err) {
        logger.error({ error: err }, `Failed to reconcile container state for ${project.id}`);
      }
    }

    // Recover projects/deployments stuck in 'building'/'queued' after an unclean server restart
    const buildingCutoff = new Date(Date.now() - 2 * 60 * 1000);
    const stuckBuilding = await prisma.project.findMany({
      where: { status: 'building', updatedAt: { lt: buildingCutoff } },
      select: { id: true, name: true },
    });

    for (const project of stuckBuilding) {
      const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
      if (locked === 1) continue;

      await prisma.deployment.updateMany({
        where: { projectId: project.id, status: { in: ['queued', 'building'] } },
        data: { status: 'failed', logs: 'Build interrupted by server restart or worker timeout.' },
      }).catch(() => {});
      await prisma.project.update({
        where: { id: project.id },
        data: { status: 'failed' },
      }).catch(() => {});
      logger.warn(`Recovered stuck building project ${project.id} (${project.name}) -> failed`);
    }
  } finally {
    isReconciling = false;
  }
}

export async function cleanupStaleTempFiles(): Promise<void> {
  const cutoffMs = Date.now() - 30 * 60 * 1000;
  const dirs = [
    path.join(process.cwd(), 'tmp', 'uploads'),
    path.join(process.cwd(), 'tmp', 'builds'),
    path.join(process.cwd(), 'tmp', 'clones'),
  ];
  for (const dir of dirs) {
    try {
      if (!(await fs.pathExists(dir))) continue;
      const entries = await fs.readdir(dir);
      for (const name of entries) {
        const full = path.join(dir, name);
        const stat = await fs.lstat(full).catch(() => null);
        if (stat && stat.mtimeMs < cutoffMs) {
          await fs.remove(full).catch(() => {});
        }
      }
    } catch {
      // Ignore transient cleanup errors
    }
  }
}

async function runPeriodicMaintenance(): Promise<void> {
  await expireTimedTiers().catch((error) => logger.error({ error }, 'Timed tier expiry error'));
  await reconcileContainerStates().catch((error) => logger.error({ error }, 'State reconciliation error'));
  await hibernateIdleFreeProjects().catch((error) => logger.error({ error }, 'Idle hibernation error'));
  await enforceStorageQuotas().catch((error) => logger.error({ error }, 'Storage quota check error'));
  await cleanupStaleTempFiles().catch(() => {});
}

export interface StartAllSummary {
  totalEligible: number;
  alreadyRunning: number;
  started: number;
  skipped: number;
  failed: number;
  emailedUsers: number;
}

/**
 * Start all stopped/idle servers that have a successful deployment and pass billing checks.
 * Runs in bounded batches of 3 to avoid overwhelming the host Docker daemon.
 */
export async function startAllEligibleServers(options?: {
  notifyUsers?: boolean;
  notifySevenDayPolicy?: boolean;
  initiatedBy?: string;
}): Promise<StartAllSummary> {
  const alreadyRunning = await prisma.project.count({ where: { status: 'running' } });

  const candidates = await prisma.project.findMany({
    where: {
      status: { in: ['stopped', 'idle'] },
      deployments: { some: { status: 'success' } },
    },
    include: {
      deployments: {
        where: { status: 'success' },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      user: { select: { email: true, username: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  let started = 0;
  let skipped = 0;
  let failed = 0;
  let emailedUsers = 0;

  for (let i = 0; i < candidates.length; i += 3) {
    const batch = candidates.slice(i, i + 3);
    await Promise.allSettled(
      batch.map(async (p) => {
        const lastSuccess = p.deployments[0];
        if (!lastSuccess) {
          skipped++;
          return;
        }
        const locked = await redis.exists(`deploy-lock:${p.id}`).catch(() => 0);
        if (locked === 1) {
          skipped++;
          return;
        }
        const billingCheck = await ensureProjectBillingCurrent(p.id, p.userId).catch(() => ({ ok: false }));
        if (!billingCheck.ok) {
          skipped++;
          return;
        }

        try {
          try {
            await RunnerService.startExistingContainer(p.id);
          } catch {
            const imageName = `codehost-project-${p.id.toLowerCase()}:${lastSuccess.id}`;
            const hasImage = await RunnerService.imageExists(imageName);
            if (!hasImage) {
              skipped++;
              logger.info(`Skipping server ${p.id} (${p.name}) — Docker image was previously pruned; redeploy required`);
              return;
            }
            await RunnerService.startContainer(p.id, lastSuccess.id, imageName, { skipStatusEmail: true });
          }

          await redis.del(`free-renew-warn:${p.id}`).catch(() => {});
          started++;

          if (options?.notifyUsers && p.user?.email) {
            sendServerStartedEmail(p.user.email, {
              username: p.user.username,
              projectName: p.name,
              projectId: p.id,
              customDomain: p.customDomain,
              trigger: 'admin',
            }).catch(() => {});
          }
        } catch (err) {
          failed++;
          logger.warn({ err }, `Failed to start eligible server ${p.id} (${p.name})`);
        }
      })
    );
  }

  if (options?.notifySevenDayPolicy) {
    const runningProjects = await prisma.project.findMany({
      where: { status: 'running' },
      select: {
        name: true,
        user: { select: { id: true, email: true, username: true } },
      },
    });

    const userServersMap = new Map<
      string,
      { email: string; username?: string | null; projectNames: string[] }
    >();

    for (const rp of runningProjects) {
      if (!rp.user?.id || !rp.user?.email) continue;
      const existing = userServersMap.get(rp.user.id);
      if (existing) {
        existing.projectNames.push(rp.name);
      } else {
        userServersMap.set(rp.user.id, {
          email: rp.user.email,
          username: rp.user.username,
          projectNames: [rp.name],
        });
      }
    }

    const renewedUntil = new Date(Date.now() + DEFAULT_FREE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
    for (const [userId, info] of userServersMap.entries()) {
      const dedupKey = `seven-day-rollout-email:${userId}`;
      const alreadySent = await redis.get(dedupKey).catch(() => null);
      if (alreadySent) continue;

      const sent = await sendSevenDayPolicyAnnouncementEmail(info.email, {
        username: info.username || undefined,
        projectNames: info.projectNames,
        renewedUntil,
      }).catch(() => false);

      if (sent) {
        await redis.set(dedupKey, '1', 'EX', 30 * 24 * 60 * 60).catch(() => {});
        emailedUsers++;
      }
    }
  }

  logger.info(
    `startAllEligibleServers (${options?.initiatedBy || 'manual'}): alreadyRunning=${alreadyRunning}, totalEligible=${candidates.length}, started=${started}, skipped=${skipped}, failed=${failed}, emailedUsers=${emailedUsers}`
  );
  return {
    totalEligible: candidates.length,
    alreadyRunning,
    started,
    skipped,
    failed,
    emailedUsers,
  };
}

/**
 * Start background lifecycle and billing intervals.
 */
export function startLifecycleJobs(): void {
  stopLifecycleJobs();

  startupReconcileTimer = setTimeout(async () => {
    try {
      await reconcileContainerStates();
      if (process.env.AUTO_START_SERVERS_ON_BOOT !== 'false') {
        const bootLock = await redis.set('system:startup-boot-servers', '1', 'EX', 300, 'NX').catch(() => 'OK');
        if (bootLock === 'OK') {
          await startAllEligibleServers({ notifyUsers: false, initiatedBy: 'system-boot' });
        }
      }
    } catch (error) {
      logger.error({ error }, 'Startup reconciliation/boot error');
    }
  }, 5_000);
  startupReconcileTimer.unref?.();

  lifecycleTimer = setInterval(() => {
    void runPeriodicMaintenance();
  }, LIFECYCLE_CHECK_INTERVAL_MS);

  billingTimer = setInterval(() => {
    processMonthlyBilling().catch((error) => logger.error({ error }, 'Billing cron error'));
  }, BILLING_CHECK_INTERVAL_MS);
}

/**
 * Clear background lifecycle timers during graceful shutdown.
 */
export function stopLifecycleJobs(): void {
  if (startupReconcileTimer) {
    clearTimeout(startupReconcileTimer);
    startupReconcileTimer = null;
  }
  if (lifecycleTimer) {
    clearInterval(lifecycleTimer);
    lifecycleTimer = null;
  }
  if (billingTimer) {
    clearInterval(billingTimer);
    billingTimer = null;
  }
}
