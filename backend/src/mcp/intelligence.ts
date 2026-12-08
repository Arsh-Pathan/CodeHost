import fs from 'fs-extra';
import path from 'path';
import { prisma } from '@codehost/database';
import { docker } from '@codehost/docker';
import { redis } from '@codehost/redis';
import { RESOURCE_TIERS } from '@codehost/config';
import { DEFAULT_FREE_EXPIRY_DAYS } from '../services/lifecycle.js';
import { RunnerService } from '../services/runner.js';
import { getAppBaseUrl, getAuthoritativePricingCatalog, resolveNavigationLink } from './catalog.js';

export interface VerifiedMilestone {
  id: string;
  title: string;
  message: string;
  achieved: boolean;
  verifiedEvidence: string;
  actionUrl?: string;
}

export interface DeveloperMilestonesReport {
  achievedCount: number;
  totalCount: number;
  newlyUnlocked: VerifiedMilestone[];
  achieved: VerifiedMilestone[];
  upcoming: Array<{ id: string; title: string; requirement: string }>;
  certificateStatus: {
    claimed: boolean;
    eligible: boolean;
    certNumber?: string;
    certUrl?: string;
    qualifyingProjectName?: string | null;
  };
}

/**
 * Computes strictly DB-verified milestones and deduplicates repeated announcements in Redis.
 * Never fabricates milestones, deployments, or certificates.
 */
