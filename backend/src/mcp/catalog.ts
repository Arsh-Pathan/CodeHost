import {
  env,
  RESOURCE_TIERS,
  CREDIT_PACKAGES,
  CREDIT_PRICE_INR,
  CREDIT_PRICE_USD,
} from '@codehost/config';

export function getAppBaseUrl(): string {
  const base = (env.APP_URL || 'https://code-host.online').trim().replace(/\/$/, '');
  return base || 'https://code-host.online';
}

export function getApiBaseUrl(): string {
  const base = (env.API_URL || 'https://api.code-host.online').trim().replace(/\/$/, '');
  return base || 'https://api.code-host.online';
}

export interface TierSummary {
  id: string;
  label: string;
  memoryMb: number;
  cpus: number;
  storageGb: number;
  creditsPerMonth: number;
  priceInrPerMonth: number;
  priceUsdPerMonth: number;
  maxProjects: number;
  uptimePolicy: string;
  customDomains: boolean;
  dailyBuildLimit: string;
  buildSandbox: string;
}

export function getAuthoritativePricingCatalog() {
  const tiers: TierSummary[] = Object.entries(RESOURCE_TIERS).map(([id, cfg]) => {
    const isFree = id === 'free';
    return {
      id,
      label: cfg.label,
      memoryMb: Math.round(cfg.memory / (1024 * 1024)),
      cpus: cfg.cpus,
      storageGb: Math.round(cfg.storage / (1024 * 1024 * 1024)),
      creditsPerMonth: cfg.creditsPerMonth,
      priceInrPerMonth: Number((cfg.creditsPerMonth * CREDIT_PRICE_INR).toFixed(2)),
      priceUsdPerMonth: Number((cfg.creditsPerMonth * CREDIT_PRICE_USD).toFixed(2)),
      maxProjects: cfg.maxProjects,
      uptimePolicy: isFree ? '7-day renewable uptime cycle (email reminder 24h before pause)' : '24/7 Always-On',
      customDomains: !isFree,
      dailyBuildLimit: isFree ? '10 builds/day' : 'Unlimited',
      buildSandbox: isFree ? '512 MB RAM, 3 min timeout' : '2 GB RAM, 10 min timeout',
    };
  });

  return {
    currency: 'INR',
    creditRate: {
      creditPriceInr: CREDIT_PRICE_INR,
      creditPriceUsd: CREDIT_PRICE_USD,
      explanation: `1 credit = INR ${CREDIT_PRICE_INR.toFixed(2)} ($${CREDIT_PRICE_USD.toFixed(2)})`,
    },
    tiers,
    creditPackages: CREDIT_PACKAGES,
    addOns: {
      extraProjectSlot: {
        costCredits: 25,
        costInr: Number((25 * CREDIT_PRICE_INR).toFixed(2)),
        description: 'Permanently increase your serverLimit by +1 project slot.',
      },
      weekendHackathonPass: {
        priceInr: 49,
        durationHours: 72,
        tierGranted: 'pro',
        bonusCredits: 50,
        maxProjectsDuringPass: RESOURCE_TIERS.pro.maxProjects,
        description: '72 hours of Pro compute (512 MB RAM, 2.0 vCPU, up to 5 projects, always-on, priority queue) + 50 bonus credits.',
      },
    },
    minimumCustomTopUpCredits: 10,
    minimumCustomTopUpInr: Math.round(10 * CREDIT_PRICE_INR),
    links: {
      pricingPage: `${getAppBaseUrl()}/#pricing`,
      billingPage: `${getAppBaseUrl()}/dashboard/billing`,
      hackathonCheckout: `${getAppBaseUrl()}/dashboard/billing?hackathon=true`,
      pricingDocs: `${getAppBaseUrl()}/docs#billing-pricing`,
      limitsDocs: `${getAppBaseUrl()}/docs#limits`,
    },
  };
}

export interface DocSection {
  id: string;
  title: string;
  category: 'Getting Started' | 'Platform Features' | 'Reference' | 'Billing & Help';
  keywords: string[];
  summary: string;
  details: string[];
  examples?: string[];
}

