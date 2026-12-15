import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import {
  validateProjectName,
  validateCustomDomain,
  sanitizeUserEnvVars,
} from '../src/lib/validation.js';
import {
  BuilderService,
  CODEHOST_DOCKERFILE_HEADER,
} from '../src/services/builder.js';
import { resolveVerifiedOrderGrant } from '../src/routes/billing.js';

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codehost-test-'));
  try {
    await fn(dir);
  } finally {
    await fs.remove(dir).catch(() => {});
  }
}

test('validateProjectName enforces DNS-safe slugs and blocks reserved platform subdomains', () => {
  const valid = validateProjectName('My-Cool-App-1');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'my-cool-app-1');

  for (const reserved of ['api', 'www', 'admin', 'mcp', 'billing', 'auth', 'redis', 'postgres', 'codehost', 'dashboard']) {
    const res = validateProjectName(reserved);
    assert.equal(res.valid, false, `Expected "${reserved}" to be rejected`);
  }

  assert.equal(validateProjectName('ab').valid, false);
  assert.equal(validateProjectName('-leading').valid, false);
  assert.equal(validateProjectName('trailing-').valid, false);
  assert.equal(validateProjectName('bad_underscore').valid, false);
});

test('validateCustomDomain allows external hostnames and blocks platform domain hijacking', () => {
  assert.deepEqual(validateCustomDomain(''), { valid: true, normalized: null });
  assert.deepEqual(validateCustomDomain(null), { valid: true, normalized: null });

  const ok = validateCustomDomain('App.Example.COM.');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'app.example.com');

  for (const bad of [
    'code-host.online',
    'api.code-host.online',
    'another-project.code-host.online',
    'localhost',
    'app.localhost',
    'https://example.com',
    'example.com/path',
    'example.com:8080',
    'one.example.com,two.example.com',
    'invalid',
  ]) {
    const res = validateCustomDomain(bad, 'code-host.online');
    assert.equal(res.valid, false, `Expected "${bad}" to be rejected`);
  }
});

test('sanitizeUserEnvVars strips proxy/TLS override keys and newline injection', () => {
  const clean = sanitizeUserEnvVars({
    DATABASE_URL: 'postgres://db/app\nRUN evil',
    VIRTUAL_HOST: 'api.code-host.online',
    virtual_port: '8080',
    LETSENCRYPT_HOST: 'code-host.online',
    LETSENCRYPT_EMAIL: 'attacker@evil.com',
    CERT_NAME: 'default',
    HTTPS_METHOD: 'noredirect',
    '123INVALID': 'x',
    API_KEY: 'secret_123',
  });

  assert.equal(clean.API_KEY, 'secret_123');
  assert.equal(clean.DATABASE_URL, 'postgres://db/appRUN evil');
  assert.equal('VIRTUAL_HOST' in clean, false);
  assert.equal('virtual_port' in clean, false);
  assert.equal('LETSENCRYPT_HOST' in clean, false);
  assert.equal('LETSENCRYPT_EMAIL' in clean, false);
  assert.equal('CERT_NAME' in clean, false);
  assert.equal('HTTPS_METHOD' in clean, false);
  assert.equal('123INVALID' in clean, false);
});

test('BuilderService.cmdFrom safely encodes quotes, newlines, and JSON array CMDs', () => {
  assert.equal(
    BuilderService.cmdFrom('echo "hello world"'),
    'CMD ["sh","-c","echo \\"hello world\\""]'
  );

  assert.equal(
    BuilderService.cmdFrom('node server.js\nRUN rm -rf /'),
    'CMD ["sh","-c","node server.js RUN rm -rf /"]'
  );

  assert.equal(
    BuilderService.cmdFrom('["node", "server.js"]'),
    'CMD ["node","server.js"]'
  );
});

