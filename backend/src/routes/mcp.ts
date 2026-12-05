import { Router } from 'express';
import path from 'path';
import fs from 'fs-extra';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '@codehost/database';
import { docker, demuxDockerLogBuffer } from '@codehost/docker';
import { redis } from '@codehost/redis';
import { logger } from '@codehost/logger';
import {
  env,
  RESOURCE_TIERS,
  CREDIT_PACKAGES,
  CREDIT_PRICE_INR,
  CREDIT_PRICE_USD,
} from '@codehost/config';
import { generateTokens } from './auth.js';
import { getLiveUserAuthState, isJtiRevoked } from '../middleware/auth.js';
import {
  validateProjectName,
  validateCustomDomain,
  sanitizeUserEnvVars,
  resolveSafeProjectPath,
  validateGithubRepoInput,
} from '../lib/validation.js';
import { getEffectiveUserTier, recalculateUserServerLimit } from '../services/billing-guard.js';
import { DEFAULT_FREE_EXPIRY_DAYS } from '../services/lifecycle.js';
import {
  DOCS_SECTIONS,
  TROUBLESHOOTING_GUIDE_TEXT,
  getAppBaseUrl,
  getAuthoritativePricingCatalog,
  resolveNavigationLink,
  searchDocumentation,
  type NavigationIntent,
} from '../mcp/catalog.js';
import {
  buildContextualRecommendations,
  diagnoseProjectHealth,
  evaluateDeveloperMilestones,
} from '../mcp/intelligence.js';

const router = Router();

const MCP_PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = {
  name: 'codehost-mcp-server',
  version: '2.0.0',
};

const PLATFORM_OVERVIEW_TEXT = [
  '# CodeHost Cloud Platform (Intelligent MCP Reference)',
  '',
  'CodeHost deploys Next.js, Node.js, Python (FastAPI/Django/Flask), Go, Rust, Java, .NET, PHP, Ruby, Static HTML, and custom Dockerfile applications to isolated Docker containers with automated HTTPS subdomains (`https://<name>.code-host.online`).',
  '',
  '## Recommended Agent Workflow',
  '1. Inspect account & project state using `get_account_context` or `list_projects`.',
  '2. Check live pricing/quotas with `get_pricing_and_plans` or `get_wallet_and_tiers`, or search official docs with `search_docs`.',
  '3. Create a project with `create_project`, deploy via `deploy_github` or `write_project_files` + `deploy_files`.',
  '4. Monitor or debug deployments using `get_project_logs` and `diagnose_project`.',
  '5. Manage lifecycle (`restart`, `stop`, `redeploy`, `renew`, `delete`) with `control_project` and config (`envVars`, commands, custom domains, tier upgrades) with `update_project_config`.',
  '6. Direct users to verified platform URLs with `navigate_platform` and celebrate verified milestones or help claim certificates via `claim_certificate`.',
].join('\n');