export const DOCS_SECTIONS: DocSection[] = [
  {
    id: 'what-is-codehost',
    title: 'What is CodeHost?',
    category: 'Getting Started',
    keywords: ['overview', 'paas', 'platform', 'docker', 'reverse proxy', 'subdomain', 'intro'],
    summary: 'Minimalist cloud PaaS for students and developers supporting ZIP upload, GitHub push, and direct AI MCP deployment with automated HTTPS.',
    details: [
      'CodeHost auto-detects project runtimes across 20+ stacks, builds isolated Docker containers with resource cgroups, and routes traffic over automated Let\'s Encrypt HTTPS subdomains (`https://<name>.code-host.online`).',
      'No SSH, terminal provisioning, or manual Nginx configuration is required.',
    ],
  },
  {
    id: 'getting-started',
    title: 'Getting Started & Quick Start',
    category: 'Getting Started',
    keywords: ['start', 'signup', 'verify', 'email', 'create project', 'first deploy', 'onboarding'],
    summary: 'Sign up, verify email (automatic for Google/GitHub OAuth), pick a 3-50 char project slug, and deploy code.',
    details: [
      '1. Create an account at /signup with email/password or Google/GitHub OAuth.',
      '2. Verify your email address (required before creating cloud projects).',
      '3. Pick a unique lowercase project slug (3-50 chars, letters/numbers/hyphens).',
      '4. Deploy via GitHub repo URL, `.zip` upload (max 50 MB), or connected AI coding agent via MCP.',
    ],
  },
  {
    id: 'authentication',
    title: 'Authentication & Verification',
    category: 'Getting Started',
    keywords: ['login', 'oauth', 'google', 'github', 'jwt', 'token', 'password', 'reset', 'verification'],
    summary: 'Supports email/password, Google OAuth, GitHub OAuth, 90-day MCP tokens, and password reset.',
    details: [
      'Email registrations require clicking the inbox verification link before creating projects or logging in via MCP.',
      'Google and GitHub OAuth accounts are verified automatically.',
      '90-day scoped MCP Bearer tokens can be minted from `/dashboard/profile` or any project Deploy -> AI / MCP panel.',
    ],
  },
  {
    id: 'how-to-deploy',
    title: 'How to Deploy (GitHub, ZIP, or AI / MCP)',
    category: 'Getting Started',
    keywords: ['deploy', 'zip', 'github', 'upload', 'build', 'branch', 'subdir', 'monorepo'],
    summary: 'Three zero-DevOps deployment methods: public GitHub repository, ZIP archive (<= 50 MB), or AI MCP (`write_project_files` + `deploy_files`).',
    details: [
      'GitHub deployments accept public HTTPS repo URLs, optional branch (default `main`), and optional `subdir` for monorepos.',
      'ZIP uploads support up to 50 MB and strip nested build artifacts (`node_modules`, `.git`, `.next`, `.env`).',
      'MCP deployments can either deploy a GitHub repo (`deploy_github`) or write files directly (`write_project_files`) and launch (`deploy_files`).',
    ],
  },
  {
    id: 'starter-templates',
    title: 'Starter Templates',
    category: 'Platform Features',
    keywords: ['template', 'starter', 'boilerplate', 'nextjs', 'fastapi', 'express'],
    summary: 'Pre-configured project creation wizard at /dashboard/new supporting instant zero-config builds.',
    details: [
      'Use `/dashboard/new` or `create_project` over MCP to provision a workspace and deploy any supported runtime immediately.',
    ],
  },
  {
    id: 'managed-databases',
    title: 'Managed Databases & Environment Connections',
    category: 'Platform Features',
    keywords: ['database', 'postgres', 'postgresql', 'redis', 'db', 'sql', 'connection string', 'env'],
    summary: 'Connect external or platform database credentials cleanly via project environment variables (`DATABASE_URL`, `REDIS_URL`).',
    details: [
      'Store connection strings and API secrets in Project Settings -> Environment Variables rather than committing `.env` files to source.',
    ],
  },
  {
    id: 'scale-to-zero',
    title: 'Free Tier 7-Day Renewal & Uptime Policy',
    category: 'Platform Features',
    keywords: ['sleep', 'pause', 'hibernate', '7-day', 'renew', 'renewal', 'uptime', 'always-on', 'free tier'],
    summary: 'Free servers run for 7-day renewable cycles with a 24h warning email before pausing; paid tiers run 24/7 uninterrupted.',
    details: [
      'Free tier servers receive an advance renewal email ~24 hours before the 7-day window closes.',
      'Renew any free project from the dashboard or via MCP `control_project` (`action: "renew"`).',
      'Paid plans (`basic`, `pro`, `business`) and active Hackathon Passes run 24/7 without renewal pauses.',
    ],
  },
  {
    id: 'custom-domains',
    title: 'Custom Domains & Automated SSL',
    category: 'Platform Features',
    keywords: ['domain', 'cname', 'dns', 'ssl', 'tls', 'https', 'certificate', 'apex', 'subdomain'],
    summary: 'Attach your own domain with automated Let\'s Encrypt TLS on any paid plan (Basic, Pro, or Business).',
    details: [
      'Custom domains require a paid project tier (`basic`, `pro`, or `business`); `free` projects use `<project>.code-host.online`.',
      'Point an A record to your CodeHost server IP or a CNAME record to `code-host.online`, then set `customDomain` in Project Network tab or via MCP `update_project_config`.',
    ],
  },
  {
    id: 'supported-technologies',
    title: 'Supported Languages & Frameworks',
    category: 'Reference',
    keywords: ['nextjs', 'react', 'vite', 'node', 'express', 'bun', 'deno', 'python', 'fastapi', 'django', 'flask', 'go', 'rust', 'java', 'dotnet', 'php', 'ruby', 'static', 'html', 'dockerfile'],
    summary: 'Auto-detects Next.js, Node/Express, Bun, Vite/React SPAs, Python (FastAPI/Django/Flask), Go, Rust, Java, .NET, PHP, Ruby, Static HTML, and custom Dockerfiles.',
    details: [
      'If a project includes its own non-autogenerated `Dockerfile`, CodeHost builds with your `Dockerfile` directly.',
      'Static HTML & PHP projects automatically omit `.env` / build files from the served webroot.',
    ],
  },
  {
    id: 'project-requirements',
    title: 'Application Port & Build Requirements',
    category: 'Reference',
    keywords: ['port', '0.0.0.0', 'localhost', 'listen', 'binding', 'start command', 'build command', 'health', '502', 'bad gateway'],
    summary: 'Web apps must bind to `0.0.0.0` (not `127.0.0.1` / `localhost`) and respect `process.env.PORT` or the port exposed in Dockerfile.',
    details: [
      'Most 502 Bad Gateway errors occur when an app binds strictly to `127.0.0.1` inside the container instead of `0.0.0.0`.',
      'Read `process.env.PORT || 3000` (Node/Next) or `--host 0.0.0.0 --port ${PORT:-8000}` (Python/FastAPI/Uvicorn).',
      'Never commit secrets in `.env`; set secrets via Project Settings (`update_project_config` envVars).',
    ],
    examples: [
      'uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}',
      'app.listen(process.env.PORT || 3000, "0.0.0.0")',
    ],
  },
  {
    id: 'custom-configuration',
    title: 'Build Commands, Start Commands & Environment Variables',
    category: 'Reference',
    keywords: ['env', 'envvars', 'buildcommand', 'startcommand', 'config', 'settings', 'dockerfileoverride'],
    summary: 'Override detected build/start commands and inject encrypted runtime environment variables without touching Dockerfiles.',
    details: [
      'Reserved proxy/TLS env keys (`VIRTUAL_HOST`, `LETSENCRYPT_HOST`, etc.) are automatically stripped for security.',
      'Updating `envVars` or commands via `update_project_config` takes effect on your next deploy/redeploy.',
    ],
  },
  {
    id: 'mcp-server',
    title: 'AI Agents & MCP Server Guide',
    category: 'Reference',
    keywords: ['mcp', 'ai', 'agent', 'claude', 'cursor', 'antigravity', 'windsurf', 'json-rpc', 'prompt', 'token'],
    summary: 'Streamable HTTP JSON-RPC 2.0 MCP endpoint (`https://api.code-host.online/mcp`) exposing project lifecycle, diagnostics, docs search, milestones, and pricing tools.',
    details: [
      'Supports Cursor, Claude Desktop/Code, Antigravity, and Windsurf using Streamable HTTP transport with `Authorization: Bearer <token>`.',
      'Exposed capabilities include tools, documentation resources (`codehost://docs/*`, `codehost://config/tiers`), and guided MCP prompts (`deploy_workspace`, `troubleshoot_deployment`, `choose_plan`).',
      'Generate or copy a personalized setup + deploy prompt from the Homepage (`/#mcp`), Profile (`/dashboard/profile`), or Project Deploy panel.',
    ],
    examples: [
      `{ "mcpServers": { "codehost": { "url": "${getApiBaseUrl()}/mcp", "headers": { "Authorization": "Bearer YOUR_TOKEN" } } } }`,
    ],
  },
  {
    id: 'billing-pricing',
    title: 'Billing, Credits & Compute Plans',
    category: 'Billing & Help',
    keywords: ['price', 'pricing', 'cost', 'credit', 'credits', 'inr', 'usd', 'razorpay', 'wallet', 'tier', 'basic', 'pro', 'business', 'slot', 'upgrade'],
    summary: 'Prepaid credit wallet (1 credit = INR 1.60 / $0.02) with zero auto-charge surprises. Free forever tier plus Basic (50 cr), Pro (150 cr), and Business (400 cr).',
    details: [
      'Free tier costs 0 credits forever (1 project, 128 MB RAM, 0.5 vCPU, 1 GB storage, 7-day renewable uptime).',
      'Paid plans unlock 24/7 always-on uptime, custom domains with TLS, unlimited daily builds, larger build sandboxes (2 GB RAM), and higher RAM/CPU/project quotas.',
      'Unlock an additional project slot permanently for 25 credits without upgrading your compute tier.',
    ],
  },
  {
    id: 'hackathon-pass',
    title: 'Weekend Hackathon Pass (72h Pro Access)',
    category: 'Billing & Help',
    keywords: ['hackathon', '72h', 'pass', 'pro', '49', 'weekend', 'student'],
    summary: 'One-time INR 49 pass unlocking 72 hours of Pro compute (up to 5 projects, 512 MB RAM, 2 vCPU) plus 50 bonus credits.',
    details: [
      'Purchase via `/dashboard/billing?hackathon=true` using Razorpay.',
      'Cannot be stacked while another active Pro/Business or Hackathon tier window is still active.',
    ],
  },
  {
    id: 'deployment-status',
    title: 'Deployment Lifecycle & Status Codes',
    category: 'Billing & Help',
    keywords: ['status', 'queued', 'building', 'running', 'failed', 'stopped', 'idle', 'logs'],
    summary: 'Deployments progress through queued -> building -> running (or failed), with atomic Redis locks preventing concurrent overlapping builds.',
    details: [
      'Use `get_project_logs` or `diagnose_project` over MCP to read Docker build logs, container stdout/stderr, and OOM/exit status.',
      'Successful deployments automatically qualify your verified account for the Certified Cloud Deployer certificate.',
    ],
  },
  {
    id: 'troubleshooting',
    title: 'Troubleshooting Common Build & Runtime Errors',
    category: 'Billing & Help',
    keywords: ['error', 'fail', 'failed', 'crash', 'oom', 'killed', 'timeout', 'port', '502', '500', 'pruned', 'image', 'next', 'python', 'module not found'],
    summary: 'Resolve 502 port binding mismatches, OOMKills (128MB free cap), build timeouts (3m free cap), missing dependencies, or pruned images.',
    details: [
      '502 Bad Gateway: Verify your app listens on `0.0.0.0` (not localhost) and uses `process.env.PORT` / exposed port.',
      'Container killed / exit 137 (OOM): Free tier allocates 128 MB RAM runtime & 512 MB build RAM. Heavy SSR builds (Next.js/Rust/Java) may need Basic (256 MB / 2 GB build) or Pro (512 MB / 2 GB build).',
      'Missing saved image on restart: Pruned container images can be rebuilt cleanly with `control_project` (`action: "redeploy"`).',
      'Missing files on deploy: Ensure `package.json` / `requirements.txt` / `Dockerfile` is at the workspace root (or configure `subdir` for GitHub monorepos).',
    ],
  },
  {
    id: 'limits',
    title: 'Limits, Quotas & Sandboxes',
    category: 'Billing & Help',
    keywords: ['limit', 'quota', 'ram', 'memory', 'cpu', 'storage', 'upload', '50mb', 'pids', 'builds'],
    summary: 'Exact RAM, CPU, storage, daily build, and 50 MB upload quotas across Free, Basic, Pro, and Business tiers.',
    details: [
      'All tiers enforce isolated container PID limits (`PidsLimit: 128`), cgroup memory/CPU caps, and 50 MB max ZIP archive uploads.',
      'Free builds cap at 10 deploys/day and 512 MB RAM (3 min timeout); paid plans get unlimited daily builds with 2 GB RAM (10 min timeout).',
    ],
  },
];

