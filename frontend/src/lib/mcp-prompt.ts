import { API_URL, fetchApi } from '@/lib/api';

export type McpClientId = 'antigravity' | 'cursor' | 'claude' | 'windsurf';
export type McpPromptGoal = 'deploy_workspace' | 'deploy_github' | 'troubleshoot' | 'explore';

export interface McpPromptConfig {
  client: McpClientId;
  goal: McpPromptGoal;
  projectId?: string;
  projectName?: string;
  githubUrl?: string;
  githubBranch?: string;
  stackHint?: string;
  createdAt?: number;
}

export const MCP_CLIENT_META: Record<
  McpClientId,
  { id: McpClientId; label: string; configPath: string; hint: string }
> = {
  antigravity: {
    id: 'antigravity',
    label: 'Antigravity',
    configPath: '~/.gemini/antigravity/mcp_config.json',
    hint: 'Paste into your Antigravity agent chat, or add to ~/.gemini/antigravity/mcp_config.json.',
  },
  cursor: {
    id: 'cursor',
    label: 'Cursor',
    configPath: '~/.cursor/mcp.json (or .cursor/mcp.json)',
    hint: 'Paste into Cursor Composer/Agent, or save the JSON snippet in ~/.cursor/mcp.json.',
  },
  claude: {
    id: 'claude',
    label: 'Claude Code',
    configPath: '.mcp.json (or claude mcp add)',
    hint: 'Run the CLI setup command or paste the prompt directly into Claude Code / Desktop.',
  },
  windsurf: {
    id: 'windsurf',
    label: 'Windsurf',
    configPath: '~/.codeium/windsurf/mcp_config.json',
    hint: 'Paste into Windsurf Cascade or save the server entry in ~/.codeium/windsurf/mcp_config.json.',
  },
};

export const MCP_GOAL_META: Record<
  McpPromptGoal,
  { id: McpPromptGoal; label: string; shortDesc: string }
> = {
  deploy_workspace: {
    id: 'deploy_workspace',
    label: 'Deploy Local App',
    shortDesc: 'Upload workspace files & launch live URL',
  },
  deploy_github: {
    id: 'deploy_github',
    label: 'Deploy GitHub Repo',
    shortDesc: 'Clone & deploy a public GitHub repository',
  },
  troubleshoot: {
    id: 'troubleshoot',
    label: 'Inspect & Fix',
    shortDesc: 'Run diagnostics, read logs & fix errors',
  },
  explore: {
    id: 'explore',
    label: 'Connect & Manage',
    shortDesc: 'Connect MCP to inspect account, docs & projects',
  },
};

const PENDING_PROMPT_STORAGE_KEY = 'codehost_pending_mcp_prompt';
const PENDING_TTL_MS = 60 * 60 * 1000; // 1 hour

export function getMcpEndpointUrl(): string {
  return `${API_URL.replace(/\/$/, '')}/mcp`;
}

export function savePendingPromptConfig(config: McpPromptConfig): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      PENDING_PROMPT_STORAGE_KEY,
      JSON.stringify({ ...config, createdAt: Date.now() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function readPendingPromptConfig(): McpPromptConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(PENDING_PROMPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as McpPromptConfig;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.createdAt && Date.now() - parsed.createdAt > PENDING_TTL_MS) {
      sessionStorage.removeItem(PENDING_PROMPT_STORAGE_KEY);
      return null;
    }
    return {
      client: parsed.client && MCP_CLIENT_META[parsed.client] ? parsed.client : 'antigravity',
      goal: parsed.goal && MCP_GOAL_META[parsed.goal] ? parsed.goal : 'deploy_workspace',
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : undefined,
      projectName: typeof parsed.projectName === 'string' ? parsed.projectName : undefined,
      githubUrl: typeof parsed.githubUrl === 'string' ? parsed.githubUrl : undefined,
      githubBranch: typeof parsed.githubBranch === 'string' ? parsed.githubBranch : undefined,
      stackHint: typeof parsed.stackHint === 'string' ? parsed.stackHint : undefined,
    };
  } catch {
    return null;
  }
}