export async function evaluateDeveloperMilestones(
  userId: string,
  options: { markAsSeen?: boolean } = {}
): Promise<DeveloperMilestonesReport> {
  const [dbUser, projects, successfulDeployCount, certificate] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, emailVerified: true, username: true, name: true },
    }),
    prisma.project.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, status: true, tier: true, customDomain: true, createdAt: true },
    }),
    prisma.deployment.count({
      where: { project: { userId }, status: 'success' },
    }),
    prisma.certificate.findUnique({
      where: { userId },
      select: { id: true, certNumber: true, projectName: true, issuedAt: true },
    }),
  ]);

  const baseUrl = getAppBaseUrl();
  const runningProject = projects.find((p) => p.status === 'running');
  const hasSuccessfulDeploy = successfulDeployCount > 0 || Boolean(runningProject);
  const customDomainProject = projects.find((p) => Boolean(p.customDomain));
  const emailVerified = Boolean(dbUser?.emailVerified);
  const eligibleForCertificate = emailVerified && hasSuccessfulDeploy;
  const qualifyingProjectName = certificate?.projectName || runningProject?.name || projects[0]?.name || null;

  const definitions: Array<{
    id: string;
    title: string;
    achieved: boolean;
    message: string;
    evidence: string;
    requirement: string;
    actionUrl?: string;
  }> = [
    {
      id: 'email_verified',
      title: 'Verified Developer Account',
      achieved: emailVerified,
      message: 'Your account is email-verified and cleared for cloud deployments.',
      evidence: emailVerified ? 'user.emailVerified = true' : 'Pending email verification',
      requirement: 'Verify your email address from your inbox or sign in with Google/GitHub.',
      actionUrl: `${baseUrl}/dashboard`,
    },
    {
      id: 'first_project_created',
      title: 'First Project Workspace',
      achieved: projects.length >= 1,
      message: `You set up your first CodeHost project workspace (${projects[0]?.name || ''}).`,
      evidence: projects.length >= 1 ? `${projects.length} project(s) provisioned` : '0 projects created',
      requirement: 'Create your first project via `/dashboard/new` or `create_project`.',
      actionUrl: projects[0] ? `${baseUrl}/dashboard/project/${projects[0].id}` : `${baseUrl}/dashboard/new`,
    },
    {
      id: 'first_deployment_success',
      title: 'First Live Cloud Deployment',
      achieved: hasSuccessfulDeploy,
      message: qualifyingProjectName
        ? `Congratulations! "${qualifyingProjectName}" deployed cleanly on CodeHost.`
        : 'Congratulations! This is your first successful deployment on CodeHost.',
      evidence: hasSuccessfulDeploy
        ? `${Math.max(1, successfulDeployCount)} successful deployment(s) verified`
        : 'No completed successful deployment yet',
      requirement: 'Deploy an app with `deploy_files` or `deploy_github` until status reaches `running`.',
      actionUrl: `${baseUrl}/dashboard/profile`,
    },
    {
      id: 'certificate_earned',
      title: 'Certified Cloud Deployer',
      achieved: Boolean(certificate),
      message: certificate
        ? `You unlocked and claimed certificate ${certificate.certNumber} for ${certificate.projectName}!`
        : 'Certificate earned.',
      evidence: certificate ? `Certificate ${certificate.certNumber} issued` : 'Certificate not yet claimed',
      requirement: 'Complete 1 successful deployment on a verified account and claim via `claim_certificate`.',
      actionUrl: certificate ? `${baseUrl}/certificate/${certificate.id}` : `${baseUrl}/dashboard/profile`,
    },
    {
      id: 'custom_domain_live',
      title: 'Custom Production Domain',
      achieved: Boolean(customDomainProject),
      message: customDomainProject
        ? `Custom HTTPS domain "${customDomainProject.customDomain}" is attached to "${customDomainProject.name}".`
        : 'Custom domain attached.',
      evidence: customDomainProject ? `customDomain = ${customDomainProject.customDomain}` : 'Using *.code-host.online subdomain',
      requirement: 'Attach a verified custom domain on a Basic/Pro/Business project.',
      actionUrl: customDomainProject ? `${baseUrl}/dashboard/project/${customDomainProject.id}?tab=network` : undefined,
    },
    {
      id: 'multi_project_deployer',
      title: 'Multi-Service Builder',
      achieved: projects.length >= 2 && successfulDeployCount >= 2,
      message: `You have deployed ${projects.length} projects with ${successfulDeployCount} successful builds!`,
      evidence: `${projects.length} projects, ${successfulDeployCount} successful deployments`,
      requirement: 'Reach at least 2 projects and 2 successful deployments.',
    },
  ];

  const achieved: VerifiedMilestone[] = definitions
    .filter((d) => d.achieved)
    .map((d) => ({
      id: d.id,
      title: d.title,
      message: d.message,
      achieved: true,
      verifiedEvidence: d.evidence,
      ...(d.actionUrl ? { actionUrl: d.actionUrl } : {}),
    }));

  const upcoming = definitions
    .filter((d) => !d.achieved)
    .map((d) => ({
      id: d.id,
      title: d.title,
      requirement: d.requirement,
    }));

  // Deduplicate milestone announcements per user via Redis when markAsSeen is enabled
  let newlyUnlocked: VerifiedMilestone[] = [];
  if (achieved.length > 0 && process.env.NODE_ENV !== 'test') {
    const seenKey = `mcp:milestones:seen:${userId}`;
    try {
      const alreadySeen = new Set(await redis.smembers(seenKey));
      newlyUnlocked = achieved.filter((m) => !alreadySeen.has(m.id));
      if (options.markAsSeen && newlyUnlocked.length > 0) {
        await redis.sadd(seenKey, ...newlyUnlocked.map((m) => m.id));
      }
    } catch {
      newlyUnlocked = [];
    }
  }

  return {
    achievedCount: achieved.length,
    totalCount: definitions.length,
    newlyUnlocked,
    achieved,
    upcoming,
    certificateStatus: {
      claimed: Boolean(certificate),
      eligible: eligibleForCertificate,
      ...(certificate ? { certNumber: certificate.certNumber, certUrl: `${baseUrl}/certificate/${certificate.id}` } : {}),
      qualifyingProjectName,
    },
  };
}

export interface ContextualRecommendation {
  category: 'onboarding' | 'quota' | 'lifecycle' | 'reliability' | 'milestone' | 'feature';
  priority: 'high' | 'medium' | 'low';
  title: string;
  reason: string;
  suggestedAction: string;
  relevantPlan?: string;
  link?: ReturnType<typeof resolveNavigationLink>;
}

/**
 * Generates helpful, non-intrusive contextual guidance grounded in live user state.
 * Only mentions paid plans or upgrades when an actual limit, expiry, or feature requirement applies.
 */
