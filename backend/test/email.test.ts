import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'fs-extra';
import {
  EmailService,
  htmlToPlainText,
  wrapEmail,
  ctaButton,
  sendVerificationEmail,
  sendWelcomeEmail,
  sendCertificateAwardEmail,
  sendReferralEarnedEmail,
  sendPaymentConfirmationEmail,
  sendLowCreditWarningEmail,
  sendServerStatusEmail,
  sendHackathonPassActivatedEmail,
  sendServerCreatedEmail,
  sendServerDeletedEmail,
  sendServerStartedEmail,
  sendServerStoppedEmail,
  sendServerRenewalReminderEmail,
  sendServerRenewedEmail,
  sendSlotUnlockedEmail,
  sendTierChangedEmail,
  sendCustomEmail,
  sendBulkEmail,
  sendSevenDayPolicyAnnouncementEmail,
} from '../src/lib/email.js';
import {
  DEFAULT_FREE_EXPIRY_DAYS,
  DEFAULT_FREE_IDLE_MINUTES,
  RENEWAL_REMINDER_LEAD_MINUTES,
} from '../src/services/lifecycle.js';

// Regex matching unicode emoji characters
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

test('wrapEmail produces valid HTML with CodeHost branding and logo image', () => {
  const html = wrapEmail('Test Subject', '<p>Test body content</p>', {
    badge: 'Account Notice',
    previewText: 'This is a preview test',
  });

  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('logo.png'));
  assert.ok(html.includes('Code<span style="color:#2563EB;">Host</span>'));
  assert.ok(html.includes('Account Notice'));
  assert.ok(html.includes('This is a preview test'));
  assert.ok(html.includes('Test body content'));
  assert.equal(EMOJI_REGEX.test(html), false, 'wrapEmail output must not contain emojis');

  const plain = htmlToPlainText(html);
  assert.ok(plain.includes('Test body content'));
});

test('ctaButton creates accessible styled link without emojis', () => {
  const btn = ctaButton('Get Started', 'https://code-host.online');
  assert.ok(btn.includes('Get Started'));
  assert.ok(btn.includes('href="https://code-host.online"'));
  assert.equal(EMOJI_REGEX.test(btn), false, 'ctaButton must not contain emojis');
});

test('All email generator functions execute cleanly without emojis in subject or body', async () => {
  await sendVerificationEmail('test@example.com', 'sample_token_123', 'arsh');
  await sendWelcomeEmail('test@example.com', 'arsh', 50);
  await sendCertificateAwardEmail('test@example.com', {
    recipientName: 'Arsh Pathan',
    projectName: 'my-fastapi-app',
    liveUrl: 'https://my-fastapi-app.code-host.online',
    certNumber: 'CH-2026-9999',
    certUrl: 'https://code-host.online/certificate/CH-2026-9999',
  });
  await sendReferralEarnedEmail('test@example.com', {
    referrerUsername: 'arsh',
    refereeUsername: 'rahul',
    creditsEarned: 50,
    totalBalance: 150,
    referralUrl: 'https://code-host.online/r/arsh',
  });
  await sendPaymentConfirmationEmail('test@example.com', {
    credits: 100,
    amountInr: 160,
    newBalance: 250,
    transactionId: 'txn_test_7788',
  });
  await sendLowCreditWarningEmail('test@example.com', {
    balance: 15,
    projectName: 'my-fastapi-app',
  });
  await sendServerStatusEmail('test@example.com', {
    projectName: 'my-fastapi-app',
    status: 'running',
    projectId: 'proj_123',
  });
  await sendServerStatusEmail('test@example.com', {
    projectName: 'my-fastapi-app',
    status: 'failed',
    projectId: 'proj_123',
  });
  await sendHackathonPassActivatedEmail('test@example.com', {
    expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
    username: 'arsh',
  });
  await sendServerCreatedEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    projectId: 'proj_123',
    tier: 'free',
  });
  await sendServerDeletedEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    tier: 'free',
  });
  await sendServerStartedEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    projectId: 'proj_123',
    trigger: 'manual',
  });
  await sendServerStoppedEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    projectId: 'proj_123',
    reason: 'inactivity',
  });
  await sendServerRenewalReminderEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    projectId: 'proj_123',
    hoursRemaining: 18,
    expiresAt: new Date(Date.now() + 18 * 60 * 60 * 1000),
  });
  await sendServerRenewedEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    projectId: 'proj_123',
    renewedUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  await sendSlotUnlockedEmail('test@example.com', {
    username: 'arsh',
    creditsSpent: 25,
    newBalance: 75,
    newServerLimit: 2,
  });
  await sendTierChangedEmail('test@example.com', {
    username: 'arsh',
    projectName: 'my-fastapi-app',
    projectId: 'proj_123',
    oldTier: 'free',
    newTier: 'basic',
    creditsCharged: 50,
  });
  await sendCustomEmail('test@example.com', {
    subject: 'Maintenance Window Completed',
    title: 'All Systems Operational',
    message: 'All containers are online.\n\nNo action is required.',
    ctaLabel: 'Open Dashboard',
    ctaUrl: 'https://code-host.online/dashboard',
  });

  const bulkResult = await sendBulkEmail(
    ['one@example.com', 'ONE@example.com', 'two@example.com'],
    {
      subject: 'Weekly Update',
      title: 'Weekly Summary',
      message: 'Summary text.',
    }
  );
  assert.equal(bulkResult.total, 2);
  await sendSevenDayPolicyAnnouncementEmail('test@example.com', {
    username: 'arsh',
    projectNames: ['logic', 'portfolio'],
    renewedUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  assert.equal(typeof EmailService.isConfigured(), 'boolean');
});

test('Email modules contain zero unicode emojis and free-tier lifecycle defaults to 7 days', async () => {
  const libSource = await fs.readFile(path.resolve(process.cwd(), 'src/lib/email.ts'), 'utf8');
  const serviceSource = await fs.readFile(path.resolve(process.cwd(), 'src/services/email.ts'), 'utf8');
  assert.equal(EMOJI_REGEX.test(libSource), false, 'src/lib/email.ts must remain emoji-free');
  assert.equal(EMOJI_REGEX.test(serviceSource), false, 'src/services/email.ts must remain emoji-free');

  assert.equal(DEFAULT_FREE_EXPIRY_DAYS, 7);
  assert.equal(DEFAULT_FREE_IDLE_MINUTES, 7 * 24 * 60);
  assert.equal(RENEWAL_REMINDER_LEAD_MINUTES, 24 * 60);
});