test('BuilderService.detectAndGenerateDockerfile re-detects auto-generated Dockerfiles without duplicating ENV lines', async () => {
  await withTempDir(async (dir) => {
    await fs.writeJson(path.join(dir, 'package.json'), {
      name: 'demo-api',
      scripts: { start: 'node index.js' },
      dependencies: { express: '^4.21.0' },
    });

    const first = await BuilderService.detectAndGenerateDockerfile(dir, {
      startCommand: 'node first.js',
      envVars: { FOO: 'one', VIRTUAL_HOST: 'hijack.code-host.online' },
    });
    assert.ok(first.startsWith(CODEHOST_DOCKERFILE_HEADER));
    assert.ok(first.includes('node first.js'));
    assert.ok(first.includes('ENV FOO="one"'));
    assert.equal(first.includes('VIRTUAL_HOST'), false);

    // Re-run on the same directory after changing startCommand and envVars
    const second = await BuilderService.detectAndGenerateDockerfile(dir, {
      startCommand: 'node second.js',
      envVars: { FOO: 'two' },
    });
    assert.ok(second.includes('node second.js'));
    assert.equal(second.includes('node first.js'), false);
    assert.equal(second.match(/ENV FOO=/g)?.length, 1);
    assert.ok(second.includes('ENV FOO="two"'));
  });
});

test('BuilderService preserves genuine user-authored Dockerfiles', async () => {
  await withTempDir(async (dir) => {
    const custom = 'FROM alpine:3.20\nCMD ["echo", "custom"]\n';
    await fs.writeFile(path.join(dir, 'Dockerfile'), custom);
    await fs.writeJson(path.join(dir, 'package.json'), { dependencies: { express: '^4.21.0' } });

    const out = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.equal(out.startsWith(CODEHOST_DOCKERFILE_HEADER), false);
    assert.ok(out.includes('FROM alpine:3.20'));
    assert.ok(out.includes('CMD ["echo", "custom"]'));
  });
});

test('BuilderService handles Next.js standard vs standalone, Vite SPA routing, Go tidy, and .NET assembly DLLs', async () => {
  await withTempDir(async (dir) => {
    // 1. Standard Next.js (no standalone)
    await fs.writeJson(path.join(dir, 'package.json'), {
      dependencies: { next: '15.0.0', react: '19.0.0' },
      scripts: { build: 'next build', start: 'next start' },
    });
    const nextStd = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.equal(nextStd.includes('.next/standalone'), false);
    assert.ok(nextStd.includes('npm start'));

    // 2. Standalone Next.js ensures public dir exists
    await fs.writeFile(path.join(dir, 'next.config.mjs'), 'export default { output: "standalone" };');
    const nextStandalone = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(nextStandalone.includes('mkdir -p public'));
    assert.ok(nextStandalone.includes('.next/standalone'));
    assert.ok(nextStandalone.includes('node server.js'));
  });

  await withTempDir(async (dir) => {
    // Vite SPA gets try_files routing rule
    await fs.writeJson(path.join(dir, 'package.json'), {
      devDependencies: { vite: '^5.0.0' },
      scripts: { build: 'vite build' },
    });
    const viteDf = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(viteDf.includes('try_files $uri $uri/ /index.html'));
  });

  await withTempDir(async (dir) => {
    // Go repo without go.sum runs go mod tidy
    await fs.writeFile(path.join(dir, 'go.mod'), 'module demo\n\ngo 1.22\n');
    const goDf = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(goDf.includes('go mod tidy'));
  });

  await withTempDir(async (dir) => {
    // .NET uses .csproj name for entry DLL
    await fs.writeFile(path.join(dir, 'MyStudentApi.csproj'), '<Project Sdk="Microsoft.NET.Sdk.Web"></Project>');
    const dotnetDf = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(dotnetDf.includes('dotnet MyStudentApi.dll'));
  });
});

