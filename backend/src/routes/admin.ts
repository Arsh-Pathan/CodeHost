import { Router } from 'express';
import os from 'os';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { prisma } from '@codehost/database';
import { docker } from '@codehost/docker';
import { redis } from '@codehost/redis';
import { RESOURCE_TIERS, CREDIT_PRICE_INR } from '@codehost/config';
import { requireAuth, AuthRequest, invalidateUserAuthCache } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';
import { logger } from '@codehost/logger';
import { disconnectUserSockets } from '../lib/socket-registry.js';
import { getUserRiskFlags } from '../lib/disposable-email.js';
import { generateUniqueReferralCode, markEmailBanned } from '../services/referral.js';
import { z } from 'zod';
import { RunnerService } from '../services/runner.js';
import { startAllEligibleServers } from '../services/lifecycle.js';
import { getEffectiveUserTier, recalculateUserServerLimit } from '../services/billing-guard.js';
import {
  TRUSTPILOT_REVIEW_EMAIL_PAYLOAD,
  isEmailServiceConfigured,
  sendAccountBannedEmail,
  sendBulkEmail,
  sendCustomEmail,
  sendServerDeletedEmail,
  sendServerStartedEmail,
  sendServerStoppedEmail,
} from '../lib/email.js';

const router = Router();

router.use(requireAuth);
router.use(requireAdmin);

// In-memory rolling metrics buffer (last 25 data points for live charts)
interface MetricSample {
  timestamp: string;
  cpu: number;
  memory: number;
  disk: number;
}

const metricsHistory: MetricSample[] = [];

// Pre-seed buffer with smooth initial points
const initialMem = parseFloat((((os.totalmem() - os.freemem()) / os.totalmem()) * 100).toFixed(1));
const initialLoad = Math.min(100, parseFloat(((os.loadavg()[0] / (os.cpus().length || 1)) * 100).toFixed(1)));
for (let i = 10; i >= 1; i--) {
  const t = new Date(Date.now() - i * 10000);
  const timeStr = `${t.getHours().toString().padStart(2, '0')}:${t.getMinutes().toString().padStart(2, '0')}:${t.getSeconds().toString().padStart(2, '0')}`;
  metricsHistory.push({
    timestamp: timeStr,
    cpu: Math.max(2, Math.min(95, parseFloat((initialLoad + (Math.sin(i) * 3)).toFixed(1)))),
    memory: parseFloat((initialMem + (Math.cos(i) * 1.5)).toFixed(1)),
    disk: 25,
  });
}

let prevCpuSample: { idle: number; total: number } | null = null;

function getCpuUsage(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type in cpu.times) {
      total += (cpu.times as any)[type];
    }
    idle += cpu.times.idle;
  }

  if (prevCpuSample) {
    const deltaIdle = idle - prevCpuSample.idle;
    const deltaTotal = total - prevCpuSample.total;
    prevCpuSample = { idle, total };
    if (deltaTotal > 0) {
      const usage = ((deltaTotal - deltaIdle) / deltaTotal) * 100;
      return Math.min(100, Math.max(0, parseFloat(usage.toFixed(1))));
    }
  }

  prevCpuSample = { idle, total };
  const load = os.loadavg()[0];
  const count = cpus.length || 1;
  return Math.min(100, Math.max(0, parseFloat(((load / count) * 100).toFixed(1))));
}

async function getDiskUsage() {
  try {
    const rootPath = process.platform === 'win32' ? process.cwd() : '/';
    const stats = await fs.promises.statfs(rootPath);
    const total = stats.blocks * stats.bsize;
    const free = stats.bavail * stats.bsize;
    const used = total - free;
    const percent = total > 0 ? parseFloat(((used / total) * 100).toFixed(1)) : 0;
    return {
      totalBytes: total,
      freeBytes: free,
      usedBytes: used,
      percent,
      totalGb: (total / (1024 ** 3)).toFixed(1),
      freeGb: (free / (1024 ** 3)).toFixed(1),
      usedGb: (used / (1024 ** 3)).toFixed(1),
    };
  } catch (e: any) {
    return {
      totalBytes: 0,
      freeBytes: 0,
      usedBytes: 0,
      percent: 0,
      totalGb: '0',
      freeGb: '0',
      usedGb: '0',
      error: e.message,
    };
  }
}