export const MCP_TOOLS = [
  {
    name: 'codehost_login',
    description:
      'Authenticate with CodeHost using email or username and password to obtain a JWT access token for subsequent MCP tool calls.',
    inputSchema: {
      type: 'object',
      properties: {
        identifier: { type: 'string', description: 'Account email address or username' },
        password: { type: 'string', description: 'Account password' },
      },
      required: ['identifier', 'password'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_account_context',
    description:
      'Get a complete, permission-checked developer snapshot: plan/tier limits, wallet balance, server slot usage, verified milestones (with newly unlocked announcements), certificate status, and non-intrusive contextual recommendations.',
    inputSchema: {
      type: 'object',
      properties: {
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_projects',
    description: 'List all cloud projects owned by the authenticated user along with status, tier, live URL, and deep links.',
    inputSchema: {
      type: 'object',
      properties: {
        token: { type: 'string', description: 'Optional JWT access token if not passed in Authorization header' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_project',
    description: 'Fetch non-secret project configuration, live URL, env var keys (never values), and the 5 most recent deployments for a project.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the project' },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'diagnose_project',
    description:
      'Run a setup & runtime health check on a project: inspects workspace source files, container exit/OOMKilled state, deployment log errors, env var keys, 7-day free renewal status, and suggests exact fixes and doc links.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the project' },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_project',
    description:
      'Create a new CodeHost project/subdomain. Checks email verification, serverLimit, and deducts monthly credits atomically if a paid tier is selected.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Unique project subdomain (3-50 lowercase letters, numbers, and hyphens)',
        },
        tier: {
          type: 'string',
          enum: ['free', 'basic', 'pro', 'business'],
          description: 'Compute tier (default: free)',
        },
        buildCommand: { type: 'string', description: 'Optional custom build command override' },
        startCommand: { type: 'string', description: 'Optional custom start command override' },
        envVars: {
          type: 'object',
          description: 'Optional key-value map of environment variables',
          additionalProperties: { type: 'string' },
        },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_project_config',
    description:
      'Update project build/start commands, environment variables, custom domain (paid tiers), or project tier. Paid tier upgrades require confirmPlanChange: true after reviewing credit cost.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the target project' },
        buildCommand: { type: 'string', description: 'Custom build command override' },
        startCommand: { type: 'string', description: 'Custom start command override' },
        envVars: {
          type: 'object',
          description: 'Complete key-value map of runtime environment variables (values are stored, never echoed back)',
          additionalProperties: { type: 'string' },
        },
        customDomain: { type: 'string', description: 'Custom domain hostname (Basic/Pro/Business only; empty string removes)' },
        tier: { type: 'string', enum: ['free', 'basic', 'pro', 'business'], description: 'Target tier for this project' },
        confirmPlanChange: {
          type: 'boolean',
          description: 'Required true when changing to or upgrading a paid tier that deducts credits',
        },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'deploy_github',
    description: 'Clone and deploy a public GitHub repository into an existing project.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the target project' },
        repoUrl: { type: 'string', description: 'HTTPS GitHub repository URL (https://github.com/owner/repo)' },
        branch: { type: 'string', description: 'Git branch to deploy (default: main)' },
        subdir: { type: 'string', description: 'Optional repository subdirectory path' },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId', 'repoUrl'],
      additionalProperties: false,
    },
  },
  {
    name: 'write_project_files',
    description:
      'Write one or more source code files directly into a project workspace (e.g., package.json, server.js, app.py, Dockerfile) before calling deploy_files.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the target project' },
        files: {
          type: 'array',
          description: 'List of relative file paths and UTF-8 contents to write',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative path inside project source root' },
              content: { type: 'string', description: 'File text content' },
            },
            required: ['path', 'content'],
            additionalProperties: false,
          },
        },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId', 'files'],
      additionalProperties: false,
    },
  },
  {
    name: 'deploy_files',
    description: 'Build and launch a project container from the source files currently stored in its workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the target project' },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_project_logs',
    description:
      'Retrieve recent container runtime logs, latest deployment build logs, and any newly unlocked verified developer milestones.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the project' },
        tail: { type: 'number', description: 'Number of log lines to fetch from running container (default: 150, max: 500)' },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'control_project',
    description:
      'Perform a lifecycle action on a project: restart, stop, redeploy, renew (extends 7-day free window), or delete (requires confirm: true).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'UUID of the project' },
        action: {
          type: 'string',
          enum: ['restart', 'stop', 'redeploy', 'renew', 'delete'],
          description: 'Lifecycle action to perform',
        },
        confirm: {
          type: 'boolean',
          description: 'Required true when action is delete to confirm permanent removal',
        },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['projectId', 'action'],
      additionalProperties: false,
    },
  },
  {
    name: 'claim_certificate',
    description:
      'Check eligibility or claim the official Certified Cloud Deployer certificate (only awarded when email is verified and at least one deployment succeeded).',
    inputSchema: {
      type: 'object',
      properties: {
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_wallet_and_tiers',
    description:
      'Get the authenticated user wallet credit balance, account tier, serverLimit, live compute tier/credit pricing, and context-aware recommendations.',
    inputSchema: {
      type: 'object',
      properties: {
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_pricing_and_plans',
    description:
      'Compare Free, Basic, Pro, Business plans, credit packages, slot unlocks, and Hackathon Pass from live platform configuration. Adds personalized quota fit when authenticated.',
    inputSchema: {
      type: 'object',
      properties: {
        need: {
          type: 'string',
          description: 'Optional workload or feature question (e.g. "custom domain", "always-on", "more RAM", "multiple projects")',
        },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'search_docs',
    description:
      'Search official CodeHost documentation with natural-language questions or error keywords, returning step-by-step guidance, examples, and exact /docs links.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural-language question, feature name, or error phrase' },
        limit: { type: 'number', description: 'Maximum documentation sections to return (1-8, default 4)' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'navigate_platform',
    description:
      'Resolve a validated platform deep link for pages such as pricing, billing, hackathon pass, project settings/domains/logs, profile, docs, or status.',
    inputSchema: {
      type: 'object',
      properties: {
        intent: {
          type: 'string',
          enum: [
            'home',
            'features',
            'pricing',
            'docs',
            'mcp_docs',
            'mcp_setup',
            'troubleshooting',
            'login',
            'signup',
            'dashboard',
            'new_project',
            'billing',
            'topup',
            'hackathon',
            'profile',
            'referrals',
            'status',
            'uptime',
            'terms',
            'privacy',
            'project_console',
            'project_deploy',
            'project_files',
            'project_settings',
            'project_domains',
            'project_logs',
            'certificate',
          ],
          description: 'Destination intent on CodeHost',
        },
        projectId: { type: 'string', description: 'Required for project_* intents (ownership checked when authenticated)' },
        certificateId: { type: 'string', description: 'Certificate UUID when intent is certificate' },
        docAnchor: { type: 'string', description: 'Optional docs section anchor ID for intent="docs"' },
        docQuery: { type: 'string', description: 'Optional search string for intent="docs"' },
        topUpCredits: { type: 'number', description: 'Optional prefilled credit count (>= 10) for intent="topup"' },
        token: { type: 'string', description: 'Optional JWT access token' },
      },
      required: ['intent'],
      additionalProperties: false,
    },
  },
] as const;

export const MCP_RESOURCES = [
  {
    uri: 'codehost://docs/overview',
    name: 'CodeHost Platform Overview',
    description: 'How CodeHost works and recommended intelligent MCP deployment workflow.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'codehost://docs/index',
    name: 'CodeHost Documentation Index',
    description: 'Structured directory of every official CodeHost documentation section and deep link.',
    mimeType: 'application/json',
  },
  {
    uri: 'codehost://docs/troubleshooting',
    name: 'Deployment & Runtime Troubleshooting Guide',
    description: 'Fixes for 502 port binding errors, OOMKills, pruned images, and custom domains.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'codehost://config/tiers',
    name: 'CodeHost Resource Tiers & Pricing',
    description: 'Authoritative JSON definitions of compute tiers, credit packages, and add-ons.',
    mimeType: 'application/json',
  },
  {
    uri: 'codehost://navigation/routes',
    name: 'Validated CodeHost Application Routes',
    description: 'Authoritative deep-link directory for dashboard, billing, docs, and settings pages.',
    mimeType: 'application/json',
  },
] as const;

export const MCP_PROMPTS = [
  {
    name: 'deploy_workspace',
    description: 'Inspect account readiness, choose/create a project, deploy the workspace cleanly, and verify live logs.',
    arguments: [
      { name: 'projectName', description: 'Optional preferred subdomain slug (lowercase letters, numbers, hyphens)', required: false },
      { name: 'githubRepoUrl', description: 'Optional public GitHub repo URL to deploy instead of local files', required: false },
    ],
  },
  {
    name: 'troubleshoot_deployment',
    description: 'Run diagnostics, inspect container/build logs, search official docs, and fix a failing or offline CodeHost app.',
    arguments: [
      { name: 'projectId', description: 'UUID of the project to diagnose', required: true },
    ],
  },
  {
    name: 'choose_plan',
    description: 'Compare CodeHost tiers against current workspace usage, credits, and workload needs without guessing prices.',
    arguments: [
      { name: 'workloadNeed', description: 'What feature or resource requirement the user is asking about', required: false },
    ],
  },
] as const;

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, any>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: any;
  error?: { code: number; message: string; data?: any };
}

function toolResult(payload: any, isError = false) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  return {
    content: [{ type: 'text', text }],
    ...(isError ? { isError: true } : {}),
  };
}

function getSourceDir(projectId: string): string {
  return path.join(process.cwd(), 'storage', 'projects', projectId, 'source');
}

function getLiveUrl(project: { name: string; customDomain?: string | null }): string {
  if (project.customDomain) {
    return `https://${project.customDomain}`;
  }
  const domain = env.DOMAIN || 'code-host.online';
  return `https://${project.name.toLowerCase()}.${domain}`;
}

export async function assertSafeProjectFilePath(baseDir: string, relativePath: string): Promise<string> {
  return resolveSafeProjectPath(baseDir, relativePath);
}

const mcpLoginAttempts = new Map<string, number[]>();
const MCP_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MCP_LOGIN_MAX_ATTEMPTS = 10;

async function checkMcpLoginRateLimit(clientKey: string, identifier: string): Promise<boolean> {
  const idHash = crypto.createHash('sha256').update(identifier).digest('hex').slice(0, 20);
  if (process.env.NODE_ENV !== 'test') {
    try {
      const ipKey = `mcp-login:ip:${clientKey}`;
      const idKey = `mcp-login:id:${idHash}`;
      const [ipCount, idCount] = await Promise.all([redis.incr(ipKey), redis.incr(idKey)]);
      if (ipCount === 1) await redis.expire(ipKey, 900);
      if (idCount === 1) await redis.expire(idKey, 900);
      return ipCount <= 20 && idCount <= MCP_LOGIN_MAX_ATTEMPTS;
    } catch {
      // Fall back to bounded local Map below if Redis is unavailable
    }
  }

  const key = `${clientKey}:${idHash}`;
  const now = Date.now();
  const windowStart = now - MCP_LOGIN_WINDOW_MS;
  const recent = (mcpLoginAttempts.get(key) || []).filter((ts) => ts > windowStart);
  if (recent.length >= MCP_LOGIN_MAX_ATTEMPTS) {
    mcpLoginAttempts.set(key, recent);
    return false;
  }
  recent.push(now);
  mcpLoginAttempts.set(key, recent);
  if (mcpLoginAttempts.size >= 1000) {
    const oldestKey = mcpLoginAttempts.keys().next().value;
    if (oldestKey) mcpLoginAttempts.delete(oldestKey);
  }
  return true;
}

async function resolveUserFromAuth(authHeader?: string, argToken?: unknown): Promise<{ id: string; email: string; role: string } | null> {
  let token: string | undefined;

  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (typeof argToken === 'string' && argToken.trim().length > 0) {
    token = argToken.trim();
  }

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as {
      id?: string;
      email?: string;
      role?: string;
      typ?: string;
      tv?: number;
      jti?: string;
    };
    if (!decoded?.id || decoded.typ === 'refresh') return null;
    if (await isJtiRevoked(decoded.jti)) return null;

    if (process.env.NODE_ENV !== 'test') {
      const liveUser = await getLiveUserAuthState(decoded.id);
      if (!liveUser) return null;
      if (typeof decoded.tv === 'number' && decoded.tv !== liveUser.tokenVersion) return null;
      return { id: liveUser.id, email: liveUser.email, role: liveUser.role };
    }

    return { id: decoded.id, email: decoded.email || '', role: decoded.role || 'USER' };
  } catch {
    return null;
  }
}

async function getOwnedProject(projectId: string, userId: string) {
  if (!projectId || typeof projectId !== 'string') return null;
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.userId !== userId) return null;
  return project;
}

function queueBuildAndStart(
  projectId: string,
  deploymentId: string,
  lockToken?: string,
  gitOptions?: { repoUrl: string; branch: string; subdir?: string }
) {
  void (async () => {
    try {
      const [{ BuilderService }, { RunnerService }] = await Promise.all([
        import('../services/builder.js'),
        import('../services/runner.js'),
      ]);
      const imageName = await BuilderService.buildProject(deploymentId, projectId, undefined, gitOptions);
      await RunnerService.startContainer(projectId, deploymentId, imageName);
    } catch (err) {
      logger.error({ error: err }, `MCP deploy pipeline failed for ${deploymentId}`);
      await prisma.deployment.update({ where: { id: deploymentId }, data: { status: 'failed' } }).catch(() => {});
      await prisma.project.update({ where: { id: projectId }, data: { status: 'failed' } }).catch(() => {});
    } finally {
      const { releaseDeployLock } = await import('../services/deploy-lock.js');
      await releaseDeployLock(projectId, lockToken);
    }
  })();
}

const createProjectArgsSchema = z.object({
  name: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9-]+$/, 'Project name must be 3-50 lowercase letters, numbers, or hyphens'),
  tier: z.enum(['free', 'basic', 'pro', 'business']).default('free'),
  buildCommand: z.string().max(500).optional(),
  startCommand: z.string().max(500).optional(),
  envVars: z.record(z.string()).optional(),
});