test('resolveVerifiedOrderGrant blocks cross-user claims and derives grants strictly from Razorpay order', () => {
  const crossUser = resolveVerifiedOrderGrant(
    { amount: 8000, notes: { userId: 'user-owner', credits: '50' } },
    'attacker-user'
  );
  assert.equal(crossUser.ok, false);
  assert.equal(crossUser.status, 403);

  // Insufficient order amount cannot activate Hackathon Pass even if notes were forged low
  const underpaidHackathon = resolveVerifiedOrderGrant(
    { amount: 1600, notes: { userId: 'u1', planType: 'hackathon', credits: '10' } },
    'u1'
  );
  assert.equal(underpaidHackathon.ok, true);
  assert.equal(underpaidHackathon.isHackathon, false);
  assert.equal(underpaidHackathon.creditsToAdd, 10);

  // Genuine ₹49 Hackathon Pass activates Pro + 50 credits
  const validHackathon = resolveVerifiedOrderGrant(
    { amount: 4900, notes: { userId: 'u1', planType: 'hackathon', credits: '50' } },
    'u1'
  );
  assert.equal(validHackathon.ok, true);
  assert.equal(validHackathon.isHackathon, true);
  assert.equal(validHackathon.creditsToAdd, 50);

  // Missing notes falls back strictly to order amount in paise (₹160 -> 100 credits)
  const amountFallback = resolveVerifiedOrderGrant(
    { amount: 16000, notes: { userId: 'u1' } },
    'u1'
  );
  assert.equal(amountFallback.ok, true);
  assert.equal(amountFallback.isHackathon, false);
  assert.equal(amountFallback.creditsToAdd, 100);
});

test('BuilderService supports full-stack Python monorepo (novai pattern) without leaking NODE_ENV into frontend builder', async () => {
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'README.md'), '# NOVA AI\n');
    await fs.ensureDir(path.join(dir, 'frontend'));
    await fs.writeJson(path.join(dir, 'frontend', 'package.json'), {
      name: 'nova-ai-frontend',
      scripts: { build: 'vite build' },
      dependencies: { react: '^18.3.1' },
      devDependencies: { vite: '^5.4.10' },
    });
    await fs.ensureDir(path.join(dir, 'backend', 'app'));
    await fs.writeFile(path.join(dir, 'backend', 'requirements.txt'), 'fastapi>=0.115.0\nuvicorn>=0.32.0\n');
    await fs.writeFile(path.join(dir, 'backend', 'app', 'main.py'), 'from fastapi import FastAPI\napp = FastAPI()\n');

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {
      envVars: { NODE_ENV: 'production', GEMINI_API_KEY: 'gk_secret' },
    });

    assert.match(df, /FROM node:20-alpine AS frontend-builder/);
    assert.ok(df.includes('["frontend/package.json","./"]'));
    assert.ok(df.includes('npm run build'));
    assert.ok(df.includes('COPY --from=frontend-builder /frontend_out /usr/share/nginx/html'));
    assert.ok(df.includes('proxy_pass http://127.0.0.1:8000;'));
    assert.ok(df.includes('uvicorn app.main:app --host 127.0.0.1 --port 8000'));
    assert.ok(df.includes("exec nginx -g 'daemon off;'"));
    assert.ok(df.includes('EXPOSE 80'));

    const runtimeSplit = df.split(/FROM python:3\.11-slim/i);
    assert.equal(runtimeSplit.length, 2);
    assert.equal(runtimeSplit[0].includes('ENV NODE_ENV='), false, 'frontend-builder must not receive NODE_ENV=production');
    assert.ok(runtimeSplit[0].includes('ENV GEMINI_API_KEY="gk_secret"'));
    assert.ok(runtimeSplit[1].includes('ENV NODE_ENV="production"'));
    assert.ok(runtimeSplit[1].includes('ENV GEMINI_API_KEY="gk_secret"'));
  });
});

test('BuilderService supports full-stack Node monorepo (client Vite + server Express)', async () => {
  await withTempDir(async (dir) => {
    await fs.ensureDir(path.join(dir, 'client'));
    await fs.writeJson(path.join(dir, 'client', 'package.json'), {
      scripts: { build: 'vite build' },
      devDependencies: { vite: '^5.0.0' },
    });
    await fs.ensureDir(path.join(dir, 'server'));
    await fs.writeJson(path.join(dir, 'server', 'package.json'), {
      scripts: { start: 'node index.js' },
      dependencies: { express: '^4.21.0' },
    });

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('AS frontend-builder'));
    assert.ok(df.includes('["client/package.json","./"]'));
    assert.ok(df.includes('["server/package.json","./"]'));
    assert.ok(df.includes('proxy_pass http://127.0.0.1:3000;'));
    assert.ok(df.includes('PORT=3000 HOST=127.0.0.1 npm start'));
    assert.ok(df.includes("exec nginx -g 'daemon off;'"));
    assert.ok(df.includes('EXPOSE 80'));
  });
});