export function buildContextualRecommendations(params: {
  emailVerified: boolean;
  effectiveTier: string;
  walletBalance: number;
  serverLimit: number;
  projects: Array<{
    id: string;
    name: string;
    status: string;
    tier: string;
    customDomain?: string | null;
    updatedAt: Date;
  }>;
  milestones: DeveloperMilestonesReport;
  hasFailedDeployment?: boolean;
}): ContextualRecommendation[] {
  const recs: ContextualRecommendation[] = [];
  const { emailVerified, effectiveTier, walletBalance, serverLimit, projects, milestones, hasFailedDeployment } = params;

  if (!emailVerified) {
    recs.push({
      category: 'onboarding',
      priority: 'high',
      title: 'Verify your email address to deploy',
      reason: 'Project creation is gated until email ownership is confirmed.',
      suggestedAction: 'Click the verification link sent to your inbox, then run `create_project`.',
      link: resolveNavigationLink('dashboard'),
    });
    return recs;
  }

  if (projects.length === 0) {
    recs.push({
      category: 'onboarding',
      priority: 'medium',
      title: 'Create your first free project',
      reason: 'Your workspace has open project capacity and a forever-free tier available.',
      suggestedAction: 'Call `create_project` with a unique lowercase slug and `tier: "free"`, then push code with `write_project_files` + `deploy_files` or `deploy_github`.',
      link: resolveNavigationLink('new_project'),
    });
  }

  if (milestones.certificateStatus.eligible && !milestones.certificateStatus.claimed) {
    recs.push({
      category: 'milestone',
      priority: 'medium',
      title: 'Claim your Certified Cloud Deployer certificate',
      reason: `Your deployment on "${milestones.certificateStatus.qualifyingProjectName}" qualifies your account for an official verifiable certificate.`,
      suggestedAction: 'Call `claim_certificate` over MCP or claim it from your Profile page at no cost.',
      link: resolveNavigationLink('profile'),
    });
  }

  if (projects.length >= serverLimit) {
    const basicCredits = RESOURCE_TIERS.basic.creditsPerMonth;
    const canUnlockSlot = walletBalance >= 25;
    recs.push({
      category: 'quota',
      priority: 'high',
      title: `Project slot limit reached (${projects.length}/${serverLimit})`,
      reason: 'Creating another service requires either unlocking +1 permanent slot (25 credits) or upgrading a plan tier.',
      suggestedAction: canUnlockSlot
        ? 'You already have enough credits (25+ cr) to unlock +1 slot from the dashboard, or delete an unused project.'
        : `Unlock +1 permanent slot for 25 credits (INR 40), or upgrade to Basic (${basicCredits} credits/mo, up to ${RESOURCE_TIERS.basic.maxProjects} projects + 24/7 uptime).`,
      relevantPlan: effectiveTier === 'free' ? 'basic' : undefined,
      link: resolveNavigationLink(canUnlockSlot ? 'dashboard' : 'topup', { topUpCredits: 50 }),
    });
  }

  const nowMs = Date.now();
  const fiveAndHalfDaysMs = (DEFAULT_FREE_EXPIRY_DAYS - 1.5) * 24 * 60 * 60 * 1000;
  const expiringFree = projects.find(
    (p) => p.tier === 'free' && p.status === 'running' && nowMs - new Date(p.updatedAt).getTime() > fiveAndHalfDaysMs
  );
  if (expiringFree) {
    recs.push({
      category: 'lifecycle',
      priority: 'medium',
      title: `Free project "${expiringFree.name}" is nearing its 7-day renewal window`,
      reason: 'Free-tier containers pause after 7 days unless renewed (paid tiers run 24/7 uninterrupted).',
      suggestedAction: `Call \`control_project\` with \`projectId: "${expiringFree.id}"\` and \`action: "renew"\` to extend uptime by 7 days for free.`,
      relevantPlan: 'basic',
      link: resolveNavigationLink('project_console', { projectId: expiringFree.id }),
    });
  }

  if (hasFailedDeployment && effectiveTier === 'free') {
    recs.push({
      category: 'reliability',
      priority: 'low',
      title: 'Check build/runtime logs before upgrading',
      reason: 'Most failures come from port binding (`0.0.0.0:$PORT`) or missing start scripts; only heavy RAM/build-time workloads (OOM > 128 MB runtime / 512 MB build) need Basic (256 MB / 2 GB build) or Pro (512 MB / 2 GB build).',
      suggestedAction: 'Run `diagnose_project` on the failed project first to see the root cause.',
      link: resolveNavigationLink('troubleshooting'),
    });
  }

  return recs;
}

