import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { env, RESOURCE_TIERS } from '@codehost/config';
import { generateMcpToken } from '../src/routes/auth.js';
import {
  MCP_TOOLS,
  MCP_RESOURCES,
  MCP_PROMPTS,
  handleMcpJsonRpc,
  assertSafeProjectFilePath,
} from '../src/routes/mcp.js';

test('MCP initialize returns protocol version, capabilities (tools/resources/prompts), and serverInfo v2', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2024-11-05' },
  });

  assert.ok(res);
  assert.equal(res.id, 1);
  assert.equal(res.result.protocolVersion, '2024-11-05');
  assert.equal(res.result.serverInfo.name, 'codehost-mcp-server');
  assert.equal(res.result.serverInfo.version, '2.0.0');
  assert.ok(res.result.capabilities.tools);
  assert.ok(res.result.capabilities.resources);
  assert.ok(res.result.capabilities.prompts);
});

test('MCP ping returns empty object and notifications return null', async () => {
  const pingRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 'p1', method: 'ping' });
  assert.deepEqual(pingRes, { jsonrpc: '2.0', id: 'p1', result: {} });

  const notifRes = await handleMcpJsonRpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notifRes, null);
});

test('MCP tools/list exposes all 17 platform and intelligence tools with valid schemas', async () => {
  const res = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.ok(res);
  assert.equal(res.result.tools.length, 17);
  assert.equal(MCP_TOOLS.length, 17);

  const expectedNames = [
    'codehost_login',
    'get_account_context',
    'list_projects',
    'get_project',
    'diagnose_project',
    'create_project',
    'update_project_config',
    'deploy_github',
    'write_project_files',
    'deploy_files',
    'get_project_logs',
    'control_project',
    'claim_certificate',
    'get_wallet_and_tiers',
    'get_pricing_and_plans',
    'search_docs',
    'navigate_platform',
  ];

  for (const expected of expectedNames) {
    const tool: any = res.result.tools.find((t: any) => t.name === expected);
    assert.ok(tool, `Tool ${expected} must be registered`);
    assert.equal(tool.inputSchema.type, 'object');
  }
});

test('MCP resources/list and resources/read serve docs index, troubleshooting, tiers, and routes', async () => {
  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 3, method: 'resources/list' });
  assert.ok(listRes);
  assert.equal(listRes.result.resources.length, MCP_RESOURCES.length);
  assert.equal(MCP_RESOURCES.length, 5);

  const tiersRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 4,
    method: 'resources/read',
    params: { uri: 'codehost://config/tiers' },
  });
  assert.ok(tiersRes);
  const parsedTiers = JSON.parse(tiersRes.result.contents[0].text);
  assert.ok(parsedTiers.tiers.free);
  assert.equal(parsedTiers.tiers.basic.creditsPerMonth, RESOURCE_TIERS.basic.creditsPerMonth);
  assert.ok(Array.isArray(parsedTiers.creditPackages));
  assert.equal(parsedTiers.addOns.extraProjectSlot.costCredits, 25);

  const docsIndexRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 41,
    method: 'resources/read',
    params: { uri: 'codehost://docs/index' },
  });
  assert.ok(docsIndexRes);
  const sections = JSON.parse(docsIndexRes.result.contents[0].text);
  assert.ok(sections.some((s: any) => s.id === 'mcp-server' && s.url.endsWith('/docs#mcp-server')));

  const routesRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 42,
    method: 'resources/read',
    params: { uri: 'codehost://navigation/routes' },
  });
  assert.ok(routesRes);
  const routes = JSON.parse(routesRes.result.contents[0].text);
  assert.ok(routes.some((r: any) => r.intent === 'hackathon' && r.path === '/dashboard/billing?hackathon=true'));
});

test('MCP prompts/list and prompts/get expose guided workflows', async () => {
  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 43, method: 'prompts/list' });
  assert.ok(listRes);
  assert.equal(listRes.result.prompts.length, MCP_PROMPTS.length);
  assert.equal(MCP_PROMPTS.length, 3);

  const getRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 44,
    method: 'prompts/get',
    params: { name: 'deploy_workspace', arguments: { projectName: 'demo-app' } },
  });
  assert.ok(getRes);
  assert.ok(getRes.result.messages[0].content.text.includes('demo-app'));
  assert.ok(getRes.result.messages[0].content.text.includes('get_account_context'));
});

test('MCP search_docs and get_pricing_and_plans answer questions cleanly from authoritative config', async () => {
  const docsRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 50,
    method: 'tools/call',
    params: { name: 'search_docs', arguments: { query: 'custom domain ssl' } },
  });
  assert.ok(docsRes && !docsRes.result.isError);
  const docsPayload = JSON.parse(docsRes.result.content[0].text);
  assert.ok(docsPayload.matchCount > 0);
  assert.equal(docsPayload.matches[0].id, 'custom-domains');

  const pricingRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 51,
    method: 'tools/call',
    params: { name: 'get_pricing_and_plans', arguments: { need: 'custom domain' } },
  });
  assert.ok(pricingRes && !pricingRes.result.isError);
  const pricingPayload = JSON.parse(pricingRes.result.content[0].text);
  const basic = pricingPayload.tiers.find((t: any) => t.id === 'basic');
  assert.equal(basic.creditsPerMonth, RESOURCE_TIERS.basic.creditsPerMonth);
  assert.ok(pricingPayload.guidance.includes('Basic'));
});

test('MCP navigate_platform validates public routes and protects private project links', async () => {
  const navRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 52,
    method: 'tools/call',
    params: { name: 'navigate_platform', arguments: { intent: 'hackathon' } },
  });
  assert.ok(navRes && !navRes.result.isError);
  const navPayload = JSON.parse(navRes.result.content[0].text);
  assert.equal(navPayload.path, '/dashboard/billing?hackathon=true');

  const blockedProjNav = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 53,
    method: 'tools/call',
    params: { name: 'navigate_platform', arguments: { intent: 'project_settings', projectId: 'proj-1' } },
  });
  assert.ok(blockedProjNav);
  assert.equal(blockedProjNav.result.isError, true);
});

test('MCP tools/call rejects unauthenticated protected tool calls with isError: true', async () => {
  for (const protectedTool of ['list_projects', 'get_account_context', 'diagnose_project', 'claim_certificate']) {
    const res = await handleMcpJsonRpc({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: protectedTool, arguments: {} },
    });

    assert.ok(res);
    assert.equal(res.result.isError, true);
    assert.ok(res.result.content[0].text.includes('Authentication required'));
  }
});

test('assertSafeProjectFilePath rejects path traversal outside project root', async () => {
  const baseDir = path.resolve('storage/projects/test-project/source');
  await assert.rejects(
    () => assertSafeProjectFilePath(baseDir, '../etc/passwd'),
    /traversal outside project directory/
  );
  await assert.rejects(
    () => assertSafeProjectFilePath(baseDir, 'src/../../secret.env'),
    /traversal outside project directory/
  );

  const safe = await assertSafeProjectFilePath(baseDir, 'src/index.ts');
  assert.equal(safe, path.resolve(baseDir, 'src/index.ts'));
});

test('generateMcpToken signs a 90-day MCP JWT verifiable with JWT_SECRET', () => {
  const token = generateMcpToken({
    id: 'user-123',
    email: 'student@example.com',
    role: 'USER',
    emailVerified: true,
  });

  const decoded = jwt.verify(token, env.JWT_SECRET) as any;
  assert.equal(decoded.id, 'user-123');
  assert.equal(decoded.email, 'student@example.com');
  assert.equal(decoded.role, 'USER');
  assert.equal(decoded.scope, 'mcp');
});