test('BuilderService detects single nested app folder and prefixes COPY paths', async () => {
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'README.md'), '# Wrapper repo\n');
    await fs.ensureDir(path.join(dir, 'MyApp-main'));
    await fs.writeJson(path.join(dir, 'MyApp-main', 'package.json'), {
      scripts: { build: 'vite build' },
      devDependencies: { vite: '^5.4.0' },
    });

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('COPY MyApp-main/package*.json MyApp-main/yarn.lock* MyApp-main/pnpm-lock.yaml* ./'));
    assert.ok(df.includes('COPY MyApp-main/. .'));
    assert.ok(df.includes('COPY --from=builder /app/dist /usr/share/nginx/html'));
    assert.ok(df.includes('chmod -R a+rX /usr/share/nginx/html'));
  });
});

test('BuilderService resolves nested static index.html directories and enforces readable permissions', async () => {
  for (const nestedRel of [
    'public',
    'FreeDomains-main',
    'Kelly-Leahy-Landscaping-main/public',
    'app/static',
  ]) {
    await withTempDir(async (dir) => {
      await fs.writeFile(path.join(dir, 'README.md'), '# Docs\n');
      await fs.ensureDir(path.join(dir, nestedRel));
      await fs.writeFile(path.join(dir, nestedRel, 'index.html'), '<h1>Nested Site</h1>');

      const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
      assert.ok(
        df.includes(`COPY ["${nestedRel}/.","/usr/share/nginx/html"]`),
        `Expected Dockerfile to copy from ${nestedRel}/., got:\n${df}`
      );
      assert.ok(df.includes('chmod -R a+rX /usr/share/nginx/html'));
    });
  }
});

test('BuilderService handles case-sensitive Index.html and single root HTML entry files', async () => {
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'Index.html'), '<h1>Capitalized Index</h1>');
    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('index Index.html index.html index.htm;'));
    assert.ok(df.includes('chmod -R a+rX /usr/share/nginx/html'));
  });

  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'landing.html'), '<h1>Landing Page</h1>');
    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('index landing.html index.html index.htm;'));
    assert.ok(df.includes('chmod -R a+rX /usr/share/nginx/html'));
  });
});

test('BuilderService resolves FastAPI app/main.py entry at root', async () => {
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'requirements.txt'), 'fastapi==0.115.0\nuvicorn==0.32.0\n');
    await fs.ensureDir(path.join(dir, 'app'));
    await fs.writeFile(path.join(dir, 'app', 'main.py'), 'from fastapi import FastAPI\napp = FastAPI()\n');

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('uvicorn app.main:app --host 0.0.0.0 --port 8000'));
  });
});