const QUERY_SYNONYMS: Record<string, string[]> = {
  price: ['pricing', 'credit', 'credits', 'tier', 'cost', 'plan', 'inr', 'usd'],
  cost: ['pricing', 'credit', 'tier', 'inr', 'usd'],
  upgrade: ['tier', 'basic', 'pro', 'business', 'billing', 'custom', 'slot'],
  crash: ['troubleshooting', 'oom', 'failed', 'error', 'logs', '502'],
  error: ['troubleshooting', 'failed', 'logs', 'port', '502', 'oom'],
  domain: ['custom-domains', 'cname', 'dns', 'ssl', 'tls'],
  ssl: ['custom-domains', 'tls', 'https', 'domain'],
  sleep: ['scale-to-zero', '7-day', 'renew', 'pause'],
  certificate: ['deployment-status', 'getting-started'],
  ai: ['mcp', 'agent', 'claude', 'cursor', 'antigravity'],
};

export function searchDocumentation(rawQuery: string, limit = 4) {
  const normalized = rawQuery.trim().toLowerCase();
  const baseUrl = getAppBaseUrl();
  const maxItems = Math.min(8, Math.max(1, limit));

  if (!normalized) {
    return DOCS_SECTIONS.slice(0, maxItems).map((s) => ({
      id: s.id,
      title: s.title,
      category: s.category,
      summary: s.summary,
      details: s.details,
      examples: s.examples || [],
      url: `${baseUrl}/docs#${s.id}`,
      score: 1,
    }));
  }

  const rawTokens = normalized.split(/[^a-z0-9_-]+/).filter((t) => t.length >= 2);
  const expandedTokens = new Set<string>(rawTokens);
  for (const token of rawTokens) {
    for (const syn of QUERY_SYNONYMS[token] || []) {
      expandedTokens.add(syn);
    }
  }

  const scored = DOCS_SECTIONS.map((section) => {
    let score = 0;
    const titleLower = section.title.toLowerCase();
    const summaryLower = section.summary.toLowerCase();
    const detailsJoined = section.details.join(' ').toLowerCase();
    const keywordJoined = section.keywords.join(' ').toLowerCase();

    if (titleLower.includes(normalized)) score += 12;
    if (summaryLower.includes(normalized)) score += 6;
    if (keywordJoined.includes(normalized)) score += 8;

    for (const token of expandedTokens) {
      if (section.keywords.some((k) => k === token || k.includes(token))) score += 5;
      if (titleLower.includes(token)) score += 4;
      if (summaryLower.includes(token)) score += 2;
      if (detailsJoined.includes(token)) score += 1.5;
    }

    return {
      section,
      score,
    };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems);

  return scored.map(({ section, score }) => ({
    id: section.id,
    title: section.title,
    category: section.category,
    summary: section.summary,
    details: section.details,
    examples: section.examples || [],
    url: `${baseUrl}/docs#${section.id}`,
    score,
  }));
}

export type NavigationIntent =
  | 'home'
  | 'features'
  | 'pricing'
  | 'docs'
  | 'mcp_docs'
  | 'mcp_setup'
  | 'troubleshooting'
  | 'login'
  | 'signup'
  | 'dashboard'
  | 'new_project'
  | 'billing'
  | 'topup'
  | 'hackathon'
  | 'profile'
  | 'referrals'
  | 'status'
  | 'uptime'
  | 'terms'
  | 'privacy'
  | 'project_console'
  | 'project_deploy'
  | 'project_files'
  | 'project_settings'
  | 'project_domains'
  | 'project_logs'
  | 'certificate';

export interface ResolvedNavigationLink {
  intent: string;
  label: string;
  path: string;
  url: string;
  requiresAuth: boolean;
  description: string;
}

export function resolveNavigationLink(
  intent: NavigationIntent,
  opts?: {
    projectId?: string;
    certificateId?: string;
    docAnchor?: string;
    docQuery?: string;
    topUpCredits?: number;
  }
): ResolvedNavigationLink | null {
  const baseUrl = getAppBaseUrl();
  const build = (
    label: string,
    relPath: string,
    requiresAuth: boolean,
    description: string
  ): ResolvedNavigationLink => ({
    intent,
    label,
    path: relPath,
    url: `${baseUrl}${relPath}`,
    requiresAuth,
    description,
  });

  switch (intent) {
    case 'home':
      return build('CodeHost Home', '/', false, 'Main CodeHost landing page.');
    case 'features':
      return build('Platform Features', '/#features', false, 'Overview of CodeHost platform capabilities.');
    case 'pricing':
      return build('Plans & Pricing', '/#pricing', false, 'Compare Free, Basic, Pro, Business tiers and credit rates.');
    case 'docs': {
      if (opts?.docAnchor && DOCS_SECTIONS.some((d) => d.id === opts.docAnchor)) {
        const sec = DOCS_SECTIONS.find((d) => d.id === opts.docAnchor)!;
        return build(`Docs: ${sec.title}`, `/docs#${sec.id}`, false, sec.summary);
      }
      if (opts?.docQuery?.trim()) {
        return build(
          'Search Documentation',
          `/docs?search=${encodeURIComponent(opts.docQuery.trim())}`,
          false,
          'Filtered CodeHost documentation search results.'
        );
      }
      return build('Documentation', '/docs', false, 'Complete CodeHost guides and technical reference.');
    }
    case 'mcp_docs':
      return build('AI Agents & MCP Docs', '/docs#mcp-server', false, 'MCP endpoint setup, tools, and JSON-RPC reference.');
    case 'mcp_setup':
      return build('AI Prompt & MCP Setup', '/dashboard/profile', true, 'Manage your MCP token and copy a ready-to-use AI prompt.');
    case 'troubleshooting':
      return build('Troubleshooting Docs', '/docs#troubleshooting', false, 'Solutions for common build, port binding, and runtime issues.');
    case 'login':
      return build('Sign In', '/login', false, 'Sign in to your CodeHost account.');
    case 'signup':
      return build('Create Account', '/signup', false, 'Create a free CodeHost account.');
    case 'dashboard':
      return build('Servers Dashboard', '/dashboard', true, 'Manage projects, container status, credits, and slots.');
    case 'new_project':
      return build('Create New Project', '/dashboard/new', true, 'Provision a new subdomain and compute tier.');
    case 'billing':
      return build('Billing & Credits', '/dashboard/billing', true, 'Manage prepaid credit balance, transactions, and invoices.');
    case 'topup': {
      const credits = opts?.topUpCredits && opts.topUpCredits >= 10 ? Math.round(opts.topUpCredits) : 100;
      return build(
        `Top Up ${credits} Credits`,
        `/dashboard/billing?credits=${credits}`,
        true,
        `Open Razorpay credit top-up checkout prefilled with ${credits} credits.`
      );
    }
    case 'hackathon':
      return build(
        'Weekend Hackathon Pass',
        '/dashboard/billing?hackathon=true',
        true,
        'Activate 72h Pro compute + 50 bonus credits for INR 49.'
      );
    case 'profile':
      return build('Account Settings & MCP', '/dashboard/profile', true, 'Manage profile, password, student certificate, and MCP token.');
    case 'referrals':
      return build('Referral Program', '/dashboard/referrals', true, 'Share your referral link and earn +50 credits per verified signup.');
    case 'status':
      return build('System Status', '/status', false, 'Live infrastructure health and incident status.');
    case 'uptime':
      return build('Uptime Monitor', '/uptime', false, 'Public availability history.');
    case 'terms':
      return build('Terms of Service', '/terms', false, 'Platform terms of service.');
    case 'privacy':
      return build('Privacy Policy', '/privacy', false, 'Platform privacy policy.');
    case 'project_console':
      if (!opts?.projectId) return null;
      return build('Project Console', `/dashboard/project/${opts.projectId}?tab=console`, true, 'Live container logs and deployment terminal.');
    case 'project_deploy':
      if (!opts?.projectId) return null;
      return build('Project AI / MCP Deploy', `/dashboard/project/${opts.projectId}?tab=console&deployMode=mcp`, true, 'Open project AI/MCP deployment panel.');
    case 'project_files':
      if (!opts?.projectId) return null;
      return build('Project Files', `/dashboard/project/${opts.projectId}?tab=files`, true, 'Inspect workspace source files.');
    case 'project_settings':
      if (!opts?.projectId) return null;
      return build('Project Settings & Env Vars', `/dashboard/project/${opts.projectId}?tab=settings`, true, 'Configure build/start commands, environment variables, and tier.');
    case 'project_domains':
      if (!opts?.projectId) return null;
      return build('Project Custom Domains', `/dashboard/project/${opts.projectId}?tab=network`, true, 'Attach or manage a custom domain and TLS routing.');
    case 'project_logs':
      if (!opts?.projectId) return null;
      return build('Deployment History & Logs', `/dashboard/project/${opts.projectId}?tab=history`, true, 'View past deployments and build outputs.');
    case 'certificate':
      if (!opts?.certificateId) return null;
      return build('Official Certificate', `/certificate/${opts.certificateId}`, false, 'Shareable Certified Cloud Deployer credential.');
    default:
      return null;
  }
}

export const TROUBLESHOOTING_GUIDE_TEXT = [
  '# CodeHost Deployment & Runtime Troubleshooting Guide',
  '',
  '## 1. 502 Bad Gateway / Container Exits Immediately',
  '- Ensure the HTTP server binds to `0.0.0.0` (NOT `127.0.0.1` or `localhost`).',
  '- Listen on `process.env.PORT` (or expose the exact port in Dockerfile).',
  '- FastAPI / Uvicorn example: `uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}`.',
  '',
  '## 2. Build Failed or OOMKilled (Exit 137)',
  '- Free tier build sandbox caps at 512 MB RAM and 3 minutes; runtime RAM caps at 128 MB.',
  '- Paid tiers (`basic`, `pro`, `business`) provide a 2 GB RAM / 10 min build sandbox and 256 MB - 1 GB runtime RAM.',
  '- Call `diagnose_project` over MCP to verify whether `OOMKilled` occurred before recommending an upgrade.',
  '',
  '## 3. Restart Fails With Pruned Image',
  '- Old stopped container images may be pruned during host cleanup.',
  '- Run `control_project` with `action: "redeploy"` to rebuild cleanly from saved workspace source or GitHub.',
  '',
  '## 4. Custom Domain Rejected on Free Tier',
  '- Custom domains + Let\'s Encrypt TLS require `basic` (50 credits/mo) or higher.',
  '- Free projects include an automated `https://<project>.code-host.online` subdomain.',
].join('\n');