export interface DiagnosticIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  fix: string;
  docUrl?: string;
  recommendedTier?: string;
}

export interface UpstreamHttpProbeResult {
  checked: boolean;
  reachable: boolean;
  status?: number | null;
  error?: string | null;
}

export interface ProxyRoutingInput {
  expectedHost: string;
  liveUrl: string;
  containerRunning: boolean;
  attachedToProxyNetwork: boolean | null;
  virtualHost: string | null;
  virtualPort: string | null;
  publicPorts: number[];
  loopbackPorts: number[];
  directUpstreamCheck: UpstreamHttpProbeResult;
  liveEdgeCheck: UpstreamHttpProbeResult;
}

/**
 * Pure evaluator for upstream port, loopback binding, proxy network, and edge 502/503 mismatches
 * so diagnostics never report a 502-failing running container as healthy.
 */
export function evaluateProxyRoutingDiagnostics(input: ProxyRoutingInput): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];
  if (!input.containerRunning) return issues;

  const docsUrl = `${getAppBaseUrl()}/docs#troubleshooting`;

  if (input.attachedToProxyNetwork === false) {
    issues.push({
      severity: 'error',
      code: 'PROXY_NETWORK_MISSING',
      message: 'Running container is not attached to the Docker `proxy` network; reverse proxy cannot route requests.',
      fix: 'Trigger `control_project` (`action: "restart"`) to recreate the container on the `proxy` network.',
      docUrl: docsUrl,
    });
  }

  const configuredHosts = (input.virtualHost || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (configuredHosts.length === 0 || !configuredHosts.includes(input.expectedHost.toLowerCase())) {
    issues.push({
      severity: 'error',
      code: 'VIRTUAL_HOST_MISMATCH',
      message: `Container VIRTUAL_HOST (${input.virtualHost || 'unset'}) does not include expected hostname "${input.expectedHost}".`,
      fix: 'Restart or redeploy the project so proxy environment variables match the project hostname.',
      docUrl: docsUrl,
    });
  }

  if (input.publicPorts.length === 0 && input.loopbackPorts.length > 0) {
    issues.push({
      severity: 'error',
      code: 'APP_BOUND_TO_LOOPBACK',
      message: `Process is bound only to loopback (127.0.0.1:${input.loopbackPorts.join(',')}) inside the container instead of 0.0.0.0.`,
      fix: 'Update your start command or server config to listen on `0.0.0.0:$PORT` (never `127.0.0.1` or `localhost`) and redeploy.',
      docUrl: `${getAppBaseUrl()}/docs#project-requirements`,
    });
  } else if (
    input.virtualPort &&
    input.publicPorts.length > 0 &&
    !input.publicPorts.includes(parseInt(input.virtualPort, 10))
  ) {
    issues.push({
      severity: 'error',
      code: 'UPSTREAM_PORT_MISMATCH',
      message: `Reverse proxy VIRTUAL_PORT is ${input.virtualPort}, but app is listening on port(s) ${input.publicPorts.join(', ')}.`,
      fix: 'Restart the project (which reconciles VIRTUAL_PORT) or set `EXPOSE` / `PORT` to match the listening port.',
      docUrl: docsUrl,
    });
  } else if (input.directUpstreamCheck.checked && !input.directUpstreamCheck.reachable) {
    issues.push({
      severity: 'error',
      code: 'UPSTREAM_UNREACHABLE',
      message: `Container upstream port ${input.virtualPort || input.publicPorts[0] || 'unknown'} did not respond on the proxy network (${input.directUpstreamCheck.error || 'connection failed'}).`,
      fix: 'Check runtime logs for startup errors or slow initialization blocking the HTTP server from accepting connections.',
      docUrl: docsUrl,
    });
  }

  const edgeStatus = input.liveEdgeCheck.status;
  if (
    input.liveEdgeCheck.checked &&
    (edgeStatus === 502 || edgeStatus === 503 || (typeof edgeStatus === 'number' && edgeStatus >= 520 && edgeStatus <= 530))
  ) {
    const hasContainerIssue = issues.some((i) =>
      ['PROXY_NETWORK_MISSING', 'VIRTUAL_HOST_MISMATCH', 'APP_BOUND_TO_LOOPBACK', 'UPSTREAM_PORT_MISMATCH', 'UPSTREAM_UNREACHABLE'].includes(i.code)
    );
    if (!hasContainerIssue && input.directUpstreamCheck.checked && input.directUpstreamCheck.reachable) {
      issues.push({
        severity: 'error',
        code: 'EDGE_PROXY_BAD_GATEWAY',
        message: `Container responded directly on the proxy network (HTTP ${input.directUpstreamCheck.status}), but public URL ${input.liveUrl} returned HTTP ${edgeStatus}.`,
        fix: 'Inspect nginx-proxy generated vhost/TLS config (`LETSENCRYPT_HOST`) and Cloudflare DNS/SSL/Tunnel origin routing for this subdomain.',
        docUrl: docsUrl,
      });
    } else if (!hasContainerIssue) {
      issues.push({
        severity: 'error',
        code: 'LIVE_URL_BAD_GATEWAY',
        message: `Public URL ${input.liveUrl} returned HTTP ${edgeStatus}.`,
        fix: 'Inspect `get_project_logs` and verify nginx-proxy + Cloudflare origin routing for this hostname.',
        docUrl: docsUrl,
      });
    }
  }

  return issues;
}