test('BuilderService ignores legacy 3-line static Dockerfiles without header while preserving custom user Dockerfiles', async () => {
  const legacyDf = 'FROM nginx:alpine\nCOPY . /usr/share/nginx/html\nEXPOSE 80\n';
  const legacyWithEnvDf = 'FROM nginx:alpine\nENV PORT="80"\nCOPY . /usr/share/nginx/html\nEXPOSE 80\n';
  assert.equal(BuilderService.isAutoGeneratedDockerfile(legacyDf), true);
  assert.equal(BuilderService.isAutoGeneratedDockerfile(legacyWithEnvDf), true);

  // 1. Nested Node app wrapped alongside legacy static Dockerfile re-detects as Node.js
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'Dockerfile'), legacyDf);
    await fs.ensureDir(path.join(dir, 'CODEVERSE_3.0'));
    await fs.writeJson(path.join(dir, 'CODEVERSE_3.0', 'package.json'), {
      name: 'codeverse',
      scripts: { start: 'node server.js' },
      dependencies: { express: '^4.21.0' },
    });
    await fs.writeFile(path.join(dir, 'CODEVERSE_3.0', 'server.js'), 'console.log("ok");');

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.startsWith(CODEHOST_DOCKERFILE_HEADER));
    assert.ok(df.includes('FROM node:20-alpine'));
    assert.ok(df.includes('COPY CODEVERSE_3.0/. .'));
  });

  // 2. Empty/JSON-only directory with legacy static Dockerfile upgrades to hardened static Nginx
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'Dockerfile'), legacyWithEnvDf);
    await fs.writeJson(path.join(dir, 'Chata.json'), { ok: true });

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.startsWith(CODEHOST_DOCKERFILE_HEADER));
    assert.ok(df.includes('rm -rf /usr/share/nginx/html/*'));
    assert.ok(df.includes('_codehost_fallback.html'));
    assert.ok(df.includes('_codehost_error.html'));
    assert.ok(df.includes('error_page 500 502 503 504 /_codehost_error.html;'));
  });

  // 3. Genuine user-authored nginx:alpine Dockerfile with extra RUN instructions must still be preserved
  await withTempDir(async (dir) => {
    const customNginxDf = 'FROM nginx:alpine\nRUN apk add --no-cache curl\nCOPY . /usr/share/nginx/html\nEXPOSE 80\n';
    assert.equal(BuilderService.isAutoGeneratedDockerfile(customNginxDf), false);
    await fs.writeFile(path.join(dir, 'Dockerfile'), customNginxDf);
    await fs.writeFile(path.join(dir, 'index.html'), '<h1>Custom</h1>');

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.equal(df.startsWith(CODEHOST_DOCKERFILE_HEADER), false);
    assert.ok(df.includes('RUN apk add --no-cache curl'));
  });
});

test('BuilderService embeds branded noindex fallback and 50x error pages into static, SPA, and monorepo Nginx images', async () => {
  const decodeBase64Matches = (df: string): string[] => {
    const matches = [...df.matchAll(/echo '([A-Za-z0-9+/=]+)' \| base64 -d/g)];
    return matches.map((m) => Buffer.from(m[1], 'base64').toString('utf8'));
  };

  // Static site
  await withTempDir(async (dir) => {
    await fs.writeFile(path.join(dir, 'index.html'), '<h1>Hello</h1>');
    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('error_page 500 502 503 504 /_codehost_error.html;'));
    const pages = decodeBase64Matches(df);
    assert.equal(pages.length, 2);
    for (const html of pages) {
      assert.ok(html.includes('<meta name="robots" content="noindex, nofollow"/>'));
    }
    assert.ok(pages[0].includes('Your server is live'));
    assert.ok(pages[1].includes('Something went wrong on this'));
  });

  // Vite SPA
  await withTempDir(async (dir) => {
    await fs.writeJson(path.join(dir, 'package.json'), {
      devDependencies: { vite: '^5.0.0' },
      scripts: { build: 'vite build' },
    });
    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('_codehost_fallback.html'));
    assert.ok(df.includes('error_page 500 502 503 504 /_codehost_error.html;'));
    assert.equal(decodeBase64Matches(df).length, 2);
  });

  // Python monorepo
  await withTempDir(async (dir) => {
    await fs.ensureDir(path.join(dir, 'frontend'));
    await fs.writeFile(path.join(dir, 'frontend', 'index.html'), '<h1>App</h1>');
    await fs.ensureDir(path.join(dir, 'backend'));
    await fs.writeFile(path.join(dir, 'backend', 'requirements.txt'), 'fastapi\nuvicorn\n');
    await fs.writeFile(path.join(dir, 'backend', 'main.py'), 'from fastapi import FastAPI\napp = FastAPI()\n');

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('rm -rf /usr/share/nginx/html/*'));
    assert.ok(df.includes('chmod -R 777 /var/log/nginx'));
    assert.ok(df.includes('pid /tmp/nginx.pid;'));
    assert.ok(df.includes('error_page 403 404 /_codehost_fallback.html;'));
    assert.ok(df.includes('error_page 500 502 503 504 /_codehost_error.html;'));
    assert.equal(decodeBase64Matches(df).length, 2);
  });

  // Node monorepo includes cap-drop-safe nginx log/pid permissions
  await withTempDir(async (dir) => {
    await fs.ensureDir(path.join(dir, 'frontend'));
    await fs.writeFile(path.join(dir, 'frontend', 'index.html'), '<h1>App</h1>');
    await fs.ensureDir(path.join(dir, 'backend'));
    await fs.writeJson(path.join(dir, 'backend', 'package.json'), {
      scripts: { start: 'node index.js' },
      dependencies: { express: '^4.21.0' },
    });

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {});
    assert.ok(df.includes('chmod -R 777 /var/log/nginx'));
    assert.ok(df.includes('pid /tmp/nginx.pid;'));
  });
});