const updateProjectConfigArgsSchema = z.object({
  projectId: z.string().min(1),
  buildCommand: z.string().max(1000).optional(),
  startCommand: z.string().max(1000).optional(),
  envVars: z.record(z.string()).optional(),
  customDomain: z.string().max(255).optional(),
  tier: z.enum(['free', 'basic', 'pro', 'business']).optional(),
  confirmPlanChange: z.boolean().optional(),
});

const deployGithubArgsSchema = z.object({
  projectId: z.string().min(1),
  repoUrl: z.string().min(1),
  branch: z.string().min(1).max(100).default('main'),
  subdir: z.string().max(200).optional(),
});

const writeFilesArgsSchema = z.object({
  projectId: z.string().min(1),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(300),
        content: z.string().max(2 * 1024 * 1024),
      })
    )
    .min(1)
    .max(50),
});

const PUBLIC_TOOLS = new Set(['codehost_login', 'search_docs', 'get_pricing_and_plans', 'navigate_platform']);

async function executeToolCall(
  name: string,
  args: Record<string, any>,
  authHeader?: string,
  clientKey: string = 'mcp'
) {
  if (name === 'codehost_login') {
    const identifier = typeof args?.identifier === 'string' ? args.identifier.trim().toLowerCase() : '';
    const password = typeof args?.password === 'string' ? args.password : '';
    if (!identifier || !password) {
      return toolResult({ error: 'identifier and password are required' }, true);
    }

    if (password.length > 128) {
      return toolResult({ error: 'Invalid credentials' }, true);
    }

    if (!(await checkMcpLoginRateLimit(clientKey, identifier))) {
      return toolResult({ error: 'Too many login attempts. Please wait 15 minutes and try again.' }, true);
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: identifier, mode: 'insensitive' } },
          { username: identifier },
        ],
      },
    });
    if (!user || !user.password) {
      return toolResult({ error: 'Invalid credentials or social-login-only account' }, true);
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return toolResult({ error: 'Invalid credentials' }, true);
    }

    const { accessToken } = generateTokens(user);

    return toolResult({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        tier: user.tier,
        serverLimit: user.serverLimit,
      },
      usageHint: 'Pass this accessToken via `Authorization: Bearer <accessToken>` header or `token` argument.',
    });
  }

  if (name === 'search_docs') {
    const query = typeof args?.query === 'string' ? args.query.trim() : '';
    if (!query) {
      return toolResult({ error: 'query is required to search documentation' }, true);
    }
    const limit = typeof args?.limit === 'number' ? args.limit : 4;
    const matches = searchDocumentation(query, limit);
    return toolResult({
      query,
      matchCount: matches.length,
      matches,
      docsHomeUrl: `${getAppBaseUrl()}/docs`,
      tip: matches.length === 0 ? 'No exact section matched. Browse /docs or ask about deployments, ports, custom domains, MCP, or pricing.' : undefined,
    });
  }

  if (name === 'get_pricing_and_plans') {
    const catalog = getAuthoritativePricingCatalog();
    const need = typeof args?.need === 'string' ? args.need.trim().toLowerCase() : '';
    const optionalUser = await resolveUserFromAuth(authHeader, args?.token);

    let fitNote: string | undefined;
    if (need.includes('domain') || need.includes('ssl') || need.includes('custom')) {
      fitNote = 'Custom domains with automated TLS require Basic (50 credits/month) or higher.';
    } else if (need.includes('sleep') || need.includes('always') || need.includes('24/7') || need.includes('uptime')) {
      fitNote = 'Free tier sleeps after a 7-day cycle unless renewed; Basic, Pro, and Business run 24/7 uninterrupted.';
    } else if (need.includes('hackathon') || need.includes('weekend') || need.includes('49')) {
      fitNote = 'The Weekend Hackathon Pass gives 72 hours of Pro compute (5 projects, 512 MB RAM, +50 bonus credits) for INR 49.';
    } else if (need.includes('slot') || need.includes('limit') || need.includes('more project')) {
      fitNote = 'You can permanently unlock +1 project slot for 25 credits (INR 40), or upgrade to Basic (3 projects), Pro (5), or Business (10).';
    } else if (need) {
      fitNote = 'Start on Free (INR 0 forever) and upgrade per-project only when higher RAM, 24/7 uptime, or custom domains are needed.';
    }

    let accountContext: Record<string, any> | undefined;
    if (optionalUser) {
      const [dbUser, wallet, projectCount] = await Promise.all([
        prisma.user.findUnique({
          where: { id: optionalUser.id },
          select: { tier: true, tierExpiresAt: true, serverLimit: true },
        }),
        prisma.wallet.findUnique({ where: { userId: optionalUser.id }, select: { balance: true } }),
        prisma.project.count({ where: { userId: optionalUser.id } }),
      ]);
      const effectiveTier = getEffectiveUserTier(dbUser);
      const serverLimit = dbUser?.serverLimit ?? 1;
      accountContext = {
        authenticated: true,
        effectiveTier,
        walletBalance: wallet?.balance ?? 0,
        usedProjectSlots: projectCount,
        serverLimit,
        remainingSlots: Math.max(0, serverLimit - projectCount),
      };
    }

    return toolResult({
      ...catalog,
      ...(fitNote ? { guidance: fitNote } : {}),
      ...(accountContext ? { accountContext } : {}),
    });
  }

  if (name === 'navigate_platform') {
    const intent = typeof args?.intent === 'string' ? (args.intent as NavigationIntent) : null;
    if (!intent) {
      return toolResult({ error: 'intent is required' }, true);
    }

    const projectIntents = new Set([
      'project_console',
      'project_deploy',
      'project_files',
      'project_settings',
      'project_domains',
      'project_logs',
    ]);

    let verifiedProjectId: string | undefined;
    if (projectIntents.has(intent)) {
      const authUser = await resolveUserFromAuth(authHeader, args?.token);
      if (!authUser) {
        return toolResult(
          { error: 'Authentication is required to resolve deep links to a specific project.' },
          true
        );
      }
      const requestedProjectId = typeof args?.projectId === 'string' ? args.projectId.trim() : '';
      const owned = await getOwnedProject(requestedProjectId, authUser.id);
      if (!owned) {
        return toolResult({ error: 'Project not found or not owned by authenticated user.' }, true);
      }
      verifiedProjectId = owned.id;
    }

    const resolved = resolveNavigationLink(intent, {
      projectId: verifiedProjectId,
      certificateId: typeof args?.certificateId === 'string' ? args.certificateId.trim() : undefined,
      docAnchor: typeof args?.docAnchor === 'string' ? args.docAnchor.trim() : undefined,
      docQuery: typeof args?.docQuery === 'string' ? args.docQuery.trim() : undefined,
      topUpCredits: typeof args?.topUpCredits === 'number' ? args.topUpCredits : undefined,
    });

    if (!resolved) {
      return toolResult({ error: `Unable to resolve route for intent "${intent}". Check required parameters.` }, true);
    }
    return toolResult(resolved);
  }

  const user = PUBLIC_TOOLS.has(name) ? null : await resolveUserFromAuth(authHeader, args?.token);
  if (!user) {
    return toolResult(
      {
        error: 'Authentication required. Pass `Authorization: Bearer <JWT>` header or invoke `codehost_login` first and pass `token`.',
      },
      true
    );
  }

  switch (name) {
    case 'get_account_context': {
      const [dbUser, wallet, projects, failedRecent, milestones] = await Promise.all([
        prisma.user.findUnique({
          where: { id: user.id },
          select: {
            id: true,
            username: true,
            name: true,
            role: true,
            tier: true,
            tierExpiresAt: true,
            serverLimit: true,
            emailVerified: true,
            createdAt: true,
          },
        }),
        prisma.wallet.findUnique({ where: { userId: user.id }, select: { balance: true } }),
        prisma.project.findMany({
          where: { userId: user.id },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, name: true, status: true, tier: true, customDomain: true, updatedAt: true },
        }),
        prisma.deployment.count({
          where: { project: { userId: user.id }, status: 'failed' },
        }),
        evaluateDeveloperMilestones(user.id, { markAsSeen: true }),
      ]);

      if (!dbUser) {
        return toolResult({ error: 'User account not found' }, true);
      }

      const effectiveTier = getEffectiveUserTier(dbUser);
      const walletBalance = wallet?.balance ?? 0;
      const recommendations = buildContextualRecommendations({
        emailVerified: dbUser.emailVerified,
        effectiveTier,
        walletBalance,
        serverLimit: dbUser.serverLimit,
        projects,
        milestones,
        hasFailedDeployment: failedRecent > 0,
      });

      return toolResult({
        account: {
          username: dbUser.username,
          name: dbUser.name,
          emailVerified: dbUser.emailVerified,
          accountTier: dbUser.tier || 'free',
          effectiveTier,
          tierExpiresAt: dbUser.tierExpiresAt,
          walletBalance,
          serverLimit: dbUser.serverLimit,
          usedSlots: projects.length,
          remainingSlots: Math.max(0, dbUser.serverLimit - projects.length),
        },
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          tier: p.tier,
          liveUrl: getLiveUrl(p),
          updatedAt: p.updatedAt,
        })),
        milestones,
        recommendations,
        links: {
          dashboard: resolveNavigationLink('dashboard'),
          newProject: resolveNavigationLink('new_project'),
          billing: resolveNavigationLink('billing'),
          profile: resolveNavigationLink('profile'),
          docs: resolveNavigationLink('docs'),
        },
      });
    }

    case 'list_projects': {
      const projects = await prisma.project.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      });
      return toolResult({
        count: projects.length,
        projects: projects.map((p) => {
          const daysElapsed = (Date.now() - new Date(p.updatedAt).getTime()) / (24 * 60 * 60 * 1000);
          return {
            id: p.id,
            name: p.name,
            status: p.status,
            tier: p.tier,
            liveUrl: getLiveUrl(p),
            customDomain: p.customDomain,
            repoUrl: p.repoUrl,
            ...(p.tier === 'free'
              ? {
                  freeRenewalDaysRemaining: Math.max(0, Number((DEFAULT_FREE_EXPIRY_DAYS - daysElapsed).toFixed(1))),
                }
              : {}),
            consoleLink: resolveNavigationLink('project_console', { projectId: p.id })?.url,
            updatedAt: p.updatedAt,
          };
        }),
      });
    }

    case 'get_project': {
      const projectId = typeof args?.projectId === 'string' ? args.projectId : '';
      const owned = await getOwnedProject(projectId, user.id);
      if (!owned) return toolResult({ error: 'Project not found' }, true);

      const deployments = await prisma.deployment.findMany({
        where: { projectId: owned.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, status: true, source: true, createdAt: true },
      });

      return toolResult({
        project: {
          id: owned.id,
          name: owned.name,
          status: owned.status,
          tier: owned.tier,
          liveUrl: getLiveUrl(owned),
          customDomain: owned.customDomain,
          repoUrl: owned.repoUrl,
          repoBranch: owned.repoBranch,
          repoSubdir: owned.repoSubdir,
          buildCommand: owned.buildCommand,
          startCommand: owned.startCommand,
          envVarKeys: Object.keys((owned.envVars as Record<string, string>) || {}),
          updatedAt: owned.updatedAt,
        },
        recentDeployments: deployments,
        links: {
          console: resolveNavigationLink('project_console', { projectId: owned.id })?.url,
          settings: resolveNavigationLink('project_settings', { projectId: owned.id })?.url,
          domains: resolveNavigationLink('project_domains', { projectId: owned.id })?.url,
          history: resolveNavigationLink('project_logs', { projectId: owned.id })?.url,
        },
      });
    }

    case 'diagnose_project': {
      const projectId = typeof args?.projectId === 'string' ? args.projectId : '';
      const owned = await getOwnedProject(projectId, user.id);
      if (!owned) return toolResult({ error: 'Project not found' }, true);

      const diagnostics = await diagnoseProjectHealth(owned);
      return toolResult(diagnostics);
    }

    case 'create_project': {
      const parsed = createProjectArgsSchema.safeParse(args || {});
      if (!parsed.success) {
        return toolResult({ error: parsed.error.errors[0]?.message || 'Invalid project arguments' }, true);
      }
      const { name: rawProjName, tier, buildCommand, startCommand, envVars } = parsed.data;
      const nameCheck = validateProjectName(rawProjName);
      if (!nameCheck.valid) {
        return toolResult({ error: nameCheck.error || 'Invalid project name' }, true);
      }
      const projName = nameCheck.normalized;
      const cleanEnvVars = sanitizeUserEnvVars(envVars);
      const tierConfig = RESOURCE_TIERS[tier];

      const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
      if (!dbUser) return toolResult({ error: 'User not found' }, true);
      if (!dbUser.emailVerified) {
        return toolResult(
          {
            error: 'Email verification is required before creating cloud projects.',
            nextStep: 'Verify your email address via your inbox link, then try again.',
            docsUrl: resolveNavigationLink('docs', { docAnchor: 'authentication' })?.url,
          },
          true
        );
      }

      const taken = await prisma.project.findFirst({ where: { name: projName } });
      if (taken) {
        return toolResult({ error: `Subdomain "${projName}" is already taken.` }, true);
      }

      try {
        const project = await prisma.$transaction(async (tx) => {
          const lockedUsers = await tx.$queryRaw<Array<{ id: string; serverLimit: number }>>`
            SELECT "id", "serverLimit" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
          `;
          const lockedUser = lockedUsers[0];
          if (!lockedUser) {
            throw new Error('USER_NOT_FOUND');
          }

          const currentCount = await tx.project.count({ where: { userId: user.id } });
          if (currentCount >= lockedUser.serverLimit) {
            throw new Error(`SERVER_LIMIT:${lockedUser.serverLimit}`);
          }

          const created = await tx.project.create({
            data: {
              name: projName,
              userId: user.id,
              status: 'idle',
              tier,
              buildCommand: buildCommand ?? '',
              startCommand: startCommand ?? '',
              envVars: cleanEnvVars,
            },
          });

          if (tier !== 'free' && tierConfig.creditsPerMonth > 0) {
            const wallet = await tx.wallet.findUnique({ where: { userId: user.id } });
            if (!wallet) {
              throw new Error(`INSUFFICIENT_CREDITS:${tierConfig.label} requires ${tierConfig.creditsPerMonth} credits.`);
            }
            const deducted = await tx.wallet.updateMany({
              where: { id: wallet.id, balance: { gte: tierConfig.creditsPerMonth } },
              data: { balance: { decrement: tierConfig.creditsPerMonth } },
            });
            if (deducted.count === 0) {
              throw new Error(`INSUFFICIENT_CREDITS:${tierConfig.label} requires ${tierConfig.creditsPerMonth} credits.`);
            }
            await tx.transaction.create({
              data: {
                walletId: wallet.id,
                amount: -tierConfig.creditsPerMonth,
                type: 'tier_charge',
                projectId: created.id,
                description: `Initial charge for ${projName} (${tierConfig.label} tier) via MCP`,
              },
            });
            await recalculateUserServerLimit(tx, user.id);
          }

          return created;
        });

        if (dbUser.email) {
          const { sendServerCreatedEmail } = await import('../lib/email.js');
          sendServerCreatedEmail(dbUser.email, {
            username: dbUser.username,
            projectName: project.name,
            projectId: project.id,
            tier: project.tier,
          }).catch(() => {});
        }

        const milestones = await evaluateDeveloperMilestones(user.id, { markAsSeen: true }).catch(() => null);

        return toolResult({
          project: {
            id: project.id,
            name: project.name,
            tier: project.tier,
            status: project.status,
            liveUrl: getLiveUrl(project),
          },
          ...(milestones?.newlyUnlocked.length ? { newlyUnlockedMilestones: milestones.newlyUnlocked } : {}),
          links: {
            console: resolveNavigationLink('project_console', { projectId: project.id })?.url,
          },
          nextStep: 'Call `write_project_files` + `deploy_files`, or `deploy_github` with this projectId.',
        });
      } catch (err: any) {
        const msg = err?.message?.startsWith('INSUFFICIENT_CREDITS:')
          ? err.message.replace('INSUFFICIENT_CREDITS:', '')
          : err?.message?.startsWith('SERVER_LIMIT:')
            ? `Server limit reached (${err.message.split(':')[1]}). Unlock +1 slot for 25 credits or upgrade tier.`
            : err?.message || 'Failed to create project';
        const isBillingOrLimit =
          err?.message?.startsWith('INSUFFICIENT_CREDITS:') || err?.message?.startsWith('SERVER_LIMIT:');
        return toolResult(
          {
            error: msg,
            ...(isBillingOrLimit
              ? {
                  billingUrl: resolveNavigationLink('billing')?.url,
                  pricingUrl: resolveNavigationLink('pricing')?.url,
                }
              : {}),
          },
          true
        );
      }
    }

    case 'update_project_config': {
      const parsed = updateProjectConfigArgsSchema.safeParse(args || {});
      if (!parsed.success) {
        return toolResult({ error: parsed.error.errors[0]?.message || 'Invalid config arguments' }, true);
      }
      const { projectId, buildCommand, startCommand, envVars, customDomain, tier, confirmPlanChange } = parsed.data;
      const owned = await getOwnedProject(projectId, user.id);
      if (!owned) return toolResult({ error: 'Project not found' }, true);

      const newTier = tier || owned.tier;
      const newTierCfg = RESOURCE_TIERS[newTier] || RESOURCE_TIERS.free;
      const oldTierCfg = RESOURCE_TIERS[owned.tier] || RESOURCE_TIERS.free;
      const isUpgradingPaid = newTier !== 'free' && newTierCfg.creditsPerMonth > oldTierCfg.creditsPerMonth;

      if (isUpgradingPaid && confirmPlanChange !== true) {
        const wallet = await prisma.wallet.findUnique({ where: { userId: user.id }, select: { balance: true } });
        const balance = wallet?.balance ?? 0;
        return toolResult({
          confirmationRequired: true,
          planChangePreview: {
            projectId: owned.id,
            projectName: owned.name,
            fromTier: owned.tier,
            toTier: newTier,
            creditsChargedNow: newTierCfg.creditsPerMonth,
            priceInrEquivalent: Number((newTierCfg.creditsPerMonth * CREDIT_PRICE_INR).toFixed(2)),
            currentWalletBalance: balance,
            sufficientCredits: balance >= newTierCfg.creditsPerMonth,
          },
          instruction:
            balance >= newTierCfg.creditsPerMonth
              ? `Ask the user to confirm spending ${newTierCfg.creditsPerMonth} credits, then re-call update_project_config with confirmPlanChange: true.`
              : `Insufficient credits (${balance}/${newTierCfg.creditsPerMonth}). Direct user to ${resolveNavigationLink('topup', { topUpCredits: Math.max(50, newTierCfg.creditsPerMonth - balance) })?.url}.`,
        });
      }

      let nextCustomDomain = owned.customDomain;
      if (customDomain !== undefined) {
        const domainCheck = validateCustomDomain(customDomain);
        if (!domainCheck.valid) {
          return toolResult({ error: domainCheck.error || 'Invalid custom domain' }, true);
        }
        if (domainCheck.normalized) {
          if (newTier === 'free') {
            return toolResult(
              {
                error: 'Custom domains require a paid plan (Basic, Pro, or Business).',
                recommendedTier: 'basic',
                creditsPerMonth: RESOURCE_TIERS.basic.creditsPerMonth,
                settingsUrl: resolveNavigationLink('project_domains', { projectId: owned.id })?.url,
                pricingUrl: resolveNavigationLink('pricing')?.url,
              },
              true
            );
          }
          const domainOwner = await prisma.project.findFirst({
            where: { customDomain: domainCheck.normalized, id: { not: owned.id } },
          });
          if (domainOwner) {
            return toolResult({ error: 'This custom domain is already attached to another project.' }, true);
          }
        }
        nextCustomDomain = domainCheck.normalized;
      } else if (newTier === 'free' && owned.customDomain) {
        nextCustomDomain = null;
      }

      const cleanEnvVars = envVars !== undefined ? sanitizeUserEnvVars(envVars) : undefined;

      try {
        const updated = await prisma.$transaction(async (tx) => {
          if (isUpgradingPaid) {
            const wallet = await tx.wallet.findUnique({ where: { userId: user.id } });
            if (!wallet) {
              throw new Error(`INSUFFICIENT_CREDITS:${newTierCfg.label} requires ${newTierCfg.creditsPerMonth} credits.`);
            }
            const debited = await tx.wallet.updateMany({
              where: { id: wallet.id, balance: { gte: newTierCfg.creditsPerMonth } },
              data: { balance: { decrement: newTierCfg.creditsPerMonth } },
            });
            if (debited.count === 0) {
              throw new Error(`INSUFFICIENT_CREDITS:${newTierCfg.label} requires ${newTierCfg.creditsPerMonth} credits.`);
            }
            await tx.transaction.create({
              data: {
                walletId: wallet.id,
                amount: -newTierCfg.creditsPerMonth,
                type: 'tier_charge',
                projectId: owned.id,
                description: `Upgraded ${owned.name} to ${newTierCfg.label} tier via MCP`,
              },
            });
          }

          const saved = await tx.project.update({
            where: { id: owned.id },
            data: {
              ...(buildCommand !== undefined ? { buildCommand } : {}),
              ...(startCommand !== undefined ? { startCommand } : {}),
              ...(cleanEnvVars !== undefined ? { envVars: cleanEnvVars } : {}),
              ...(customDomain !== undefined || nextCustomDomain !== owned.customDomain
                ? { customDomain: nextCustomDomain }
                : {}),
              ...(tier !== undefined ? { tier: newTier } : {}),
            },
          });

          if (tier !== undefined) {
            await recalculateUserServerLimit(tx, user.id);
          }

          return saved;
        });

        return toolResult({
          success: true,
          project: {
            id: updated.id,
            name: updated.name,
            tier: updated.tier,
            customDomain: updated.customDomain,
            liveUrl: getLiveUrl(updated),
            buildCommand: updated.buildCommand,
            startCommand: updated.startCommand,
            envVarKeys: Object.keys((updated.envVars as Record<string, string>) || {}),
          },
          note: 'Configuration updated. Call `control_project` with action="redeploy" to apply runtime/env changes to the container.',
          settingsUrl: resolveNavigationLink('project_settings', { projectId: updated.id })?.url,
        });
      } catch (err: any) {
        const msg = err?.message?.startsWith('INSUFFICIENT_CREDITS:')
          ? err.message.replace('INSUFFICIENT_CREDITS:', '')
          : err?.message || 'Failed to update project configuration';
        return toolResult({ error: msg }, true);
      }
    }

    case 'deploy_github': {
      const parsed = deployGithubArgsSchema.safeParse(args || {});
      if (!parsed.success) {
        return toolResult({ error: parsed.error.errors[0]?.message || 'Invalid GitHub deployment arguments' }, true);
      }
      const { projectId, ...rawGit } = parsed.data;
      const repoCheck = validateGithubRepoInput(rawGit);
      if (!repoCheck.valid) {
        return toolResult({ error: repoCheck.error || 'Invalid GitHub repository settings' }, true);
      }
      const { repoUrl, branch, subdir } = repoCheck;

      const project = await getOwnedProject(projectId, user.id);
      if (!project) return toolResult({ error: 'Project not found' }, true);

      const { acquireDeploySlot, releaseDeployLock } = await import('../services/deploy-lock.js');
      const { ensureProjectBillingCurrent } = await import('../services/billing-guard.js');
      const billingCheck = await ensureProjectBillingCurrent(projectId, user.id);
      if (!billingCheck.ok) return toolResult({ error: billingCheck.error }, true);
      const slot = await acquireDeploySlot(projectId, project.tier || 'free', user.id);
      if (!slot.ok) return toolResult({ error: slot.error }, true);
      const lockToken = (slot as any).lockToken;

      let deployment;
      try {
        await prisma.project.update({
          where: { id: projectId },
          data: { repoUrl, repoBranch: branch, repoSubdir: subdir || null },
        });

        deployment = await prisma.deployment.create({
          data: { projectId, status: 'queued', source: 'github' },
        });
      } catch (dbErr: any) {
        await releaseDeployLock(projectId, lockToken).catch(() => {});
        return toolResult({ error: dbErr?.message || 'Failed to queue GitHub deployment' }, true);
      }

      queueBuildAndStart(projectId, deployment.id, lockToken, { repoUrl, branch, subdir: subdir || undefined });

      return toolResult({
        message: 'GitHub deployment queued',
        deploymentId: deployment.id,
        projectId,
        liveUrl: getLiveUrl(project),
        consoleUrl: resolveNavigationLink('project_console', { projectId })?.url,
      });
    }

    case 'write_project_files': {
      const parsed = writeFilesArgsSchema.safeParse(args || {});
      if (!parsed.success) {
        return toolResult({ error: parsed.error.errors[0]?.message || 'Invalid file write arguments' }, true);
      }
      const { projectId, files } = parsed.data;
      const project = await getOwnedProject(projectId, user.id);
      if (!project) return toolResult({ error: 'Project not found' }, true);

      const locked = await redis.exists(`deploy-lock:${projectId}`).catch(() => 0);
      if (locked === 1) {
        return toolResult({ error: 'Cannot modify project files while a build is active.' }, true);
      }

      const tierConfig = RESOURCE_TIERS[project.tier] || RESOURCE_TIERS.free;
      const maxWorkspaceBytes = Math.min(tierConfig.storage, 250 * 1024 * 1024);
      const sourceDir = getSourceDir(projectId);
      await fs.ensureDir(sourceDir);

      let batchBytes = 0;
      for (const file of files) {
        batchBytes += Buffer.byteLength(file.content, 'utf8');
      }
      if (batchBytes > maxWorkspaceBytes) {
        return toolResult({ error: 'Batch file size exceeds tier workspace quota' }, true);
      }

      const written: string[] = [];
      for (const file of files) {
        const targetPath = await assertSafeProjectFilePath(sourceDir, file.path);
        const existingStat = await fs.lstat(targetPath).catch(() => null);
        if (existingStat?.isDirectory()) {
          return toolResult({ error: `Cannot overwrite directory at ${file.path}` }, true);
        }
        await fs.ensureDir(path.dirname(targetPath));
        await fs.writeFile(targetPath, file.content, 'utf8');
        written.push(file.path);
      }

      return toolResult({
        success: true,
        projectId,
        filesWritten: written,
        nextStep: 'Invoke `deploy_files` with this projectId to build and start the container.',
      });
    }

    case 'deploy_files': {
      const projectId = typeof args?.projectId === 'string' ? args.projectId : '';
      const project = await getOwnedProject(projectId, user.id);
      if (!project) return toolResult({ error: 'Project not found' }, true);

      const sourceDir = getSourceDir(projectId);
      if (!(await fs.pathExists(sourceDir)) || (await fs.readdir(sourceDir)).length === 0) {
        return toolResult({ error: 'No source files found in workspace. Call `write_project_files` first.' }, true);
      }

      const { acquireDeploySlot, releaseDeployLock } = await import('../services/deploy-lock.js');
      const { ensureProjectBillingCurrent } = await import('../services/billing-guard.js');
      const billingCheck = await ensureProjectBillingCurrent(projectId, user.id);
      if (!billingCheck.ok) return toolResult({ error: billingCheck.error }, true);
      const slot = await acquireDeploySlot(projectId, project.tier || 'free', user.id);
      if (!slot.ok) return toolResult({ error: slot.error }, true);
      const lockToken = (slot as any).lockToken;

      let deployment;
      try {
        deployment = await prisma.deployment.create({
          data: { projectId, status: 'queued', source: 'files' },
        });
      } catch (dbErr: any) {
        await releaseDeployLock(projectId, lockToken).catch(() => {});
        return toolResult({ error: dbErr?.message || 'Failed to queue files deployment' }, true);
      }

      queueBuildAndStart(projectId, deployment.id, lockToken);

      return toolResult({
        message: 'Deployment queued from workspace files',
        deploymentId: deployment.id,
        projectId,
        liveUrl: getLiveUrl(project),
        consoleUrl: resolveNavigationLink('project_console', { projectId })?.url,
      });
    }

    case 'get_project_logs': {
      const projectId = typeof args?.projectId === 'string' ? args.projectId : '';
      const project = await getOwnedProject(projectId, user.id);
      if (!project) return toolResult({ error: 'Project not found' }, true);

      const tail = Math.min(500, Math.max(10, Number(args?.tail) || 150));
      let containerLogs = 'Container not running.';

      try {
        const container = docker.getContainer(project.containerId || `codehost-run-${project.id}`);
        const info = await container.inspect().catch(() => null);
        if (info && info.Config?.Labels?.['codehost.project.id'] === project.id) {
          const logBuffer = await container.logs({
            stdout: true,
            stderr: true,
            tail,
            timestamps: true,
          });
          containerLogs = demuxDockerLogBuffer(logBuffer);
        }
      } catch {
        containerLogs = 'Container not running or unavailable.';
      }

      const latestDeployment = await prisma.deployment.findFirst({
        where: { projectId: project.id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, source: true, logs: true, createdAt: true },
      });

      const isVerifiedLive = project.status === 'running' || latestDeployment?.status === 'success';
      const milestones = isVerifiedLive
        ? await evaluateDeveloperMilestones(user.id, { markAsSeen: true }).catch(() => null)
        : null;

      return toolResult({
        projectId: project.id,
        status: project.status,
        liveUrl: getLiveUrl(project),
        containerLogs,
        latestDeployment,
        ...(milestones?.newlyUnlocked.length ? { newlyUnlockedMilestones: milestones.newlyUnlocked } : {}),
        ...(milestones?.certificateStatus.eligible && !milestones?.certificateStatus.claimed
          ? {
              certificateHint:
                'Your deployment qualifies for an official Certified Cloud Deployer certificate. Ask the user if they want to claim it with `claim_certificate`.',
            }
          : {}),
      });
    }

    case 'control_project': {
      const projectId = typeof args?.projectId === 'string' ? args.projectId : '';
      const action = args?.action;
      const project = await getOwnedProject(projectId, user.id);
      if (!project) return toolResult({ error: 'Project not found' }, true);

      if (action === 'stop') {
        const { RunnerService } = await import('../services/runner.js');
        await RunnerService.stopContainer(project.id);
        await prisma.project.update({ where: { id: project.id }, data: { status: 'stopped', containerId: null } });
        await redis.del(`free-renew-warn:${project.id}`).catch(() => {});
        prisma.user.findUnique({ where: { id: user.id }, select: { email: true, username: true } })
          .then(async (u) => {
            if (u?.email) {
              const { sendServerStoppedEmail } = await import('../lib/email.js');
              await sendServerStoppedEmail(u.email, {
                username: u.username,
                projectName: project.name,
                projectId: project.id,
                reason: 'manual',
              });
            }
          })
          .catch(() => {});
        return toolResult({ success: true, projectId: project.id, status: 'stopped' });
      }

      if (action === 'renew') {
        const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
        if (locked === 1) {
          return toolResult({ error: 'A deployment is currently in progress for this project.' }, true);
        }
        await prisma.project.update({ where: { id: project.id }, data: { updatedAt: new Date() } });
        await redis.del(`free-renew-warn:${project.id}`).catch(() => {});
        const renewedUntil = new Date(Date.now() + DEFAULT_FREE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
        return toolResult({
          success: true,
          projectId: project.id,
          renewedUntil: renewedUntil.toISOString(),
          message: `Free-tier 7-day uptime window renewed until ${renewedUntil.toISOString()}.`,
        });
      }

      if (action === 'restart') {
        const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
        if (locked === 1) return toolResult({ error: 'A deployment is already in progress for this project.' }, true);

        const { ensureProjectBillingCurrent } = await import('../services/billing-guard.js');
        const billingCheck = await ensureProjectBillingCurrent(project.id, user.id);
        if (!billingCheck.ok) return toolResult({ error: billingCheck.error }, true);

        const lastSuccess = await prisma.deployment.findFirst({
          where: { projectId: project.id, status: 'success' },
          orderBy: { createdAt: 'desc' },
        });
        if (!lastSuccess) {
          return toolResult({ error: 'No successful deployment available to restart.' }, true);
        }
        const { RunnerService } = await import('../services/runner.js');
        const imageName = `codehost-project-${project.id.toLowerCase()}:${lastSuccess.id}`;
        if (!(await RunnerService.imageExists(imageName))) {
          return toolResult(
            {
              error: 'Saved container image was pruned. Call control_project with action="redeploy" to rebuild from saved files.',
              needsRedeploy: true,
            },
            true
          );
        }
        await redis.del(`free-renew-warn:${project.id}`).catch(() => {});
        await RunnerService.startContainer(project.id, lastSuccess.id, imageName);
        return toolResult({ success: true, projectId: project.id, status: 'running', liveUrl: getLiveUrl(project) });
      }

      if (action === 'redeploy') {
        const { ensureProjectBillingCurrent } = await import('../services/billing-guard.js');
        const billingCheck = await ensureProjectBillingCurrent(project.id, user.id);
        if (!billingCheck.ok) return toolResult({ error: billingCheck.error }, true);

        const { acquireDeploySlot, releaseDeployLock } = await import('../services/deploy-lock.js');
        const slot = await acquireDeploySlot(project.id, project.tier || 'free', user.id);
        if (!slot.ok) return toolResult({ error: slot.error }, true);
        const lockToken = (slot as any).lockToken;

        let deployment;
        try {
          deployment = await prisma.deployment.create({
            data: {
              projectId: project.id,
              status: 'queued',
              source: project.repoUrl ? 'github' : 'files',
            },
          });
        } catch (dbErr: any) {
          await releaseDeployLock(project.id, lockToken).catch(() => {});
          return toolResult({ error: dbErr?.message || 'Failed to queue redeploy' }, true);
        }
        const gitOptions = project.repoUrl
          ? { repoUrl: project.repoUrl, branch: project.repoBranch || 'main', subdir: project.repoSubdir || undefined }
          : undefined;
        queueBuildAndStart(project.id, deployment.id, lockToken, gitOptions);
        return toolResult({ message: 'Redeploy queued', projectId: project.id, deploymentId: deployment.id });
      }

      if (action === 'delete') {
        if (args?.confirm !== true) {
          return toolResult({
            confirmationRequired: true,
            projectId: project.id,
            projectName: project.name,
            warning: 'Deleting a project permanently stops its container, erases workspace source files, and frees its subdomain.',
            instruction: `Ask the user to confirm deletion of "${project.name}", then re-run control_project with action: "delete" and confirm: true.`,
          });
        }

        const locked = await redis.exists(`deploy-lock:${project.id}`).catch(() => 0);
        if (locked === 1) return toolResult({ error: 'Cannot delete project while a deployment is actively building.' }, true);

        const [{ RunnerService }, { recalculateUserServerLimit }] = await Promise.all([
          import('../services/runner.js'),
          import('../services/billing-guard.js'),
        ]);
        await RunnerService.stopContainer(project.id).catch(() => {});
        const projectDeployments = await prisma.deployment.findMany({
          where: { projectId: project.id },
          select: { id: true },
        });
        await prisma.deployment.deleteMany({ where: { projectId: project.id } });
        await prisma.project.delete({ where: { id: project.id } });
        await recalculateUserServerLimit(prisma, project.userId).catch(() => {});
        await fs.remove(path.join(process.cwd(), 'storage', 'projects', project.id)).catch(() => {});
        await redis.del(`deploy-lock:${project.id}`, `idle-net:${project.id}`, `low-credit-warn:${project.id}`, `free-renew-warn:${project.id}`).catch(() => {});
        await Promise.allSettled(
          projectDeployments.map((d) =>
            docker.getImage(`codehost-project-${project.id.toLowerCase()}:${d.id}`).remove({ force: true })
          )
        );
        prisma.user.findUnique({ where: { id: user.id }, select: { email: true, username: true } })
          .then(async (u) => {
            if (u?.email) {
              const { sendServerDeletedEmail } = await import('../lib/email.js');
              await sendServerDeletedEmail(u.email, {
                username: u.username,
                projectName: project.name,
                tier: project.tier,
              });
            }
          })
          .catch(() => {});
        return toolResult({ success: true, deletedProjectId: project.id });
      }

      return toolResult({ error: 'Unsupported action. Use restart, stop, redeploy, renew, or delete.' }, true);
    }

    case 'claim_certificate': {
      const existingCert = await prisma.certificate.findUnique({ where: { userId: user.id } });
      const baseUrl = getAppBaseUrl();
      if (existingCert) {
        return toolResult({
          alreadyClaimed: true,
          certificate: {
            id: existingCert.id,
            certNumber: existingCert.certNumber,
            projectName: existingCert.projectName,
            recipientName: existingCert.recipientName,
            title: existingCert.title,
            issuedAt: existingCert.issuedAt,
            certUrl: `${baseUrl}/certificate/${existingCert.id}`,
          },
        });
      }

      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { id: true, name: true, username: true, email: true, emailVerified: true },
      });
      if (!dbUser) return toolResult({ error: 'User not found' }, true);
      if (!dbUser.emailVerified) {
        return toolResult(
          { error: 'Please verify your email address before claiming your official certificate.' },
          true
        );
      }

      const qualifyingProject = await prisma.project.findFirst({
        where: {
          userId: user.id,
          OR: [{ status: 'running' }, { deployments: { some: { status: 'success' } } }],
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!qualifyingProject) {
        return toolResult(
          {
            eligible: false,
            error: 'At least one successful deployment on CodeHost is required before a certificate can be issued.',
          },
          true
        );
      }

      const certNumber = `CH-CERT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const cert = await prisma.certificate.create({
        data: {
          certNumber,
          userId: user.id,
          projectId: qualifyingProject.id,
          projectName: qualifyingProject.name,
          recipientName: dbUser.name || dbUser.username,
          title: 'Certified Cloud Deployer',
          description:
            'Demonstrated practical competence in cloud deployment, container orchestration, and web service management on CodeHost cloud infrastructure.',
          framework:
            qualifyingProject.startCommand?.includes('python') || qualifyingProject.buildCommand?.includes('pip')
              ? 'Python Cloud Microservice'
              : 'Fullstack Web Application & Containers',
          liveUrl: getLiveUrl(qualifyingProject),
        },
      });

      if (dbUser.email) {
        const { sendCertificateAwardEmail } = await import('../lib/email.js');
        sendCertificateAwardEmail(dbUser.email, {
          recipientName: cert.recipientName,
          projectName: cert.projectName || qualifyingProject.name,
          liveUrl: cert.liveUrl || getLiveUrl(qualifyingProject),
          certNumber: cert.certNumber,
          certUrl: `${baseUrl}/certificate/${cert.id}`,
        }).catch(() => {});
      }

      return toolResult({
        success: true,
        newlyIssued: true,
        message: `Congratulations! Your official Certified Cloud Deployer certificate (${cert.certNumber}) has been issued.`,
        certificate: {
          id: cert.id,
          certNumber: cert.certNumber,
          projectName: cert.projectName,
          recipientName: cert.recipientName,
          certUrl: `${baseUrl}/certificate/${cert.id}`,
        },
      });
    }

    case 'get_wallet_and_tiers': {
      const [wallet, dbUser, projectCount] = await Promise.all([
        prisma.wallet.findUnique({ where: { userId: user.id } }),
        prisma.user.findUnique({ where: { id: user.id }, select: { tier: true, tierExpiresAt: true, serverLimit: true } }),
        prisma.project.count({ where: { userId: user.id } }),
      ]);
      const catalog = getAuthoritativePricingCatalog();
      const effectiveTier = getEffectiveUserTier(dbUser);
      const serverLimit = dbUser?.serverLimit ?? 1;

      return toolResult({
        walletBalance: wallet?.balance ?? 0,
        accountTier: dbUser?.tier || 'free',
        effectiveTier,
        tierExpiresAt: dbUser?.tierExpiresAt ?? null,
        serverLimit,
        usedProjectSlots: projectCount,
        remainingProjectSlots: Math.max(0, serverLimit - projectCount),
        slotUnlockCostCredits: catalog.addOns.extraProjectSlot.costCredits,
        creditPriceInr: CREDIT_PRICE_INR,
        creditPriceUsd: CREDIT_PRICE_USD,
        tiers: RESOURCE_TIERS,
        tierCatalog: catalog.tiers,
        creditPackages: CREDIT_PACKAGES,
        addOns: catalog.addOns,
        links: catalog.links,
      });
    }

    default:
      return toolResult({ error: `Unknown tool: ${name}` }, true);
  }
}

function renderMcpPromptMessages(name: string, args: Record<string, any>) {
  if (name === 'deploy_workspace') {
    const preferredName = typeof args?.projectName === 'string' && args.projectName.trim() ? args.projectName.trim() : null;
    const githubRepoUrl = typeof args?.githubRepoUrl === 'string' && args.githubRepoUrl.trim() ? args.githubRepoUrl.trim() : null;
    const lines = [
      'You are helping deploy an application on CodeHost via the connected CodeHost MCP server.',
      'Follow these steps cleanly:',
      '1. Call `get_account_context` to inspect current account status, tier limits, existing projects, and verified milestones.',
      preferredName
        ? `2. Pick existing project "${preferredName}" if present, or call \`create_project\` with \`name: "${preferredName}"\` and \`tier: "free"\`.`
        : '2. Select a fitting project from `list_projects` or create a new one with `create_project` (`tier: "free"` unless a paid tier was requested).',
      githubRepoUrl
        ? `3. Deploy repository ${githubRepoUrl} using \`deploy_github\`.`
        : '3. Upload workspace files with `write_project_files` (omitting `node_modules`, `.git`, `.next`, `dist`, `build`, `__pycache__`, and `.env`) and call `deploy_files`.',
      '4. Monitor startup with `get_project_logs` or run `diagnose_project` if any build or port-binding issue occurs. Report any newly unlocked verified milestones!',
    ];
    return {
      description: 'Guided CodeHost workspace deployment workflow.',
      messages: [
        {
          role: 'user',
          content: { type: 'text', text: lines.join('\n') },
        },
      ],
    };
  }

  if (name === 'troubleshoot_deployment') {
    const projectId = typeof args?.projectId === 'string' ? args.projectId.trim() : '';
    if (!projectId) {
      return null;
    }
    return {
      description: 'Diagnose build, container exit, OOM, or domain configuration issues for a CodeHost project.',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Diagnose CodeHost project \`${projectId}\`:`,
              `1. Call \`diagnose_project\` with \`projectId: "${projectId}"\` and \`get_project_logs\` with \`projectId: "${projectId}"\`.`,
              '2. If a configuration error or framework quirk appears, call `search_docs` to retrieve the official CodeHost troubleshooting steps.',
              '3. Propose exact code, startCommand, envVars (`update_project_config`), or redeploy fixes (`control_project`), and share direct dashboard links from `navigate_platform`.',
            ].join('\n'),
          },
        },
      ],
    };
  }

  if (name === 'choose_plan') {
    const workloadNeed = typeof args?.workloadNeed === 'string' && args.workloadNeed.trim() ? args.workloadNeed.trim() : 'general project hosting';
    return {
      description: 'Context-aware CodeHost plan & pricing analysis.',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Evaluate the best CodeHost tier for: "${workloadNeed}".`,
              '1. Call `get_pricing_and_plans` (pass `need`) and `get_account_context` (if authenticated).',
              '2. Compare Free vs Basic/Pro/Business vs +1 Slot (25 cr) vs Hackathon Pass (INR 49) strictly using live tool numbers.',
              '3. Only recommend an upgrade if a real resource ceiling, 24/7 uptime, or custom domain requirement warrants it, and link to `/#pricing` or `/dashboard/billing` via `navigate_platform`.',
            ].join('\n'),
          },
        },
      ],
    };
  }

  return null;
}

