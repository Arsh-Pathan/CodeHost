import { API_URL, fetchApi } from '@/lib/api';

export type McpClientId = 'antigravity' | 'cursor' | 'claude' | 'windsurf';
export type McpPromptGoal = 'deploy_workspace' | 'deploy_github' | 'troubleshoot' | 'explore';

export interface McpPromptConfig {
  client: McpClientId;
  goal?: McpPromptGoal;
  projectId?: string;
  projectName?: string;
  githubUrl?: string;
  createdAt?: number;
}

export const MCP_CLIENT_META: Record<
  McpClientId,
  { id: McpClientId; label: string; globalTarget: string }
> = {
  antigravity: {
    id: 'antigravity',
    label: 'Antigravity',
    globalTarget: '~/.gemini/antigravity/mcp_config.json',
  },
  cursor: {
    id: 'cursor',
    label: 'Cursor',
    globalTarget: '~/.cursor/mcp.json',
  },
  claude: {
    id: 'claude',
    label: 'Claude Code',
    globalTarget: 'claude mcp add --scope user (or ~/.claude.json)',
  },
  windsurf: {
    id: 'windsurf',
    label: 'Windsurf',
    globalTarget: '~/.codeium/windsurf/mcp_config.json',
  },
};

const PENDING_PROMPT_STORAGE_KEY = 'codehost_pending_mcp_prompt';
const PENDING_TTL_MS = 60 * 60 * 1000;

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
    // ignore storage errors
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
      goal: parsed.goal,
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : undefined,
      projectName: typeof parsed.projectName === 'string' ? parsed.projectName : undefined,
      githubUrl: typeof parsed.githubUrl === 'string' ? parsed.githubUrl : undefined,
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
    // Fall back to active JWT if needed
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

/**
 * Generates a short, human-friendly prompt asking the AI coding agent
 * to install CodeHost MCP globally (not per-project) and help deploy/manage apps.
 */
export function buildPersonalizedAgentPrompt(
  token: string,
  config: McpPromptConfig,
  userContext?: { username?: string | null; email?: string | null; tier?: string | null }
): string {
  const endpoint = getMcpEndpointUrl();
  const clientMeta = MCP_CLIENT_META[config.client] || MCP_CLIENT_META.antigravity;
  const configBlock = buildMcpServerConfigJson(token);

  const installNote =
    config.client === 'claude'
      ? `Run: claude mcp add --scope user --transport http codehost ${endpoint} --header "Authorization: Bearer ${token}" (or save in my global MCP config)`
      : `Add "codehost" globally in ${clientMeta.globalTarget} (not inside this project folder, so it works across all my projects)`;

  const projectLine =
    config.projectId && config.projectName
      ? `Then deploy this project to "${config.projectName}" (projectId: "${config.projectId}") using CodeHost MCP tools and share the live URL.`
      : 'Once connected, use the CodeHost MCP tools to help me deploy this project (or manage my apps) and share the live URL.';

  const accountLine = userContext?.username
    ? `Account: ${userContext.username}`
    : null;

  return [
    'Please install and connect the CodeHost MCP server globally so I can use it across all my projects.',
    ...(accountLine ? [accountLine] : []),
    '',
    installNote + ':',
    '',
    '```json',
    configBlock,
    '```',
    '',
    projectLine,
  ].join('\n');
}