test('BuilderService ignores invalid npm start override on static Wrangler/Node repos and serves public/', async () => {
  await withTempDir(async (dir) => {
    await fs.ensureDir(path.join(dir, 'Kelly-Leahy-Landscaping-main', 'public'));
    await fs.writeJson(path.join(dir, 'Kelly-Leahy-Landscaping-main', 'package.json'), {
      name: 'colorado-frosty-pines',
      scripts: { build: 'echo Cloudflare static assets ready', deploy: 'wrangler deploy' },
      devDependencies: { wrangler: '^4.41.0' },
    });
    await fs.writeFile(
      path.join(dir, 'Kelly-Leahy-Landscaping-main', 'public', 'index.html'),
      '<h1>Colorado Frosty Pines</h1>'
    );

    const df = await BuilderService.detectAndGenerateDockerfile(dir, {
      buildCommand: 'npm install',
      startCommand: 'npm start',
    });
    assert.equal(df.includes('["sh","-c","npm start"]'), false);
    assert.ok(df.includes('elif [ -f /app/public/index.html ]; then cp -r /app/public/. /app/_static_out/;'));
    assert.ok(df.includes('FROM nginx:alpine'));
    assert.ok(df.includes('EXPOSE 80'));
  });
});

test('BuilderService.scanSourceForProhibitedWorkloads blocks proxy, VPN, tunnel, and miner workloads while allowing normal apps', async () => {
  const maliciousSamples: Array<{ name: string; file: string; content: string; override?: string }> = [
    {
      name: 'Xray Dockerfile',
      file: 'Dockerfile',
      content: 'FROM alpine:3.20\nRUN curl -fsSL -o /tmp/xray.zip https://github.com/XTLS/Xray-core/releases/latest/download/Xray-linux-64.zip\n',
    },
    {
      name: 'VLESS server.js',
      file: 'server.js',
      content: 'const cfg = { inbounds: [{ protocol: "vless", port: 18080 }] };',
    },
    {
      name: 'Disguised tunnel wrapper',
      file: 'run.sh',
      content: '/var/tmp/.cache/svc-helper tunnel --url http://127.0.0.1:3000 --no-autoupdate',
    },
    {
      name: 'Telegram SOCKS5 / VLESS multiplexer',
      file: 'tg_proxy.py',
      content: '# Telegram SOCKS5 proxy and MTProto + VLESS multiplexer\n',
    },
    {
      name: 'Go WebSocket raw TCP+UDP relay',
      file: 'main.go',
      content: 'import "github.com/gorilla/websocket"\nfunc a(){ d.Dial("tcp", x) }\nfunc b(){ d.Dial("udp", y) }\n',
    },
    {
      name: 'Crypto miner command',
      file: 'start.sh',
      content: './xmrig -o stratum+tcp://pool.hashvault.pro:443',
    },
    {
      name: 'Dockerfile override xray binary',
      file: 'index.html',
      content: '<h1>ok</h1>',
      override: 'FROM raturaj/ej9133lz0j5e:latest\nEXPOSE 3000',
    },
  ];

  for (const sample of maliciousSamples) {
    await withTempDir(async (dir) => {
      await fs.writeFile(path.join(dir, sample.file), sample.content);
      await assert.rejects(
        () => BuilderService.scanSourceForProhibitedWorkloads(dir, sample.override),
        /Policy Violation/i,
        `Expected ${sample.name} to be blocked`
      );
    });
  }

  // Normal web app + WebSocket chat must be allowed
  await withTempDir(async (dir) => {
    await fs.writeJson(path.join(dir, 'package.json'), {
      name: 'normal-chat-app',
      scripts: { start: 'node server.js' },
      dependencies: { express: '^4.21.0', ws: '^8.18.0' },
    });
    await fs.writeFile(
      path.join(dir, 'server.js'),
      'const express = require("express"); const { WebSocketServer } = require("ws"); console.log("ok");'
    );
    await BuilderService.scanSourceForProhibitedWorkloads(dir);
  });
});