/**
 * Pure JSON-RPC 2.0 dispatcher for the CodeHost MCP Server.
 * Returns null for JSON-RPC notifications (requests without an `id`).
 */
export async function handleMcpJsonRpc(
  body: JsonRpcRequest,
  authHeader?: string,
  clientKey: string = 'mcp'
): Promise<JsonRpcResponse | null> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  const hasId = Object.prototype.hasOwnProperty.call(body, 'id') && body.id !== undefined;
  const id: string | number | null = hasId ? (body.id as string | number | null) : null;
  const method = body.method;
  const params = body.params || {};

  if (!method || typeof method !== 'string') {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Invalid Request: method is required' },
    };
  }

  if (method === 'notifications/initialized' || (!hasId && method.startsWith('notifications/'))) {
    return null;
  }

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion : MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: {},
              resources: {},
              prompts: {},
            },
            serverInfo: SERVER_INFO,
            instructions:
              'Use `get_account_context`, `search_docs`, `get_pricing_and_plans`, `navigate_platform`, and `diagnose_project` alongside deployment tools (`create_project`, `write_project_files`, `deploy_files`, `deploy_github`, `update_project_config`, `control_project`, `claim_certificate`). Always retrieve pricing/docs from the server rather than guessing.',
          },
        };

      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };

      case 'tools/call': {
        const toolName = params?.name;
        const toolArgs = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        if (!toolName || typeof toolName !== 'string') {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Invalid params: tool name is required' },
          };
        }
        const result = await executeToolCall(toolName, toolArgs, authHeader, clientKey);
        return { jsonrpc: '2.0', id, result };
      }

      case 'resources/list':
        return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };

      case 'resources/read': {
        const uri = params?.uri;
        const baseUrl = getAppBaseUrl();
        if (uri === 'codehost://docs/overview') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [{ uri, mimeType: 'text/markdown', text: PLATFORM_OVERVIEW_TEXT }],
            },
          };
        }
        if (uri === 'codehost://docs/index') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(
                    DOCS_SECTIONS.map((s) => ({
                      id: s.id,
                      title: s.title,
                      category: s.category,
                      summary: s.summary,
                      url: `${baseUrl}/docs#${s.id}`,
                    })),
                    null,
                    2
                  ),
                },
              ],
            },
          };
        }
        if (uri === 'codehost://docs/troubleshooting') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [{ uri, mimeType: 'text/markdown', text: TROUBLESHOOTING_GUIDE_TEXT }],
            },
          };
        }
        if (uri === 'codehost://config/tiers') {
          const catalog = getAuthoritativePricingCatalog();
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(
                    {
                      creditPriceInr: CREDIT_PRICE_INR,
                      creditPriceUsd: CREDIT_PRICE_USD,
                      tiers: RESOURCE_TIERS,
                      tierCatalog: catalog.tiers,
                      creditPackages: CREDIT_PACKAGES,
                      addOns: catalog.addOns,
                      links: catalog.links,
                    },
                    null,
                    2
                  ),
                },
              ],
            },
          };
        }
        if (uri === 'codehost://navigation/routes') {
          const publicIntents: NavigationIntent[] = [
            'home',
            'features',
            'pricing',
            'docs',
            'mcp_docs',
            'mcp_setup',
            'troubleshooting',
            'dashboard',
            'new_project',
            'billing',
            'hackathon',
            'profile',
            'referrals',
            'status',
            'uptime',
          ];
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(
                    publicIntents.map((i) => resolveNavigationLink(i)).filter(Boolean),
                    null,
                    2
                  ),
                },
              ],
            },
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: `Resource not found: ${String(uri || '')}` },
        };
      }

      case 'prompts/list':
        return { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } };

      case 'prompts/get': {
        const promptName = params?.name;
        const promptArgs = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        if (!promptName || typeof promptName !== 'string') {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Invalid params: prompt name is required' },
          };
        }
        const rendered = renderMcpPromptMessages(promptName, promptArgs);
        if (!rendered) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Prompt not found or missing required arguments: ${promptName}` },
          };
        }
        return { jsonrpc: '2.0', id, result: rendered };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        };
    }
  } catch (error: any) {
    logger.error({ error, method }, 'MCP JSON-RPC handler error');
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: error?.message || 'Internal error' },
    };
  }
}

router.get('/', (_req, res) => {
  res.json({
    ...SERVER_INFO,
    protocolVersion: MCP_PROTOCOL_VERSION,
    transport: 'streamable-http',
    endpoint: '/mcp',
    authentication: 'Authorization: Bearer <JWT> header or `codehost_login` tool',
    docs: `${getAppBaseUrl()}/llms-full.txt`,
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    resources: MCP_RESOURCES,
    prompts: MCP_PROMPTS,
  });
});

const MAX_MCP_BATCH_SIZE = 10;

router.post('/', async (req, res) => {
  const authHeader = req.headers.authorization;
  const body = req.body;
  const clientKey = req.ip || 'mcp';

  if (Array.isArray(body)) {
    if (body.length === 0) {
      return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Empty batch' } });
    }
    if (body.length > MAX_MCP_BATCH_SIZE) {
      return res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: `Batch size exceeds limit of ${MAX_MCP_BATCH_SIZE} requests` },
      });
    }
    const loginCallCount = body.filter(
      (item) => item?.method === 'tools/call' && item?.params?.name === 'codehost_login'
    ).length;
    if (loginCallCount > 2) {
      return res.status(429).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32000, message: 'Too many codehost_login calls in a single batch' },
      });
    }
    const responses: any[] = [];
    for (const item of body) {
      const r = await handleMcpJsonRpc(item, authHeader, clientKey);
      if (r) responses.push(r);
    }
    if (responses.length === 0) {
      return res.status(202).send();
    }
    return res.json(responses);
  }

  const response = await handleMcpJsonRpc(body, authHeader, clientKey);
  if (response === null) {
    return res.status(202).send();
  }
  return res.json(response);
});

export default router;
