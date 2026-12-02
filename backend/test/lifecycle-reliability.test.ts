import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'fs-extra';
import { getSocketServer, setSocketServer } from '../src/lib/socket-registry.js';
import { evaluateFreeTierExpiry } from '../src/services/lifecycle.js';
import { RunnerService } from '../src/services/runner.js';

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
