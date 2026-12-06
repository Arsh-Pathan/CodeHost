import { API_URL, fetchApi } from '@/lib/api';

export type McpClientId = 'antigravity' | 'cursor' | 'claude' | 'windsurf';
export type McpPromptGoal = 'deploy_workspace' | 'deploy_github' | 'troubleshoot' | 'explore';

export interface McpPromptConfig {
  client?: McpClientId;
  goal?: McpPromptGoal;
  projectId?: string;
  projectName?: string;
  githubUrl?: string;
  createdAt?: number;
}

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
    // Fall back to active session JWT if needed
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
 * Generates a single universal prompt that asks any AI coding agent
 * (Antigravity, Cursor, Claude Code, Windsurf, Copilot, Codex, etc.)
 * to install and connect the CodeHost MCP server globally across all projects.
 */
export function buildGeneralizedAgentPrompt(
  token?: string | null,
  options?: { projectId?: string; projectName?: string }
): string {
  const endpoint = getMcpEndpointUrl();
  const resolvedToken = token?.trim() || '<YOUR_CODEHOST_MCP_TOKEN>';
  const configBlock = buildMcpServerConfigJson(resolvedToken);

  const projectLine =
    options?.projectId && options?.projectName
      ? `Once connected, deploy this workspace to my CodeHost project "${options.projectName}" (projectId: "${options.projectId}") and share the live URL.`
      : 'Once connected, use the CodeHost MCP tools to help me deploy this project (or manage my CodeHost apps) and share the live URL.';

  const tokenNote = token?.trim()
    ? ''
    : '\n(If you do not have your token yet, copy it from https://code-host.online/dashboard/profile after signing in.)';

  return [
    'Please install and connect the CodeHost MCP server globally in my user MCP settings (not inside this project folder) so it works across all of my projects.',
    '',
    `Endpoint: ${endpoint}`,
    'Use this MCP configuration (for Antigravity, Cursor, Windsurf, or any standard MCP client):',
    '',
    '```json',
    configBlock,
    '```',
    '',
    `If you are Claude Code CLI, run: claude mcp add --scope user --transport http codehost ${endpoint} --header "Authorization: Bearer ${resolvedToken}"`,
    ...(tokenNote ? [tokenNote] : []),
    '',
    projectLine,
  ].join('\n');
}

export function buildPersonalizedAgentPrompt(
  token: string,
  config?: McpPromptConfig
): string {
  return buildGeneralizedAgentPrompt(token, {
    projectId: config?.projectId,
    projectName: config?.projectName,
  });
}

export async function copyGeneralizedAgentPrompt(options?: {
  projectId?: string;
  projectName?: string;
  existingToken?: string | null;
  forceRefresh?: boolean;
}): Promise<{ ok: boolean; withLiveToken: boolean; token: string | null; prompt: string }> {
  let token: string | null = null;
  const hasSession = typeof window !== 'undefined' && Boolean(localStorage.getItem('token'));

  if (hasSession || options?.existingToken) {
    token = await mintOrReuseMcpToken(options?.existingToken, options?.forceRefresh);
  }

  const prompt = buildGeneralizedAgentPrompt(token, {
    projectId: options?.projectId,
    projectName: options?.projectName,
  });

  try {
    await navigator.clipboard.writeText(prompt);
    return { ok: true, withLiveToken: Boolean(token), token, prompt };
  } catch {
    return { ok: false, withLiveToken: Boolean(token), token, prompt };
  }
}