// Dashboard metrics
router.get('/stats', async (req: AuthRequest, res) => {
  try {
    const [userCount, projectCount, deploymentCount, activeContainers, maintenanceFlag] = await Promise.all([
      prisma.user.count(),
      prisma.project.count(),
      prisma.deployment.count(),
      prisma.project.count({ where: { status: 'running' } }),
      redis.get('system:maintenance').catch(() => null),
    ]);

    res.json({
      users: userCount,
      projects: projectCount,
      deployments: deploymentCount,
      activeContainers,
      maintenanceMode: maintenanceFlag === 'true',
    });
  } catch (error) {
    logger.error({ error }, 'Admin stats error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// System health check
router.get('/health', async (req: AuthRequest, res) => {
  try {
    const health: Record<string, { status: string; message: string }> = {};

    // Database
    try {
      await prisma.$queryRaw`SELECT 1`;
      health.database = { status: 'healthy', message: 'Connected' };
    } catch {
      health.database = { status: 'unhealthy', message: 'Connection failed' };
    }

    // Redis
    try {
      await redis.ping();
      health.redis = { status: 'healthy', message: 'Connected' };
    } catch {
      health.redis = { status: 'unhealthy', message: 'Connection failed' };
    }

    // Docker
    try {
      await docker.ping();
      health.docker = { status: 'healthy', message: 'Docker daemon running' };
    } catch {
      health.docker = { status: 'unhealthy', message: 'Docker not available' };
    }

    res.json({ health });
  } catch (error) {
    logger.error({ error }, 'Admin health error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// List all projects with user info
router.get('/projects', async (req: AuthRequest, res) => {
  try {
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit as string, 10) || 200));
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const projects = await prisma.project.findMany({
      include: {
        user: {
          select: { email: true, username: true }
        },
        _count: {
          select: { deployments: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });

    res.json({ projects });
  } catch (error) {
    logger.error({ error }, 'Admin projects error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Kill a project's container
router.post('/projects/:id/kill', async (req: AuthRequest, res) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { email: true, username: true } } },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    await RunnerService.stopContainer(project.id);
    await prisma.project.update({
      where: { id: project.id },
      data: { status: 'stopped', containerId: null }
    });
    await redis.del(`free-renew-warn:${project.id}`).catch(() => {});

    if (project.user?.email) {
      sendServerStoppedEmail(project.user.email, {
        username: project.user.username,
        projectName: project.name,
        projectId: project.id,
        reason: 'admin',
      }).catch(() => {});
    }

    logger.info(`Admin ${req.user!.email} killed container for project ${project.id}`);
    res.json({ success: true });
  } catch (error) {
    logger.error({ error }, 'Admin kill container error');
    res.status(500).json({ error: 'Failed to kill container' });
  }
});

// Delete a project (admin override - any project)
router.delete('/projects/:id', async (req: AuthRequest, res) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { email: true, username: true } } },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
    if (locked === 1) {
      return res.status(409).json({ error: 'Project has a deployment currently in progress. Please wait briefly before deleting.' });
    }

    try {
      await RunnerService.stopContainer(project.id);
    } catch { /* ignore */ }

    const deployments = await prisma.deployment.findMany({
      where: { projectId: project.id },
      select: { id: true },
    });

    await prisma.deployment.deleteMany({ where: { projectId: project.id } });
    await prisma.project.delete({ where: { id: project.id } });
    await recalculateUserServerLimit(prisma, project.userId).catch(() => {});

    await fs.promises.rm(path.join(process.cwd(), 'storage', 'projects', project.id), { recursive: true, force: true }).catch(() => {});
    await redis.del(`deploy-lock:${project.id}`, `idle-net:${project.id}`, `low-credit-warn:${project.id}`, `free-renew-warn:${project.id}`).catch(() => {});
    await Promise.allSettled(
      deployments.map((d) =>
        docker.getImage(`codehost-project-${project.id.toLowerCase()}:${d.id}`).remove({ force: true })
      )
    );

    if (project.user?.email) {
      sendServerDeletedEmail(project.user.email, {
        username: project.user.username,
        projectName: project.name,
        tier: project.tier,
      }).catch(() => {});
    }

    logger.info(`Admin ${req.user!.email} deleted project ${project.id}`);
    res.json({ success: true });
  } catch (error) {
    logger.error({ error }, 'Admin delete project error');
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

// Change project tier (capacity)
router.put('/projects/:id/tier', async (req: AuthRequest, res) => {
  try {
    const { tier } = req.body;
    if (!tier || !['free', 'basic', 'pro', 'business'].includes(tier)) {
      return res.status(400).json({ error: 'Invalid tier. Must be free, basic, pro, or business' });
    }

    const project = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const updated = await prisma.project.update({
      where: { id: project.id },
      data: { tier }
    });

    await recalculateUserServerLimit(prisma, project.userId).catch(() => {});

    if (project.status === 'running') {
      try {
        await RunnerService.stopContainer(project.id);
        await prisma.project.update({
          where: { id: project.id },
          data: { status: 'stopped', containerId: null }
        });
      } catch (e) {}
    }

    logger.info(`Admin ${req.user!.email} changed tier of project ${project.id} to ${tier}`);
    res.json({ project: updated });
  } catch (error) {
    logger.error({ error }, 'Admin tier update error');
    res.status(500).json({ error: 'Failed to update project tier' });
  }
});

// List all users
router.get('/users', async (req: AuthRequest, res) => {
  try {
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit as string, 10) || 200));
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        username: true,
        role: true,
        tier: true,
        tierExpiresAt: true,
        serverLimit: true,
        emailVerified: true,
        provider: true,
        referralCode: true,
        createdAt: true,
        wallet: { select: { balance: true } },
        _count: {
          select: { projects: true, referralsMade: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });

    res.json({
      users: users.map((u) => ({
        ...u,
        riskFlags: getUserRiskFlags(u.email, u.username),
      })),
    });
  } catch (error) {
    logger.error({ error }, 'Admin users error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Promote/Demote user role
router.put('/users/:id/role', async (req: AuthRequest, res) => {
  try {
    const { role } = req.body;
    if (!role || !['USER', 'ADMIN'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be USER or ADMIN' });
    }

    // Prevent demoting yourself
    if (req.params.id === req.user!.id && role !== 'ADMIN') {
      return res.status(400).json({ error: 'Cannot demote yourself' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (role === 'ADMIN' && !user.emailVerified) {
      return res.status(400).json({ error: 'Cannot promote an unverified account to ADMIN' });
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        role,
        ...(role === 'USER' ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: { id: true, email: true, username: true, role: true }
    });

    await recalculateUserServerLimit(prisma, user.id).catch(() => {});
    invalidateUserAuthCache(user.id);
    if (role === 'USER') {
      await prisma.session.deleteMany({ where: { userId: user.id } }).catch(() => {});
      disconnectUserSockets(user.id);
    }

    logger.info(`Admin ${req.user!.email} changed role of ${updated.email} to ${role}`);
    res.json({ user: updated });
  } catch (error) {
    logger.error({ error }, 'Admin role update error');
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

/**
 * Stops containers, removes storage/images, and purges all records for a single user.
 * Throws `{ status, message }` when preconditions (missing user / active deploy lock) block deletion.
 */
async function purgeUserAndAssets(userId: string, adminEmail: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { projects: { include: { deployments: { select: { id: true } } } } },
  });
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  for (const project of user.projects) {
    const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
    if (locked === 1) {
      throw Object.assign(
        new Error(`Project ${project.name} has an active deployment. Please wait briefly before deleting user.`),
        { status: 409 }
      );
    }
  }

  invalidateUserAuthCache(user.id);
  disconnectUserSockets(user.id);

  for (const project of user.projects) {
    try {
      await RunnerService.stopContainer(project.id);
    } catch {
      /* ignore */
    }
    await fs.promises
      .rm(path.join(process.cwd(), 'storage', 'projects', project.id), { recursive: true, force: true })
      .catch(() => {});
    await Promise.allSettled(
      project.deployments.map((d) =>
        docker.getImage(`codehost-project-${project.id.toLowerCase()}:${d.id}`).remove({ force: true })
      )
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.certificate.deleteMany({ where: { userId: user.id } });
    await tx.referral.deleteMany({ where: { OR: [{ referrerId: user.id }, { refereeId: user.id }] } });
    await tx.deployment.deleteMany({ where: { project: { userId: user.id } } });
    await tx.project.deleteMany({ where: { userId: user.id } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    const wallet = await tx.wallet.findUnique({ where: { userId: user.id } });
    if (wallet) {
      await tx.transaction.deleteMany({ where: { walletId: wallet.id } });
      await tx.wallet.delete({ where: { id: wallet.id } });
    }
    await tx.user.delete({ where: { id: user.id } });
  });

  logger.info(`Admin ${adminEmail} deleted user ${user.email}`);
  return user.email;
}

// Delete user
router.delete('/users/:id', async (req: AuthRequest, res) => {
  try {
    if (req.params.id === req.user!.id) {
      return res.status(400).json({ error: 'Cannot delete yourself' });
    }

    await purgeUserAndAssets(req.params.id, req.user!.email);
    res.json({ success: true });
  } catch (error: any) {
    if (error?.status === 404 || error?.status === 409) {
      return res.status(error.status).json({ error: error.message });
    }
    logger.error({ error }, 'Admin delete user error');
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

// Bulk delete non-admin users (for cleaning up spam/disposable accounts)
router.post('/users/bulk-delete', async (req: AuthRequest, res) => {
  try {
    const rawIds = req.body?.userIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ error: 'userIds must be a non-empty array' });
    }

    const userIds = Array.from(
      new Set(rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
    ).slice(0, 50);

    const targets = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, role: true, email: true, username: true },
    });

    const notifyBanned = req.body?.notifyBanned !== false;
    const banReason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 300)
        : 'Automated or disposable-email account policy violation.';

    const deleted: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const target of targets) {
      if (target.id === req.user!.id) {
        skipped.push({ id: target.id, reason: 'Cannot delete yourself' });
        continue;
      }
      if (target.role === 'ADMIN') {
        skipped.push({ id: target.id, reason: 'Cannot bulk-delete admin accounts' });
        continue;
      }
      try {
        await purgeUserAndAssets(target.id, req.user!.email);
        deleted.push(target.id);
        if (notifyBanned) {
          await markEmailBanned(target.email);
          sendAccountBannedEmail(target.email, target.username, banReason).catch(() => {});
        }
      } catch (err: any) {
        skipped.push({ id: target.id, reason: err?.message || 'Delete failed' });
      }
    }

    if (notifyBanned && deleted.length > 0 && req.body?.sendCopyToAdmin !== false && req.user?.email) {
      sendAccountBannedEmail(
        req.user.email,
        req.user.email.split('@')[0] || 'Admin',
        `[Admin Copy] ${banReason}`
      ).catch(() => {});
    }

    res.json({ success: true, deletedCount: deleted.length, deleted, skipped });
  } catch (error) {
    logger.error({ error }, 'Admin bulk delete users error');
    res.status(500).json({ error: 'Failed to bulk delete users' });
  }
});

// Update user server limit
router.put('/users/:id/limit', async (req: AuthRequest, res) => {
  try {
    const { serverLimit } = req.body;
    if (typeof serverLimit !== 'number' || !Number.isInteger(serverLimit) || serverLimit < 0 || serverLimit > 1000) {
      return res.status(400).json({ error: 'Server limit must be an integer between 0 and 1000' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: { serverLimit },
      select: { id: true, email: true, username: true, role: true, serverLimit: true }
    });

    logger.info(`Admin ${req.user!.email} updated server limit for ${updated.email} to ${serverLimit}`);
    res.json({ user: updated });
  } catch (error) {
    logger.error({ error }, 'Admin update limit error');
    res.status(500).json({ error: 'Failed to update server limit' });
  }
});

// Create a new user from Admin Panel
router.post('/users', async (req: AuthRequest, res) => {
  try {
    const { email: rawEmail, username, password, serverLimit, role } = req.body;

    if (!rawEmail || !username || !password || typeof rawEmail !== 'string' || typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email, username, and password are required' });
    }

    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters' });
    }

    const email = rawEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (cleanUsername.length < 2 || cleanUsername.length > 32) {
      return res.status(400).json({ error: 'Username must be between 2 and 32 alphanumeric/underscore/hyphen characters' });
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: 'insensitive' } },
          { username: cleanUsername }
        ]
      }
    });

    if (existingUser) {
      return res.status(400).json({ error: 'Email or username already in use' });
    }

    const targetRole = role === 'ADMIN' ? 'ADMIN' : 'USER';
    const hashedPassword = await bcrypt.hash(password, 10);
    const validServerLimit =
      typeof serverLimit === 'number' && Number.isInteger(serverLimit) && serverLimit >= 0 && serverLimit <= 1000
        ? serverLimit
        : targetRole === 'ADMIN' ? 100 : 1;
    const referralCode = await generateUniqueReferralCode(cleanUsername);

    const newUser = await prisma.user.create({
      data: {
        email,
        username: cleanUsername,
        password: hashedPassword,
        serverLimit: validServerLimit,
        role: targetRole,
        referralCode,
        emailVerified: true, // Auto-verify admin created users
      }
    });

    logger.info(`Admin ${req.user!.email} manually created user ${newUser.email}`);
    res.json({ success: true, user: { id: newUser.id, email: newUser.email, username: newUser.username } });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return res.status(400).json({ error: 'Email or username already in use' });
    }
    logger.error({ error }, 'Admin create user error');
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Run Docker Prune (containers & dangling images only — preserve proxy networks)
router.post('/system/prune', async (req: AuthRequest, res) => {
  try {
    await docker.pruneContainers({ filters: { until: ['24h'] } });
    await docker.pruneImages({ filters: { dangling: ['true'] } });
    logger.info(`Admin ${req.user!.email} ran system prune`);
    res.json({ success: true });
  } catch (error) {
    logger.error({ error }, 'Admin prune error');
    res.status(500).json({ error: 'Failed to prune system' });
  }
});

// Toggle Maintenance Mode (using Redis as state store)
router.post('/system/maintenance', async (req: AuthRequest, res) => {
  try {
    const { enabled } = req.body;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'Field "enabled" must be a boolean' });
    }
    if (enabled) {
      await redis.set('system:maintenance', 'true');
    } else {
      await redis.del('system:maintenance');
    }
    logger.info(`Admin ${req.user!.email} set maintenance mode to ${enabled}`);
    res.json({ success: true, enabled });
  } catch (error) {
    logger.error({ error }, 'Admin maintenance mode error');
    res.status(500).json({ error: 'Failed to toggle maintenance mode' });
  }
});

// Grant credits to a user
router.post('/users/:id/credits', async (req: AuthRequest, res) => {
  try {
    const { amount, description } = req.body;
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1_000_000) {
      return res.status(400).json({ error: 'Amount must be a non-zero integer within ±1,000,000' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const newWallet = await prisma.$transaction(async (tx) => {
      let wallet = await tx.wallet.findUnique({ where: { userId: user.id } });
      if (!wallet) {
        wallet = await tx.wallet.create({ data: { userId: user.id, balance: 0 } });
      }

      if (amount < 0 && wallet.balance + amount < 0) {
        throw new Error('NEGATIVE_BALANCE');
      }

      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: { increment: amount } }
      });

      await tx.transaction.create({
        data: {
          walletId: wallet.id,
          amount,
          type: 'admin_grant',
          description: typeof description === 'string' && description.trim()
            ? description.trim().slice(0, 200)
            : 'Admin manual adjustment'
        }
      });
      return updated;
    });

    logger.info(`Admin ${req.user!.email} granted ${amount} credits to user ${user.email}`);
    res.json({ wallet: newWallet });
  } catch (error: any) {
    if (error?.message === 'NEGATIVE_BALANCE') {
      return res.status(400).json({ error: 'Debit would result in negative wallet balance' });
    }
    logger.error({ error }, 'Admin grant credits error');
    res.status(500).json({ error: 'Failed to grant credits' });
  }
});

// Real-time System Telemetry & Metrics (CPU, RAM, Storage, Docker)
router.get('/system/metrics', async (req: AuthRequest, res) => {
  try {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memPercent = parseFloat(((usedMem / totalMem) * 100).toFixed(1));
    const cpuPercent = getCpuUsage();
    const disk = await getDiskUsage();

    // Record sample in rolling history
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
    metricsHistory.push({
      timestamp: timeStr,
      cpu: cpuPercent,
      memory: memPercent,
      disk: disk.percent,
    });
    if (metricsHistory.length > 25) {
      metricsHistory.shift();
    }

    // Docker Info
    const dockerInfo = await docker.info().catch(() => null);

    res.json({
      cpu: {
        percent: cpuPercent,
        cores: os.cpus().length,
        model: os.cpus()[0]?.model || 'Standard CPU',
        loadAvg: os.loadavg().map((l) => parseFloat(l.toFixed(2))),
      },
      memory: {
        percent: memPercent,
        totalBytes: totalMem,
        usedBytes: usedMem,
        freeBytes: freeMem,
        totalGb: (totalMem / (1024 ** 3)).toFixed(1),
        usedGb: (usedMem / (1024 ** 3)).toFixed(1),
        freeGb: (freeMem / (1024 ** 3)).toFixed(1),
      },
      disk,
      docker: {
        containersTotal: dockerInfo?.Containers ?? 0,
        containersRunning: dockerInfo?.ContainersRunning ?? 0,
        containersStopped: dockerInfo?.ContainersStopped ?? 0,
        imagesTotal: dockerInfo?.Images ?? 0,
        serverVersion: dockerInfo?.ServerVersion ?? 'N/A',
        memTotalGb: dockerInfo?.MemTotal ? (dockerInfo.MemTotal / (1024 ** 3)).toFixed(1) : '0',
      },
      host: {
        platform: os.platform(),
        release: os.release(),
        arch: os.arch(),
        hostname: os.hostname(),
        uptimeSeconds: os.uptime(),
        nodeVersion: process.version,
      },
      history: metricsHistory,
    });
  } catch (error) {
    logger.error({ error }, 'Admin system metrics error');
    res.status(500).json({ error: 'Failed to collect system metrics' });
  }
});

// Financial & Revenue Analytics
router.get('/revenue/analytics', async (req: AuthRequest, res) => {
  try {
    const creditRate = CREDIT_PRICE_INR || 1.6;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // 1. Aggregate total purchases & 30-day purchases via DB aggregates
    const [totalPurchaseAgg, recentPurchases, users, projects, walletAgg] = await Promise.all([
      prisma.transaction.aggregate({
        where: { type: 'purchase' },
        _sum: { amount: true },
      }),
      prisma.transaction.findMany({
        where: { type: 'purchase', createdAt: { gte: thirtyDaysAgo } },
        select: { amount: true, createdAt: true },
      }),
      prisma.user.findMany({ select: { id: true, tier: true, tierExpiresAt: true, createdAt: true } }),
      prisma.project.findMany({ select: { id: true, tier: true, status: true } }),
      prisma.wallet.aggregate({ _sum: { balance: true } }),
    ]);

    const totalRevenueCredits = totalPurchaseAgg._sum.amount || 0;
    const totalRevenueInr = parseFloat((totalRevenueCredits * creditRate).toFixed(2));

    const tierPricesInr: Record<string, number> = {
      free: 0,
      basic: parseFloat(((RESOURCE_TIERS.basic?.creditsPerMonth ?? 50) * creditRate).toFixed(2)),
      pro: parseFloat(((RESOURCE_TIERS.pro?.creditsPerMonth ?? 150) * creditRate).toFixed(2)),
      business: parseFloat(((RESOURCE_TIERS.business?.creditsPerMonth ?? 400) * creditRate).toFixed(2)),
    };

    let estimatedMrr = 0;
    const tierBreakdown: Record<string, { users: number; projects: number; revenueInr: number }> = {
      free: { users: 0, projects: 0, revenueInr: 0 },
      basic: { users: 0, projects: 0, revenueInr: 0 },
      pro: { users: 0, projects: 0, revenueInr: 0 },
      business: { users: 0, projects: 0, revenueInr: 0 },
    };

    for (const u of users) {
      const effectiveTier = getEffectiveUserTier(u);
      const t = tierBreakdown[effectiveTier] ? effectiveTier : 'free';
      tierBreakdown[t].users++;
    }

    for (const p of projects) {
      const t = (p.tier && tierBreakdown[p.tier]) ? p.tier : 'free';
      tierBreakdown[t].projects++;
      if (t !== 'free' && p.status === 'running') {
        const monthlyInr = tierPricesInr[t] || 0;
        estimatedMrr += monthlyInr;
        tierBreakdown[t].revenueInr = parseFloat((tierBreakdown[t].revenueInr + monthlyInr).toFixed(2));
      }
    }
    estimatedMrr = parseFloat(estimatedMrr.toFixed(2));

    const totalUsers = users.length || 1;
    const paidUsers = users.filter((u) => getEffectiveUserTier(u) !== 'free').length;
    const conversionRate = parseFloat(((paidUsers / totalUsers) * 100).toFixed(1));
    const arpu = parseFloat((totalRevenueInr / totalUsers).toFixed(1));

    const trendMap = new Map<string, { revenue: number; orders: number }>();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().split('T')[0];
      trendMap.set(key, { revenue: 0, orders: 0 });
    }

    for (const p of recentPurchases) {
      const key = new Date(p.createdAt).toISOString().split('T')[0];
      if (trendMap.has(key)) {
        const entry = trendMap.get(key)!;
        entry.revenue = parseFloat((entry.revenue + (p.amount || 0) * creditRate).toFixed(2));
        entry.orders += 1;
      }
    }

    const revenueTrend = Array.from(trendMap.entries()).map(([date, data]) => ({
      date: date.slice(5), // MM-DD
      revenue: data.revenue,
      orders: data.orders,
    }));

    // 4. Wallet Float
    const totalWalletFloatCredits = walletAgg._sum.balance || 0;
    const totalWalletFloatInr = parseFloat((totalWalletFloatCredits * creditRate).toFixed(2));

    // 5. Recent transactions & completed referral metrics
    const [recentTransactions, totalReferrals, referralAgg] = await Promise.all([
      prisma.transaction.findMany({
        take: 12,
        orderBy: { createdAt: 'desc' },
        include: {
          wallet: {
            include: {
              user: {
                select: { id: true, email: true, username: true, role: true, tier: true }
              }
            }
          }
        }
      }),
      prisma.referral.count({ where: { status: 'completed' } }),
      prisma.referral.aggregate({
        where: { status: 'completed' },
        _sum: { referrerReward: true, refereeReward: true },
      }),
    ]);

    const totalReferralCreditsAwarded = (referralAgg._sum.referrerReward || 0) + (referralAgg._sum.refereeReward || 0);

    res.json({
      summary: {
        totalRevenueInr,
        totalRevenueCredits,
        estimatedMrr,
        arpu,
        paidUsers,
        totalUsers: users.length,
        conversionRate,
        totalWalletFloatInr,
        totalWalletFloatCredits,
        totalReferrals,
        totalReferralCreditsAwarded,
      },
      revenueTrend,
      tierBreakdown,
      recentTransactions,
    });
  } catch (error) {
    logger.error({ error }, 'Admin revenue analytics error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Full Transactions Ledger with pagination & search
router.get('/revenue/transactions', async (req: AuthRequest, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : '';

    const whereClause: any = {};
    if (typeFilter) {
      whereClause.type = typeFilter;
    }
    if (search) {
      whereClause.OR = [
        { razorpayPaymentId: { contains: search, mode: 'insensitive' } },
        { razorpayOrderId: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        {
          wallet: {
            user: {
              OR: [
                { email: { contains: search, mode: 'insensitive' } },
                { username: { contains: search, mode: 'insensitive' } },
              ]
            }
          }
        }
      ];
    }

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          wallet: {
            include: {
              user: {
                select: { id: true, email: true, username: true, tier: true }
              }
            }
          }
        }
      }),
      prisma.transaction.count({ where: whereClause })
    ]);

    res.json({
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error({ error }, 'Admin transactions error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Restart project container (falls back to recreating from latest successful deployment if removed)
router.post('/projects/:id/restart', async (req: AuthRequest, res) => {
  try {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
    if (locked === 1) {
      return res.status(409).json({ error: 'A deployment is already in progress for this project.' });
    }

    try {
      await RunnerService.restartContainer(project.id);
    } catch {
      const lastSuccess = await prisma.deployment.findFirst({
        where: { projectId: project.id, status: 'success' },
        orderBy: { createdAt: 'desc' },
      });
      if (!lastSuccess) {
        return res.status(400).json({ error: 'Container not found and no successful deployment exists to recreate.' });
      }
      const imageName = `codehost-project-${project.id.toLowerCase()}:${lastSuccess.id}`;
      if (!(await RunnerService.imageExists(imageName))) {
        return res.status(409).json({
          error: 'Saved Docker image was pruned during maintenance. Redeploy the project to rebuild.',
        });
      }
      await RunnerService.startContainer(project.id, lastSuccess.id, imageName);
    }

    logger.info(`Admin ${req.user!.email} restarted container for project ${project.id}`);
    res.json({ success: true, message: `Container ${project.name} restarted successfully` });
  } catch (error: any) {
    logger.error({ error }, 'Admin restart container error');
    res.status(500).json({ error: 'Failed to restart container' });
  }
});

// Start all eligible stopped/idle servers across the platform
router.post('/projects/start-all', async (req: AuthRequest, res) => {
  try {
    const notifyUsers = Boolean(req.body?.notifyUsers);
    const notifySevenDayPolicy = Boolean(req.body?.notifySevenDayPolicy);
    const summary = await startAllEligibleServers({
      notifyUsers,
      notifySevenDayPolicy,
      initiatedBy: req.user!.email,
    });
    res.json({
      success: true,
      ...summary,
      message: `Started ${summary.started} server(s) (${summary.skipped} skipped, ${summary.failed} failed${summary.emailedUsers ? `, ${summary.emailedUsers} user(s) emailed` : ''})`,
    });
  } catch (error: any) {
    logger.error({ error }, 'Admin start-all servers error');
    res.status(500).json({ error: 'Failed to start eligible servers' });
  }
});

// Start stopped project container (recreates from latest successful deployment when removed by stopContainer)
router.post('/projects/:id/start', async (req: AuthRequest, res) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { email: true, username: true } } },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
    if (locked === 1) {
      return res.status(409).json({ error: 'A deployment is already in progress for this project.' });
    }

    try {
      await RunnerService.startExistingContainer(project.id);
    } catch {
      const lastSuccess = await prisma.deployment.findFirst({
        where: { projectId: project.id, status: 'success' },
        orderBy: { createdAt: 'desc' },
      });
      if (!lastSuccess) {
        return res.status(400).json({ error: 'No successful deployment available to start for this project.' });
      }
      const imageName = `codehost-project-${project.id.toLowerCase()}:${lastSuccess.id}`;
      if (!(await RunnerService.imageExists(imageName))) {
        return res.status(409).json({
          error: 'Saved Docker image was pruned during maintenance. Redeploy the project to rebuild.',
        });
      }
      await RunnerService.startContainer(project.id, lastSuccess.id, imageName, { skipStatusEmail: true });
    }

    await redis.del(`free-renew-warn:${project.id}`).catch(() => {});
    if (project.user?.email) {
      sendServerStartedEmail(project.user.email, {
        username: project.user.username,
        projectName: project.name,
        projectId: project.id,
        customDomain: project.customDomain,
        trigger: 'admin',
      }).catch(() => {});
    }

    logger.info(`Admin ${req.user!.email} started container for project ${project.id}`);
    res.json({ success: true, message: `Container ${project.name} started successfully` });
  } catch (error: any) {
    logger.error({ error }, 'Admin start container error');
    res.status(500).json({ error: 'Failed to start container' });
  }
});

// Get recent container logs
router.get('/projects/:id/logs', async (req: AuthRequest, res) => {
  try {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const tail = Math.min(1000, Math.max(10, parseInt(req.query.tail as string, 10) || 150));
    const logs = await RunnerService.getLogs(project.id, tail);
    res.json({ logs, projectName: project.name, status: project.status });
  } catch (error: any) {
    logger.error({ error }, 'Admin get logs error');
    res.status(500).json({ error: 'Failed to retrieve container logs' });
  }
});

// Update user subscription tier
router.put('/users/:id/tier', async (req: AuthRequest, res) => {
  try {
    const { tier, durationDays } = req.body;
    if (!tier || !['free', 'basic', 'pro', 'business'].includes(tier)) {
      return res.status(400).json({ error: 'Invalid tier. Must be free, basic, pro, or business' });
    }

    let tierExpiresAt: Date | null = null;
    if (tier !== 'free' && durationDays !== undefined && durationDays !== null && durationDays !== '') {
      const parsedDays = Number(durationDays);
      if (!Number.isFinite(parsedDays) || parsedDays <= 0 || parsedDays > 3650) {
        return res.status(400).json({ error: 'durationDays must be a finite number between 1 and 3650' });
      }
      tierExpiresAt = new Date(Date.now() + parsedDays * 24 * 60 * 60 * 1000);
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    await prisma.user.update({
      where: { id: user.id },
      data: { tier, tierExpiresAt },
    });

    const nextServerLimit = await recalculateUserServerLimit(prisma, user.id);

    if (tier === 'free') {
      const runningFree = await prisma.project.findMany({
        where: { userId: user.id, status: 'running', tier: 'free' },
        orderBy: { updatedAt: 'desc' },
        select: { id: true },
      });
      const paidCount = await prisma.project.count({ where: { userId: user.id, tier: { not: 'free' } } });
      const allowedFreeRunning = Math.max(0, nextServerLimit - paidCount);
      for (const p of runningFree.slice(allowedFreeRunning)) {
        await RunnerService.stopContainer(p.id).catch(() => {});
        await prisma.project.update({ where: { id: p.id }, data: { status: 'stopped', containerId: null } }).catch(() => {});
      }
    }

    const updated = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, username: true, role: true, tier: true, tierExpiresAt: true, serverLimit: true }
    });

    logger.info(`Admin ${req.user!.email} updated tier of user ${user.email} to ${tier}`);
    res.json({ user: updated });
  } catch (error) {
    logger.error({ error }, 'Admin user tier update error');
    res.status(500).json({ error: 'Failed to update user tier' });
  }
});

// Flush non-critical Redis cache keys while preserving deploy locks and maintenance flags
router.post('/system/flush-redis', async (req: AuthRequest, res) => {
  try {
    let cursor = '0';
    let deletedCount = 0;
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', '*', 'COUNT', 200);
      cursor = nextCursor;
      const toDelete = keys.filter(
        (key) =>
          !key.startsWith('deploy-lock:') &&
          !key.startsWith('security:') &&
          !key.startsWith('ref:') &&
          !key.startsWith('user:last-ip:') &&
          key !== 'system:maintenance'
      );
      if (toDelete.length > 0) {
        await redis.del(...toDelete);
        deletedCount += toDelete.length;
      }
    } while (cursor !== '0');

    logger.info(`Admin ${req.user!.email} flushed ${deletedCount} Redis cache keys (locks/maintenance preserved)`);
    res.json({ success: true, deletedCount, message: `Cleared ${deletedCount} cached Redis keys (active build locks & maintenance state preserved)` });
  } catch (error: any) {
    logger.error({ error }, 'Admin flush redis error');
    res.status(500).json({ error: 'Failed to flush Redis cache' });
  }
});

// Clear expired sessions
router.post('/system/clear-sessions', async (req: AuthRequest, res) => {
  try {
    const deleted = await prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } }
    });
    logger.info(`Admin ${req.user!.email} purged ${deleted.count} expired sessions`);
    res.json({ success: true, count: deleted.count, message: `Purged ${deleted.count} expired sessions` });
  } catch (error: any) {
    logger.error({ error }, 'Admin clear sessions error');
    res.status(500).json({ error: 'Failed to clear expired sessions' });
  }
});

