import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { PassThrough } from 'node:stream';
import {
  RunnerService,
  detectPortFromSource,
  parseListeningSocketsOutput,
  scanProcNetTcp,
} from '../src/services/runner.js';
import { evaluateProxyRoutingDiagnostics } from '../src/mcp/intelligence.js';

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codehost-proxy-diag-'));
  try {
    await fn(dir);
  } finally {
    await fs.remove(dir).catch(() => {});
  }
}

function makeDockerFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const frame = Buffer.alloc(8 + payload.length);
  frame[0] = 1;
  frame.writeUInt32BE(payload.length, 4);
  payload.copy(frame, 8);
  return frame;
}

test('scanProcNetTcp and parseListeningSocketsOutput separate public and loopback sockets', () => {
  const procSample = [
    '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode',
    '   0: 00000000:1F40 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 100', // 0.0.0.0:8000 LISTEN
    '   1: 0B00007F:B3D3 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 109', // 127.0.0.11:46035 Docker embedded DNS (must skip!)
    '   2: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 101', // 127.0.0.1:8080 LISTEN
    '   3: 00000000000000000000000001000000:0BB8 00000000000000000000000000000000:0000 0A 0', // ::1:3000 LISTEN
  ].join('\n');

  const scanned = scanProcNetTcp(procSample);
  assert.deepEqual(scanned.publicPorts, [8000]);
  assert.deepEqual(scanned.loopbackPorts, [8080, 3000]);

  const ssOutput = [
    'LISTEN 0 2048 0.0.0.0:8000 0.0.0.0:* users:(("gunicorn",pid=12,fd=5))',
    'LISTEN 0 128 127.0.0.1:9000 0.0.0.0:* users:(("helper",pid=15,fd=6))',
    'LISTEN 0 128 0.0.0.0:53 0.0.0.0:*',
  ].join('\n');
  const parsed = parseListeningSocketsOutput(ssOutput);
  assert.deepEqual(parsed.publicPorts, [8000]);
  assert.deepEqual(parsed.loopbackPorts, [9000]);
});

test('detectPortFromSource respects Dockerfile EXPOSE, ENV PORT, envVars.PORT, nginx.conf, and ExposedPorts', async () => {
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'Dockerfile'), 'FROM python:3.11\n  expose 8000/tcp\n', 'utf8');
    assert.equal(await detectPortFromSource({ sourceDir: dir, imageExposedPorts: ['80/tcp'] }), '8000');
  });

  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'Dockerfile'), 'FROM python:3.11\nENV PORT="8000"\n', 'utf8');
    await fs.writeFile(path.join(dir, 'sample-nginx.conf'), 'server { listen 8080; }', 'utf8');
    assert.equal(await detectPortFromSource({ sourceDir: dir }), '8000');
  });

  await withTempDir(async (dir) => {
    assert.equal(
      await detectPortFromSource({ sourceDir: dir, envPort: '8000', imageExposedPorts: ['80/tcp'] }),
      '8000'
    );
  });

  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'nginx.conf'), 'server { listen [::]:8080; }', 'utf8');
    assert.equal(
      await detectPortFromSource({ sourceDir: dir, imageExposedPorts: ['80/tcp'] }),
      '8080'
    );
  });

  await withTempDir(async (dir) => {
    assert.equal(
      await detectPortFromSource({ sourceDir: dir, imageExposedPorts: ['8000/tcp'] }),
      '8000'
    );
  });
});

test('RunnerService.waitForListeningPorts polls through startup migrations and catches port mismatches or exited containers', async () => {
  // 1. Slow startup (2 empty probes before Gunicorn binds 8000 on 3rd probe)
  let execCalls = 0;
  const slowContainer = {
    async inspect() {
      return { State: { Running: true } };
    },
    async exec() {
      execCalls += 1;
      const stream = new PassThrough();
      setImmediate(() => {
        if (execCalls >= 3) {
          stream.end(makeDockerFrame('LISTEN 0 2048 0.0.0.0:8000 0.0.0.0:*'));
        } else {
          stream.end(makeDockerFrame(''));
        }
      });
      return {
        async start() {
          return stream;
        },
      };
    },
  };

  const slowRes = await RunnerService.waitForListeningPorts(slowContainer, 8000, {
    maxAttempts: 4,
    intervalMs: 250,
  });
  assert.equal(slowRes.running, true);
  assert.equal(slowRes.matched, true);
  assert.equal(slowRes.actualPort, '8000');
  assert.equal(execCalls, 3);

  // 2. Exited container aborts polling immediately without wasting remaining attempts
  let crashInspects = 0;
  const crashedContainer = {
    async inspect() {
      crashInspects += 1;
      return { State: { Running: false } };
    },
  };
  const crashRes = await RunnerService.waitForListeningPorts(crashedContainer, 8000, {
    maxAttempts: 5,
    intervalMs: 250,
  });
  assert.equal(crashRes.running, false);
  assert.equal(crashInspects, 1);
});

test('evaluateProxyRoutingDiagnostics catches 502 root causes across container and edge', () => {
  const baseInput = {
    expectedHost: 'edutrack.code-host.online',
    liveUrl: 'https://edutrack.code-host.online',
    containerRunning: true,
    attachedToProxyNetwork: true,
    virtualHost: 'edutrack.code-host.online',
    virtualPort: '8000',
    publicPorts: [8000],
    loopbackPorts: [],
    directUpstreamCheck: { checked: true, reachable: true, status: 200 },
    liveEdgeCheck: { checked: true, reachable: true, status: 200 },
  };

  assert.equal(evaluateProxyRoutingDiagnostics(baseInput).length, 0);

  const portMismatch = evaluateProxyRoutingDiagnostics({
    ...baseInput,
    virtualPort: '80',
  });
  assert.ok(portMismatch.some((i) => i.code === 'UPSTREAM_PORT_MISMATCH' && i.severity === 'error'));

  const loopbackOnly = evaluateProxyRoutingDiagnostics({
    ...baseInput,
    publicPorts: [],
    loopbackPorts: [8000],
  });
  assert.ok(loopbackOnly.some((i) => i.code === 'APP_BOUND_TO_LOOPBACK' && i.severity === 'error'));

  const missingNet = evaluateProxyRoutingDiagnostics({
    ...baseInput,
    attachedToProxyNetwork: false,
  });
  assert.ok(missingNet.some((i) => i.code === 'PROXY_NETWORK_MISSING' && i.severity === 'error'));

  const edge502 = evaluateProxyRoutingDiagnostics({
    ...baseInput,
    liveEdgeCheck: { checked: true, reachable: true, status: 502 },
  });
  assert.ok(edge502.some((i) => i.code === 'EDGE_PROXY_BAD_GATEWAY' && i.severity === 'error'));
});
