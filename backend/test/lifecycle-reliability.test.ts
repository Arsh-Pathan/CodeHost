import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'fs-extra';
import { getSocketServer, setSocketServer } from '../src/lib/socket-registry.js';
import { evaluateFreeTierExpiry } from '../src/services/lifecycle.js';
import { RunnerService } from '../src/services/runner.js';
import { canAccessProject, isAdminRequest } from '../src/middleware/auth.js';
import { BuilderService } from '../src/services/builder.js';

test('socket-registry getSocketServer and setSocketServer manage server instance', () => {
  const previous = getSocketServer();
  try {
    const fakeServer = { sockets: { sockets: new Map() } } as any;
    setSocketServer(fakeServer);
    assert.equal(getSocketServer(), fakeServer);
  } finally {
    setSocketServer(previous as any);
  }
});

test('evaluateFreeTierExpiry enforces 24h advance warning before auto-pause', () => {
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;
  const ttlMs = 7 * dayMs;
  const reminderLeadMs = dayMs;
  const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);

  // 1. Active (< 6 days elapsed)
  assert.equal(
    evaluateFreeTierExpiry({
      updatedAtMs: baseMs,
      nowMs: baseMs + 5 * dayMs,
      ttlMs,
      reminderLeadMs,
      warnGraceUntilMs: null,
    }),
    'active'
  );

  // 2. Inside final 24h window and not warned yet -> send_warning
  assert.equal(
    evaluateFreeTierExpiry({
      updatedAtMs: baseMs,
      nowMs: baseMs + 6 * dayMs + hourMs,
      ttlMs,
      reminderLeadMs,
      warnGraceUntilMs: null,
    }),
    'send_warning'
  );

  // 3. Inside final 24h window and already warned -> wait_grace
  assert.equal(
    evaluateFreeTierExpiry({
      updatedAtMs: baseMs,
      nowMs: baseMs + 6 * dayMs + 2 * hourMs,
      ttlMs,
      reminderLeadMs,
      warnGraceUntilMs: baseMs + 7 * dayMs,
    }),
    'wait_grace'
  );

  // 4. Past 7d expiry without prior warning -> send_warning (grants grace period)
  assert.equal(
    evaluateFreeTierExpiry({
      updatedAtMs: baseMs,
      nowMs: baseMs + 8 * dayMs,
      ttlMs,
      reminderLeadMs,
      warnGraceUntilMs: null,
    }),
    'send_warning'
  );

  // 5. Past 7d expiry while warning grace window is still open -> wait_grace
  const overdueWarnNow = baseMs + 8 * dayMs;
  const graceUntil = overdueWarnNow + reminderLeadMs;
  assert.equal(
    evaluateFreeTierExpiry({
      updatedAtMs: baseMs,
      nowMs: overdueWarnNow + 12 * hourMs,
      ttlMs,
      reminderLeadMs,
      warnGraceUntilMs: graceUntil,
    }),
    'wait_grace'
  );

  // 6. Past both 7d expiry and warning grace window -> pause
  assert.equal(
    evaluateFreeTierExpiry({
      updatedAtMs: baseMs,
      nowMs: graceUntil + 1000,
      ttlMs,
      reminderLeadMs,
      warnGraceUntilMs: graceUntil,
    }),
    'pause'
  );
});

test('RunnerService avoids circular index.js import and guards pruned-image/failure emails', async () => {
  assert.equal(typeof RunnerService.imageExists, 'function');
  assert.equal(typeof RunnerService.containerExists, 'function');

  const runnerSrc = await fs.readFile(path.resolve(process.cwd(), 'src/services/runner.ts'), 'utf8');
  assert.equal(
    runnerSrc.includes("from '../index.js'") || runnerSrc.includes('from "../index.js"'),
    false,
    'runner.ts must not circularly import index.ts'
  );
  assert.ok(runnerSrc.includes('getSocketServer'), 'runner.ts must use getSocketServer() from socket-registry');
  assert.ok(runnerSrc.includes('IMAGE_MISSING'), 'runner.ts must throw/handle IMAGE_MISSING before corrupting status');
  assert.ok(runnerSrc.includes('!options?.skipStatusEmail'), 'runner.ts must respect skipStatusEmail on both running and failed notifications');
});

test('canAccessProject and isAdminRequest enforce verified-admin cross-project access only', async () => {
  const regularUserReq: any = {
    user: { id: 'user-1', email: 'u1@example.com', role: 'USER', emailVerified: true },
  };
  const unverifiedAdminReq: any = {
    user: { id: 'admin-unv', email: 'a0@example.com', role: 'ADMIN', emailVerified: false },
  };
  const verifiedAdminReq: any = {
    user: { id: 'admin-1', email: 'admin@example.com', role: 'ADMIN', emailVerified: true },
  };

  const ownProject = { userId: 'user-1' };
  const otherProject = { userId: 'user-2' };

  assert.equal(isAdminRequest(regularUserReq), false);
  assert.equal(isAdminRequest(unverifiedAdminReq), false);
  assert.equal(isAdminRequest(verifiedAdminReq), true);

  assert.equal(canAccessProject(regularUserReq, ownProject), true);
  assert.equal(canAccessProject(regularUserReq, otherProject), false);
  assert.equal(canAccessProject(unverifiedAdminReq, otherProject), false);
  assert.equal(canAccessProject(verifiedAdminReq, otherProject), true);
  assert.equal(canAccessProject(verifiedAdminReq, null), false);

  const projectsRouteSrc = await fs.readFile(path.resolve(process.cwd(), 'src/routes/projects.ts'), 'utf8');
  assert.ok(
    projectsRouteSrc.includes("req.query.scope === 'all' && isAdminRequest(req)"),
    'GET /projects must gate scope=all strictly behind isAdminRequest(req)'
  );
});

test('Static HTML Dockerfiles wipe stock nginx html and install custom CodeHost fallback', async () => {
  const os = await import('os');
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ch-nginx-test-'));
  try {
    await fs.writeFile(path.join(tmpDir, 'about.html'), '<h1>About</h1>', 'utf8');
    const df = await BuilderService.detectAndGenerateDockerfile(tmpDir, {});
    assert.ok(df.includes('rm -rf /usr/share/nginx/html/*'), 'must wipe stock Welcome to nginx files');
    assert.ok(df.includes('_codehost_fallback.html'), 'must install custom CodeHost fallback page');
    assert.ok(df.includes('error_page 403 404 /_codehost_fallback.html'), 'must route missing index/403/404 to custom fallback');
  } finally {
    await fs.remove(tmpDir).catch(() => {});
  }
});