test('validateProjectName blocks offensive, NSFW, and proxy/tunnel terms without Scunthorpe false positives', () => {
  for (const blocked of ['xxx', 'my-xxx-site', 'fuck-app', 'hkbedbon-nezha', 'vless-node', 'egress-test', 'bot']) {
    const res = validateProjectName(blocked);
    assert.equal(res.valid, false, `Expected "${blocked}" to be rejected`);
  }

  for (const safe of ['classic-app', 'pass-manager', 'express-api-871', 'edutrack', 'novai', 'boardspace', 'robot-sim']) {
    const res = validateProjectName(safe);
    assert.equal(res.valid, true, `Expected "${safe}" to be permitted, got: ${res.error}`);
  }
});

test('BuilderService.scanSourceForProhibitedWorkloads blocks Nezha C2, obfuscated droppers, keep-alive bundles, and tunnel envVars', async () => {
  const newSamples: Array<{ name: string; file: string; content: string; envVars?: Record<string, string> }> = [
    {
      name: 'Nezha agent download',
      file: 'Dockerfile',
      content: 'RUN curl -fsSL https://github.com/nezhahq/agent/releases/latest/download/nezha-agent_linux_amd64.zip -o /tmp/n.zip',
    },
    {
      name: 'Base64 obfuscated NEZHA env keys',
      file: 'app.py',
      content: 'ep = get_b64_env(_decode_val("TkVaSEFfU0VSVkVS"), "")',
    },
    {
      name: 'Python reversed base64 + zlib dropper',
      file: 'app.py',
      content: "_ = (lambda __: __import__('zlib').decompress(__import__('base64').b64decode(__[::-1]))); exec(_('abc'))",
    },
    {
      name: 'Node reversed base64 + zlib eval dropper',
      file: 'index.js',
      content: "eval(require('zlib').inflateSync(Buffer.from(_b.split('').reverse().join(''),'base64')).toString());",
    },
    {
      name: 'eooce/Auto-keep-online package',
      file: 'package.json',
      content: JSON.stringify({ name: 'keep-online', repository: 'https://github.com/eooce/Auto-keep-online' }),
    },
    {
      name: 'Obfuscated tgWsUpgrade panel',
      file: 'index.js',
      content: 'async function tgWsUpgrade(req, socket, head) { return null; }',
    },
    {
      name: 'Stdlib WebSocket raw socket tunnel (ghost.py)',
      file: 'ghost.py',
      content: 'import socket\nGUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"\nSESSION_KEY = "abc"\n',
    },
    {
      name: 'Prohibited ARGO_AUTH/NEZHA_SERVER envVars',
      file: 'index.html',
      content: '<h1>Clean HTML</h1>',
      envVars: { NEZHA_SERVER: 'nezha.example:8008', ARGO_AUTH: 'eyJhIjoiMSJ9' },
    },
  ];

  for (const sample of newSamples) {
    await withTempDir(async (dir) => {
      await fs.writeFile(path.join(dir, sample.file), sample.content);
      await assert.rejects(
        () => BuilderService.scanSourceForProhibitedWorkloads(dir, null, sample.envVars),
        /Policy Violation/i,
        `Expected ${sample.name} to be blocked`
      );
    });
  }
});
