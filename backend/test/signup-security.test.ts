import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getEmailDomain,
  getUserRiskFlags,
  isDisposableEmail,
  verifyTurnstileToken,
} from '../src/lib/disposable-email.js';
import { areLikelyAltEmails } from '../src/services/referral.js';

test('isDisposableEmail blocks temp-mail domains, parent subdomains, and env overrides', () => {
  const suspiciousEmails = [
    'sawik72227@jobkeeping.com',
    'tvmwcsxz@sharklasers.com',
    'xyvruwag@guerrillamailblock.com',
    'hx05427589@maildrop.cc',
    'hx67578035@tempmail.plus',
    'bot@sub.sharklasers.com',
    'test@MAILINATOR.COM',
    'user@yopmail.com',
    'codehost7f3a@euploading.com',
    'calmbrook7391@airmail.cc',
    'farg8dbyh7@penguinsqie.dpdns.org',
    'leinode9@520141025.xyz',
    'user@99887766.xyz',
    'codehost4jp4jm8k@lelepro.my.id',
    'stellarsummit3389@dustmail.net',
    'pitsunmud@exdonuts.com',
    'timesob463@gogoanim.com',
    'jamiskyba@nolyhom.serv00.net',
  ];

  for (const email of suspiciousEmails) {
    assert.equal(isDisposableEmail(email), true, `Expected ${email} to be flagged as disposable`);
  }

  const prevOverride = process.env.BLOCKED_EMAIL_DOMAINS;
  process.env.BLOCKED_EMAIL_DOMAINS = 'customburner.xyz, another-temp.io';
  try {
    assert.equal(isDisposableEmail('spammer@customburner.xyz'), true);
    assert.equal(isDisposableEmail('spammer@mail.another-temp.io'), true);
  } finally {
    if (prevOverride === undefined) {
      delete process.env.BLOCKED_EMAIL_DOMAINS;
    } else {
      process.env.BLOCKED_EMAIL_DOMAINS = prevOverride;
    }
  }
});

test('isDisposableEmail permits legitimate personal, university, and privacy domains', () => {
  const legitimateEmails = [
    'student@gmail.com',
    'developer@outlook.com',
    'alice@proton.me',
    'bob@mit.edu',
    'founder@code-host.online',
    'qa@example.com',
  ];

  for (const email of legitimateEmails) {
    assert.equal(isDisposableEmail(email), false, `Did not expect ${email} to be flagged as disposable`);
    assert.ok(getEmailDomain(email));
  }
});

test('getUserRiskFlags flags observed automated signup patterns without false positives', () => {
  assert.deepEqual(getUserRiskFlags('sawik72227@jobkeeping.com', 'svcuser9d3e'), [
    'disposable-email',
    'bot-username',
  ]);
  assert.deepEqual(getUserRiskFlags('hx05427589@maildrop.cc', 'hx05427589'), [
    'disposable-email',
    'bot-username',
  ]);
  assert.deepEqual(getUserRiskFlags('realstudent@university.edu', 'svcuser9d3e'), ['bot-username']);
  assert.deepEqual(getUserRiskFlags('arsh.pathan@gmail.com', 'arshdev'), []);
});

test('auth and admin routes enforce layered signup protection and safe bulk purge', async () => {
  assert.equal(await verifyTurnstileToken('any-token'), true);

  const authSource = fs.readFileSync(path.resolve(process.cwd(), 'src/routes/auth.ts'), 'utf8');
  assert.match(authSource, /registerLimiter/);
  assert.match(authSource, /isDisposableEmail\(email\)/);
  assert.match(authSource, /verifyEmailDomainDeliverability\(email\)/);
  assert.match(authSource, /companyWebsite/);

  const adminSource = fs.readFileSync(path.resolve(process.cwd(), 'src/routes/admin.ts'), 'utf8');
  assert.match(adminSource, /getUserRiskFlags/);
  assert.match(adminSource, /\/users\/bulk-delete/);
  assert.match(adminSource, /target\.role === 'ADMIN'/);
});

test('areLikelyAltEmails detects same-local cross-domain alts, numeric suffixes, and Gmail aliases without false positives', () => {
  assert.equal(areLikelyAltEmails('jackal12356@proton.me', 'jackal12356@gmail.com'), true);
  assert.equal(areLikelyAltEmails('moazzamnasir3@gmail.com', 'moazzamnasir304@gmail.com'), true);
  assert.equal(areLikelyAltEmails('8002052@gmail.com', '8002099@gmail.com'), true);
  assert.equal(areLikelyAltEmails('user.name+ref@gmail.com', 'username@googlemail.com'), true);

  assert.equal(areLikelyAltEmails('alice.dev@gmail.com', 'bob.builder@gmail.com'), false);
  assert.equal(areLikelyAltEmails('student1@gmail.com', 'student2@outlook.com'), false);
});