// Email service configuration check
router.get('/emails/status', async (_req: AuthRequest, res) => {
  res.json({ configured: isEmailServiceConfigured() });
});

const adminSendEmailSchema = z.object({
  target: z.enum(['user', 'all', 'marketing']),
  userId: z.string().optional(),
  email: z.string().email().optional(),
  subject: z.string().trim().min(3).max(140),
  title: z.string().trim().min(2).max(120),
  badge: z.string().trim().max(40).optional(),
  message: z.string().trim().min(5).max(5000),
  ctaLabel: z.string().trim().max(60).optional(),
  ctaUrl: z.string().url().optional().or(z.literal('')),
});

router.post('/emails/send', async (req: AuthRequest, res) => {
  try {
    const parsed = adminSendEmailSchema.parse(req.body);
    const payload = {
      subject: parsed.subject,
      title: parsed.title,
      badge: parsed.badge || 'Platform Notice',
      message: parsed.message,
      ...(parsed.ctaLabel && parsed.ctaUrl ? { ctaLabel: parsed.ctaLabel, ctaUrl: parsed.ctaUrl } : {}),
    };

    if (parsed.target === 'user') {
      let targetEmail = parsed.email;
      if (!targetEmail && parsed.userId) {
        const targetUser = await prisma.user.findUnique({
          where: { id: parsed.userId },
          select: { email: true },
        });
        if (!targetUser) {
          return res.status(404).json({ error: 'Target user not found' });
        }
        targetEmail = targetUser.email;
      }
      if (!targetEmail) {
        return res.status(400).json({ error: 'Provide either a recipient email address or userId.' });
      }
      const ok = await sendCustomEmail(targetEmail, payload);
      logger.info(`Admin ${req.user!.email} sent custom email to ${targetEmail} (sent=${ok})`);
      return res.json({
        success: true,
        total: 1,
        sent: ok ? 1 : 0,
        failed: ok ? 0 : 1,
        configured: isEmailServiceConfigured(),
      });
    }

    const recipients = await prisma.user.findMany({
      where: {
        emailVerified: true,
        ...(parsed.target === 'marketing' ? { marketingEmails: true } : {}),
      },
      select: { email: true },
    });

    const result = await sendBulkEmail(
      recipients.map((r) => r.email),
      payload
    );

    logger.info(
      `Admin ${req.user!.email} sent bulk email (${parsed.target}): total=${result.total}, sent=${result.sent}, failed=${result.failed}`
    );
    return res.json({
      success: true,
      ...result,
      configured: isEmailServiceConfigured(),
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    logger.error({ error }, 'Admin send email error');
    return res.status(500).json({ error: 'Failed to send email(s)' });
  }
});

// Send Trustpilot 1-minute review campaign to all platform users
router.post('/emails/trustpilot-campaign', async (req: AuthRequest, res) => {
  try {
    const includeUnverified = req.body?.includeUnverified === true;
    const recipients = await prisma.user.findMany({
      where: includeUnverified ? {} : { emailVerified: true },
      select: { email: true },
    });

    const uniqueEmails = Array.from(
      new Set(recipients.map((r) => r.email.trim().toLowerCase()).filter(Boolean))
    );
    const result = await sendBulkEmail(uniqueEmails, TRUSTPILOT_REVIEW_EMAIL_PAYLOAD);

    logger.info(
      `Admin ${req.user!.email} sent Trustpilot review campaign: total=${result.total}, sent=${result.sent}, failed=${result.failed}`
    );
    return res.json({
      success: true,
      ...result,
      configured: isEmailServiceConfigured(),
    });
  } catch (error) {
    logger.error({ error }, 'Admin Trustpilot campaign error');
    return res.status(500).json({ error: 'Failed to send Trustpilot campaign emails' });
  }
});

export default router;