export function clearPendingPromptConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(PENDING_PROMPT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function mintOrReuseMcpToken(
  existingToken?: string | null,
  forceRefresh = false
): Promise<string | null> {
  if (existingToken && !forceRefresh) return existingToken;

  try {
    const res = await fetchApi('/auth/mcp-token', { method: 'POST' });
    if (res?.token && typeof res.token === 'string') {
      return res.token;
    }
  } catch {
    // Fall back to active JWT access token if /auth/mcp-token is unavailable
  }

  if (typeof window !== 'undefined') {
    const sessionToken = localStorage.getItem('token');
    if (sessionToken) return sessionToken;
  }
  return null;
}

export function buildMcpServerConfigJson(token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        codehost: {
          url: getMcpEndpointUrl(),
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2
  );
}

export function buildPersonalizedAgentPrompt(
  token: string,
  config: McpPromptConfig,
  userContext?: { username?: string | null; email?: string | null; tier?: string | null }
): string {
  const endpoint = getMcpEndpointUrl();
  const clientMeta = MCP_CLIENT_META[config.client] || MCP_CLIENT_META.antigravity;
  const configBlock = buildMcpServerConfigJson(token);

  const cleanProjName = config.projectName?.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || '';
  const cleanProjId = config.projectId?.trim() || '';
  const cleanGithubUrl = config.githubUrl?.trim() || '';
  const cleanBranch = config.githubBranch?.trim() || 'main';
  const cleanStack = config.stackHint?.trim() || '';

  const accountLine = userContext?.username
    ? `Target Account: ${userContext.username}${userContext.tier ? ` (${userContext.tier} tier)` : ''}`
    : null;

  const clientSpecificLine =
    config.client === 'claude'
      ? `CLI Quick Add: claude mcp add --transport http codehost ${endpoint} --header "Authorization: Bearer ${token}"`
      : `Config Path (${clientMeta.label}): ${clientMeta.configPath}`;

  const taskHeader = (() => {
    if (config.goal === 'deploy_github') {
      return cleanGithubUrl
        ? `Connect CodeHost MCP (for ${clientMeta.label}) and deploy GitHub repo ${cleanGithubUrl} (branch: ${cleanBranch}).`
        : `Connect CodeHost MCP (for ${clientMeta.label}) and deploy my GitHub repository to CodeHost.`;
    }
    if (config.goal === 'troubleshoot') {
      return cleanProjName && cleanProjId
        ? `Connect CodeHost MCP and diagnose & fix my project "${cleanProjName}" (projectId: "${cleanProjId}").`
        : 'Connect CodeHost MCP, inspect my CodeHost projects, and diagnose/fix any deployment errors.';
    }
    if (config.goal === 'explore') {
      return 'Connect CodeHost MCP to manage my CodeHost account, deployments, logs, docs, and plan status.';
    }
    if (cleanProjId && cleanProjName) {
      return `Connect CodeHost MCP and deploy this workspace to my CodeHost project "${cleanProjName}" (projectId: "${cleanProjId}").`;
    }
    if (cleanProjName) {
      return `Connect CodeHost MCP and deploy this${cleanStack ? ` ${cleanStack}` : ''} workspace to CodeHost under subdomain "${cleanProjName}".`;
    }
    return `Connect CodeHost MCP and deploy this${cleanStack ? ` ${cleanStack}` : ''} workspace to CodeHost.`;
  })();

  const goalSteps: string[] = [];
  goalSteps.push(
    '   - First call `get_account_context` to inspect my verified status, tier quotas, active projects, and milestones (or `list_projects`).'
  );

  if (config.goal === 'deploy_github') {
    if (cleanProjId) {
      goalSteps.push(
        `   - Call \`deploy_github\` on \`projectId: "${cleanProjId}"\`${cleanGithubUrl ? ` with \`repoUrl: "${cleanGithubUrl}"\`, \`branch: "${cleanBranch}"\`` : ''}.`
      );
    } else {
      goalSteps.push(
        `   - Pick an existing project or create one with \`create_project\` (${cleanProjName ? `\`name: "${cleanProjName}"\`` : 'unique lowercase slug'}, \`tier: "free"\`), then call \`deploy_github\`${cleanGithubUrl ? ` with \`repoUrl: "${cleanGithubUrl}"\` (branch \`${cleanBranch}\`)` : ''}.`
      );
    }
    goalSteps.push(
      '   - Monitor startup with `get_project_logs` (or `diagnose_project` on failure) and return the live HTTPS URL + any unlocked milestones.'
    );
  } else if (config.goal === 'troubleshoot') {
    if (cleanProjId) {
      goalSteps.push(
        `   - Call \`diagnose_project\` and \`get_project_logs\` for \`projectId: "${cleanProjId}"\`.`
      );
    } else {
      goalSteps.push(
        '   - Select the target project from `list_projects` and run `diagnose_project` + `get_project_logs`.'
      );
    }
    goalSteps.push(
      '   - Use `search_docs` for official troubleshooting steps, update configuration via `update_project_config` if needed (after my confirmation for any paid plan changes), and redeploy cleanly.'
    );
  } else if (config.goal === 'explore') {
    goalSteps.push(
      '   - Summarize my active servers, renewal windows, verified milestones, and certificate status using live MCP responses (use `search_docs`, `get_pricing_and_plans`, and `navigate_platform` for accurate links and answers).'
    );
  } else {
    if (cleanProjId && cleanProjName) {
      goalSteps.push(
        `   - Call \`write_project_files\` with \`projectId: "${cleanProjId}"\` (skip node_modules, .git, .next, dist, build, __pycache__, and .env files).`
      );
      goalSteps.push(`   - Call \`deploy_files\` with \`projectId: "${cleanProjId}"\` and monitor \`get_project_logs\`.`);
      goalSteps.push(`   - Share the live URL: https://${cleanProjName}.code-host.online`);
    } else {
      goalSteps.push(
        `   - Pick an existing project or call \`create_project\` (${cleanProjName ? `\`name: "${cleanProjName}"\`` : 'unique lowercase slug'}, \`tier: "free"\`).`
      );
      goalSteps.push(
        '   - Upload project files via `write_project_files` (skip node_modules, .git, .next, dist, build, __pycache__, and .env files) and run `deploy_files`.'
      );
      goalSteps.push(
        '   - Check startup via `get_project_logs` (run `diagnose_project` or `search_docs` if anything fails) and share the live HTTPS URL & unlocked milestones.'
      );
    }
  }

  return [
    taskHeader,
    ...(accountLine ? [accountLine] : []),
    '',
    '1. Connect CodeHost MCP (skip if `codehost` MCP tools are already connected):',
    `   - Streamable HTTP URL: ${endpoint}`,
    `   - ${clientSpecificLine}`,
    '',
    '```json',
    configBlock,
    '```',
    '   Security: Keep this Bearer token private and never commit it to Git.',
    '',
    '2. Execute via CodeHost MCP Tools:',
    ...goalSteps,
  ].join('\n');
}