async function probeHttpEndpoint(
  url: string,
  timeoutMs: number
): Promise<UpstreamHttpProbeResult> {
  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { checked: true, reachable: true, status: resp.status, error: null };
  } catch (err: any) {
    return {
      checked: true,
      reachable: false,
      status: null,
      error: err?.cause?.code || err?.message || 'request failed',
    };
  }
}

export async function diagnoseProjectHealth(project: {
  id: string;
  name: string;
  status: string;
  tier: string;
  containerId?: string | null;
  repoUrl?: string | null;
  repoBranch?: string | null;
  repoSubdir?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  dockerfileOverride?: string | null;
  customDomain?: string | null;
  envVars?: unknown;
  updatedAt: Date;
}) {
  const sourceDir = path.join(process.cwd(), 'storage', 'projects', project.id, 'source');
  const [recentDeployments, workspaceExists, locked] = await Promise.all([
    prisma.deployment.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: { id: true, status: true, source: true, logs: true, createdAt: true },
    }),
    fs.pathExists(sourceDir),
    redis.exists(`deploy-lock:${project.id}`).catch(() => 0),
  ]);

  let workspaceFiles: string[] = [];
  if (workspaceExists) {
    workspaceFiles = await fs.readdir(sourceDir).catch(() => []);
  }

  let containerState: {
    running: boolean;
    status: string;
    oomKilled: boolean;
    exitCode: number | null;
    restartCount: number;
  } | null = null;

  let virtualHost: string | null = null;
  let virtualPort: string | null = null;
  let attachedToProxyNetwork: boolean | null = null;
  let proxyIp: string | null = null;
  let publicPorts: number[] = [];
  let loopbackPorts: number[] = [];

  const domain = process.env.DOMAIN || 'code-host.online';
  const expectedHost = `${project.name.toLowerCase()}.${domain}`;
  const liveUrl = project.customDomain
    ? `https://${project.customDomain}`
    : `https://${expectedHost}`;

  try {
    const container = docker.getContainer(project.containerId || `codehost-run-${project.id}`);
    const info = await container.inspect().catch(() => null);
    if (info && info.Config?.Labels?.['codehost.project.id'] === project.id) {
      containerState = {
        running: Boolean(info.State?.Running),
        status: info.State?.Status || 'unknown',
        oomKilled: Boolean(info.State?.OOMKilled),
        exitCode: typeof info.State?.ExitCode === 'number' ? info.State.ExitCode : null,
        restartCount: Number(info.RestartCount || 0),
      };

      const envMap = new Map<string, string>();
      for (const entry of info.Config?.Env || []) {
        const idx = entry.indexOf('=');
        if (idx > 0) envMap.set(entry.slice(0, idx), entry.slice(idx + 1));
      }
      virtualHost = envMap.get('VIRTUAL_HOST') || null;
      virtualPort = envMap.get('VIRTUAL_PORT') || null;

      const proxyNet = info.NetworkSettings?.Networks?.['proxy'];
      attachedToProxyNetwork = Boolean(proxyNet);
      proxyIp = proxyNet?.IPAddress || null;

      if (containerState.running) {
        const sockets = await RunnerService.probeContainerSockets(container);
        publicPorts = sockets.publicPorts;
        loopbackPorts = sockets.loopbackPorts;
      }
    }
  } catch {
    containerState = null;
  }

  let directUpstreamCheck: UpstreamHttpProbeResult = { checked: false, reachable: false };
  let liveEdgeCheck: UpstreamHttpProbeResult = { checked: false, reachable: false };
  if (process.env.NODE_ENV !== 'test' && containerState?.running) {
    const probePort = virtualPort || (publicPorts[0] ? String(publicPorts[0]) : null);
    const probes: Promise<void>[] = [];
    if (proxyIp && probePort) {
      probes.push(
        probeHttpEndpoint(`http://${proxyIp}:${probePort}/`, 2500).then((res) => {
          directUpstreamCheck = res;
        })
      );
    }
    probes.push(
      probeHttpEndpoint(liveUrl, 3500).then((res) => {
        liveEdgeCheck = res;
      })
    );
    await Promise.all(probes);
  }

  const tierKey = RESOURCE_TIERS[project.tier] ? project.tier : 'free';
  const tierConfig = RESOURCE_TIERS[tierKey];
  const envKeys = Object.keys((project.envVars as Record<string, string>) || {});

  const issues: DiagnosticIssue[] = [];

  if (locked === 1) {
    issues.push({
      severity: 'info',
      code: 'BUILD_IN_PROGRESS',
      message: 'A deployment build lock is currently active for this project.',
      fix: 'Wait for the current build to finish and inspect progress with `get_project_logs`.',
    });
  }

  if (!project.repoUrl && workspaceFiles.length === 0) {
    issues.push({
      severity: 'warning',
      code: 'NO_SOURCE_ATTACHED',
      message: 'Neither a GitHub repository nor workspace files are present yet.',
      fix: 'Upload code via `write_project_files` + `deploy_files`, or attach a repo with `deploy_github`.',
      docUrl: `${getAppBaseUrl()}/docs#how-to-deploy`,
    });
  }

  const latestDeploy = recentDeployments[0];
  const latestLogs = (latestDeploy?.logs || '').toLowerCase();

  if (containerState?.oomKilled || latestLogs.includes('out of memory') || latestLogs.includes('exit code 137') || latestLogs.includes('sigkill')) {
    issues.push({
      severity: 'error',
      code: 'MEMORY_LIMIT_OOM',
      message: `Container or build hit the ${Math.round(tierConfig.memory / (1024 * 1024))} MB (${tierConfig.label}) memory ceiling (OOMKilled).`,
      fix:
        tierKey === 'free'
          ? 'Reduce build/runtime memory or upgrade this project to Basic (256 MB runtime, 2 GB build sandbox, 50 cr/mo) or Pro (512 MB runtime, 150 cr/mo).'
          : 'Optimize memory footprint or step up to the next compute tier via `update_project_config`.',
      docUrl: `${getAppBaseUrl()}/docs#troubleshooting`,
      recommendedTier: tierKey === 'free' ? 'basic' : 'pro',
    });
  } else if (containerState && !containerState.running && containerState.exitCode !== null && containerState.exitCode !== 0) {
    issues.push({
      severity: 'error',
      code: 'CONTAINER_EXITED',
      message: `Runtime container exited with code ${containerState.exitCode} (restarts: ${containerState.restartCount}).`,
      fix: 'Call `get_project_logs` to inspect startup stderr. Ensure the server binds to `0.0.0.0:$PORT` and required `envVars` are configured.',
      docUrl: `${getAppBaseUrl()}/docs#project-requirements`,
    });
  }

  if (latestDeploy?.status === 'failed' && !issues.some((i) => i.code === 'MEMORY_LIMIT_OOM')) {
    issues.push({
      severity: 'error',
      code: 'LATEST_DEPLOY_FAILED',
      message: 'The latest deployment did not complete cleanly.',
      fix: 'Inspect `latestDeployment.logs` via `get_project_logs`, check `buildCommand`/`startCommand`, and redeploy after fixing.',
      docUrl: `${getAppBaseUrl()}/docs#troubleshooting`,
    });
  }

  if (project.customDomain && tierKey === 'free') {
    issues.push({
      severity: 'warning',
      code: 'CUSTOM_DOMAIN_REQUIRES_PAID_TIER',
      message: 'Custom domains require Basic, Pro, or Business tier.',
      fix: 'Upgrade to Basic (`50 credits/month`) to route traffic and automated TLS on custom domains.',
      docUrl: `${getAppBaseUrl()}/docs#custom-domains`,
      recommendedTier: 'basic',
    });
  }

  const ageDays = (Date.now() - new Date(project.updatedAt).getTime()) / (24 * 60 * 60 * 1000);
  const daysRemaining = tierKey === 'free' ? Math.max(0, Number((DEFAULT_FREE_EXPIRY_DAYS - ageDays).toFixed(1))) : null;
  if (tierKey === 'free' && project.status === 'running' && daysRemaining !== null && daysRemaining <= 2) {
    issues.push({
      severity: 'warning',
      code: 'FREE_TIER_RENEWAL_SOON',
      message: `Free-tier 7-day cycle has ~${daysRemaining} day(s) remaining before automatic pause.`,
      fix: `Call \`control_project\` with \`action: "renew"\` to reset the 7-day uptime clock at no cost.`,
      docUrl: `${getAppBaseUrl()}/docs#scale-to-zero`,
    });
  }

  if (containerState?.running) {
    issues.push(
      ...evaluateProxyRoutingDiagnostics({
        expectedHost,
        liveUrl,
        containerRunning: true,
        attachedToProxyNetwork,
        virtualHost,
        virtualPort,
        publicPorts,
        loopbackPorts,
        directUpstreamCheck,
        liveEdgeCheck,
      })
    );
  }

  const pricing = getAuthoritativePricingCatalog();
  const nextTier =
    tierKey === 'free'
      ? pricing.tiers.find((t) => t.id === 'basic')
      : tierKey === 'basic'
        ? pricing.tiers.find((t) => t.id === 'pro')
        : undefined;

  return {
    project: {
      id: project.id,
      name: project.name,
      status: project.status,
      tier: tierKey,
      liveUrl,
      customDomain: project.customDomain || null,
      repoUrl: project.repoUrl || null,
      repoBranch: project.repoBranch || null,
      repoSubdir: project.repoSubdir || null,
      buildCommand: project.buildCommand || '(auto-detected)',
      startCommand: project.startCommand || '(auto-detected)',
      hasDockerfileOverride: Boolean(project.dockerfileOverride?.trim()),
      envVarCount: envKeys.length,
      envVarKeys: envKeys,
    },
    readiness: {
      workspaceFileCount: workspaceFiles.length,
      workspaceTopLevelEntries: workspaceFiles.slice(0, 20),
      hasGithubRepo: Boolean(project.repoUrl),
      buildLocked: locked === 1,
      daysRemainingInFreeCycle: daysRemaining,
    },
    container: containerState,
    routing: containerState
      ? {
          virtualHost,
          virtualPort,
          attachedToProxyNetwork,
          proxyIp,
          listeningPorts: publicPorts,
          loopbackOnlyPorts: loopbackPorts,
          directUpstreamCheck,
          liveEdgeCheck,
        }
      : null,
    recentDeployments: recentDeployments.map((d) => ({
      id: d.id,
      status: d.status,
      source: d.source,
      createdAt: d.createdAt,
      logTail: d.logs ? d.logs.slice(-1200) : null,
    })),
    healthy: issues.filter((i) => i.severity === 'error').length === 0 && project.status === 'running',
    issues,
    relevantUpgradeOption: issues.some((i) => Boolean(i.recommendedTier)) ? nextTier : null,
    links: {
      console: resolveNavigationLink('project_console', { projectId: project.id }),
      settings: resolveNavigationLink('project_settings', { projectId: project.id }),
      domains: resolveNavigationLink('project_domains', { projectId: project.id }),
      history: resolveNavigationLink('project_logs', { projectId: project.id }),
    },
  };
}
