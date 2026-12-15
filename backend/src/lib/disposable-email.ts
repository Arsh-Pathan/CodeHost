import dns from 'dns/promises';
import { env } from '@codehost/config';

/**
 * Curated set of known disposable, temporary, and burner email domains.
 * Parent domain traversal ensures subdomains (e.g. sub.sharklasers.com) are also caught.
 */
export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  // Observed abuse domains + direct aliases
  'gogoanim.com',
  'serv00.net',
  'euploading.com',
  'airmail.cc',
  'dpdns.org',
  'lelepro.my.id',
  'dustmail.net',
  'exdonuts.com',
  '520141025.xyz',
  'jobkeeping.com',
  'sharklasers.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamail.biz',
  'guerrillamail.de',
  'guerrillamailblock.com',
  'grr.la',
  'pokemail.net',
  'spam4.me',
  'maildrop.cc',
  'maildrop.cf',
  'maildrop.ga',
  'maildrop.gq',
  'maildrop.ml',
  'tempmail.plus',
  'mailto.plus',
  'fexbox.org',
  'fexpost.com',
  'merepost.com',
  'any.pink',

  // Major temporary & burner email networks
  '10mail.org',
  '10mail.tk',
  '10minutemail.co.uk',
  '10minutemail.com',
  '10minutemail.de',
  '10minutemail.net',
  '10minutemail.org',
  '10minutesmail.com',
  '10minemail.com',
  '20minutemail.com',
  '2prong.com',
  '30minutemail.com',
  '33mail.com',
  'anonbox.net',
  'anonymbox.com',
  'armyspy.com',
  'bccto.me',
  'binkmail.com',
  'bobmail.info',
  'brefmail.com',
  'bugmenot.com',
  'bumpymail.com',
  'burnermail.io',
  'chacuo.net',
  'cool.fr.nf',
  'courriel.fr.nf',
  'cuvox.de',
  'dayrep.com',
  'discard.email',
  'discardmail.com',
  'discardmail.de',
  'dispomail.eu',
  'disposable.com',
  'disposableaddress.com',
  'disposableemailaddresses.com',
  'disposableinbox.com',
  'disposeamail.com',
  'disposemail.com',
  'dispostable.com',
  'dodgeit.com',
  'dodgit.com',
  'donemail.ru',
  'dontreg.com',
  'dropmail.me',
  'e4ward.com',
  'einrot.com',
  'email60.com',
  'emailias.com',
  'emailondeck.com',
  'emailtemporario.com.br',
  'emlhub.com',
  'emlpro.com',
  'emltmp.com',
  'fakeinbox.com',
  'fakeinformation.com',
  'fakemail.fr',
  'fakemail.net',
  'fakemailgenerator.com',
  'fastacura.com',
  'filzmail.com',
  'fleckens.hu',
  'forgetmail.com',
  'frapmail.com',
  'fux0ringduh.com',
  'garliclife.com',
  'get1mail.com',
  'get2mail.fr',
  'getairmail.com',
  'getnada.com',
  'girlsundertheinfluence.com',
  'gishpuppy.com',
  'great-host.in',
  'gustr.com',
  'harakirimail.com',
  'hatespam.org',
  'hidemail.de',
  'hmamail.com',
  'hopemail.biz',
  'ieatspam.eu',
  'ieatspam.info',
  'imails.info',
  'inboxalias.com',
  'inboxclean.com',
  'inboxclean.org',
  'inboxkitten.com',
  'incognitomail.com',
  'incognitomail.net',
  'incognitomail.org',
  'insorg-mail.info',
  'instant-mail.de',
  'ipoo.org',
  'irish2me.com',
  'jetable.com',
  'jetable.fr.nf',
  'jetable.net',
  'jetable.org',
  'jnxjn.com',
  'jourrapide.com',
  'kasmail.com',
  'kaspop.com',
  'keepmymail.com',
  'killmail.com',
  'killmail.net',
  'klzlk.com',
  'kurzepost.de',
  'lhsdv.com',
  'lifebyfood.com',
  'linshi-email.com',
  'linshiyouxiang.net',
  'lookugly.com',
  'lopl.co.cc',
  'lortemail.dk',
  'm4ilweb.info',
  'mail-temporaire.fr',
  'mail.by',
  'mail.mezimages.net',
  'mail2rss.org',
  'mail333.com',
  'mailbidon.com',
  'mailblocks.com',
  'mailcatch.com',
  'maildx.com',
  'maileater.com',
  'mailexpire.com',
  'mailforspam.com',
  'mailfreeonline.com',
  'mailimate.com',
  'mailin8r.com',
  'mailinater.com',
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'mailinator2.com',
  'mailincubator.com',
  'mailismagic.com',
  'mailme.ir',
  'mailme.lv',
  'mailmetrash.com',
  'mailmoat.com',
  'mailnesia.com',
  'mailnull.com',
  'mailpick.biz',
  'mailproxsy.com',
  'mailquack.com',
  'mailsac.com',
  'mailscrap.com',
  'mailshell.com',
  'mailsiphon.com',
  'mailslite.com',
  'mailtemp.net',
  'mailtothis.com',
  'mailtrash.net',
  'mailzi.ru',
  'mailzilla.com',
  'meltmail.com',
  'mintemail.com',
  'misterpinball.de',
  'moakt.cc',
  'moakt.com',
  'moakt.ws',
  'mohmal.com',
  'mohmal.im',
  'mohmal.in',
  'moncourrier.fr.nf',
  'monemail.fr.nf',
  'monmail.fr.nf',
  'mt2014.com',
  'mt2015.com',
  'mvrht.com',
  'mvrht.net',
  'mycleaninbox.net',
  'mytemp.email',
  'mytrashmail.com',
  'nada.email',
  'nada.ltd',
  'nervmich.net',
  'nervtmich.net',
  'netmails.com',
  'netmails.net',
  'netzidiot.de',
  'neverbox.com',
  'no-spam.ws',
  'nobulk.com',
  'noclickemail.com',
  'nogmailspam.info',
  'nomail.xl.cx',
  'nomail2me.com',
  'nospam.ze.tc',
  'nospam4.us',
  'nospamfor.us',
  'nospamthanks.info',
  'notmailinator.com',
  'nowmymail.com',
  'objectmail.com',
  'obobbo.com',
  'oneoffmail.com',
  'onewaymail.com',
  'oopi.org',
  'ordinaryamerican.net',
  'otherinbox.com',
  'ourklips.com',
  'outlawspam.com',
  'ovpn.to',
  'owlpic.com',
  'pancakemail.com',
  'pookmail.com',
  'privacy.net',
  'proxymail.eu',
  'prtnx.com',
  'punkass.com',
  'put2.net',
  'putthisinyourspamdatabase.com',
  'quickinbox.com',
  'rcpt.at',
  'receiveee.com',
  'recode.me',
  'recursor.net',
  'regbypass.com',
  'rhyta.com',
  'rmqkr.net',
  'rppkn.com',
  'rtrtr.com',
  'safe-mail.net',
  'safersignup.de',
  'safetymail.info',
  'safetypost.de',
  'sandelf.de',
  'saynotospams.com',
  'selfdestructingmail.com',
  'sendspamhere.com',
  'shieldemail.com',
  'shitmail.me',
  'shitmail.org',
  'shortmail.net',
  'sibmail.com',
  'skeefmail.com',
  'slaskpost.se',
  'slopsbox.com',
  'smellfear.com',
  'snakemail.com',
  'sneakemail.com',
  'snkmail.com',
  'sofimail.com',
  'sofort-mail.de',
  'sogetthis.com',
  'soodonims.com',
  'spambob.net',
  'spambob.org',
  'spambog.com',
  'spambog.de',
  'spambog.ru',
  'spambox.us',
  'spamcannon.com',
  'spamcannon.net',
  'spamcero.com',
  'spamcon.org',
  'spamcowboy.com',
  'spamday.com',
  'spamdecoy.net',
  'spamex.com',
  'spamfree24.org',
  'spamgourmet.com',
  'spamherelots.com',
  'spamhereplease.com',
  'spamhole.com',
  'spamify.com',
  'spamkill.info',
  'spaml.com',
  'spaml.de',
  'spammotel.com',
  'spamoff.de',
  'spamspot.com',
  'spamstack.net',
  'spamthis.co.uk',
  'speed.1s.fr',
  'squizzy.de',
  'stop-my-spam.com',
  'streetwisemail.com',
  'stuffmail.de',
  'supergreatmail.com',
  'supermailer.jp',
  'superrito.com',
  'suremail.info',
  'tagyourself.com',
  'teewars.org',
  'teleworm.com',
  'teleworm.us',
  'temp-mail.de',
  'temp-mail.io',
  'temp-mail.org',
  'temp-mail.ru',
  'tempail.com',
  'tempemail.biz',
  'tempemail.com',
  'tempemail.net',
  'tempinbox.co.uk',
  'tempinbox.com',
  'tempmail.com',
  'tempmail.de',
  'tempmail.net',
  'tempmail.org',
  'tempmailaddress.com',
  'tempmaildemo.com',
  'tempmailer.com',
  'tempmailer.de',
  'tempmailo.com',
  'tempmails.net',
  'tempomail.fr',
  'temporarioemail.com.br',
  'temporaryemail.net',
  'temporaryforwarding.com',
  'temporaryinbox.com',
  'tempr.email',
  'thanksnospam.info',
  'thankyou2010.com',
  'thisisnotmyrealemail.com',
  'throwaway.email',
  'throwawaymail.com',
  'thrma.com',
  'tittbit.in',
  'tmail.ws',
  'tmailinator.com',
  'tmpmail.net',
  'tmpmail.org',
  'toiea.com',
  'tradermail.info',
  'trash-mail.com',
  'trashinbox.com',
  'trashmail.com',
  'trashmail.de',
  'trashmail.me',
  'trashmail.net',
  'trashmail.org',
  'trbvm.com',
  'trickmail.net',
  'trillianpro.com',
  'turual.com',
  'twinmail.de',
  'tyldd.com',
  'uggsrock.com',
  'upliftnow.com',
  'uplipht.com',
  'uroid.com',
  'venompen.com',
  'veryrealemail.com',
  'viditag.com',
  'viewcastmedia.com',
  'viewcastmedia.net',
  'wegwerfadresse.de',
  'wegwerfemail.com',
  'wegwerfemail.de',
  'wegwerfmail.de',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'wetrainbayarea.com',
  'wetrainbayarea.org',
  'wh4f.org',
  'whyspam.me',
  'willselfdestruct.com',
  'winemaven.info',
  'wronghead.com',
  'wuzup.net',
  'wuzupmail.net',
  'xagloo.com',
  'xemaps.com',
  'xents.com',
  'xmaily.com',
  'xoxy.net',
  'yep.it',
  'yogamaven.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'yuurok.com',
  'zehnminutenmail.de',
  'zippymail.info',
  'zoaxe.com',
  'zoemail.org',
]);

const DISPOSABLE_MX_HOST_HINTS = [
  'guerrillamail',
  'sharklasers',
  'maildrop.cc',
  'tempmail',
  'temp-mail',
  'mailinator',
  'yopmail',
  '10minutemail',
  'mohmal',
  'trashmail',
  'harakirimail',
  'getnada',
  'mailnesia',
  'dispostable',
  'burnermail',
  'dropmail.me',
];

const BOT_USERNAME_PATTERNS: RegExp[] = [
  /^svcuser[a-f0-9]{3,}$/i,
  /^hx\d{6,}$/i,
  /^(test|bot|spam|tmp|temp)user[_-]?\d{4,}$/i,
];

function getExtraBlockedDomains(): Set<string> {
  const raw = env.BLOCKED_EMAIL_DOMAINS || process.env.BLOCKED_EMAIL_DOMAINS || '';
  if (!raw.trim()) return new Set<string>();
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase().replace(/^@+/, ''))
      .filter(Boolean)
  );
}

export function getEmailDomain(rawEmail: string): string | null {
  const normalized = rawEmail.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === normalized.length - 1) return null;
  const domain = normalized.slice(atIndex + 1).replace(/\.+$/, '');
  return domain || null;
}

/**
 * Checks whether an email belongs to a known disposable domain or any subdomain of one.
 */
export function isDisposableEmail(rawEmail: string): boolean {
  const domain = getEmailDomain(rawEmail);
  if (!domain) return false;

  const extraBlocked = getExtraBlockedDomains();
  if (/^\d+\.(xyz|top|cc|pw|icu|site|online|tk|ml|ga|cf|gq)$/i.test(domain)) {
    return true;
  }
  const parts = domain.split('.').filter(Boolean);
  for (let i = 0; i <= parts.length - 2; i++) {
    const candidate = parts.slice(i).join('.');
    if (DISPOSABLE_EMAIL_DOMAINS.has(candidate) || extraBlocked.has(candidate)) {
      return true;
    }
  }
  return false;
}

export type UserRiskFlag = 'disposable-email' | 'bot-username';

/**
 * Lightweight synchronous risk check for flagging suspicious accounts in admin dashboards.
 */
export function getUserRiskFlags(email: string, username: string): UserRiskFlag[] {
  const flags: UserRiskFlag[] = [];
  if (isDisposableEmail(email)) {
    flags.push('disposable-email');
  }
  const normalizedUsername = username.trim().toLowerCase();
  const localPart = email.trim().toLowerCase().split('@')[0] || '';
  const matchesBotPattern = BOT_USERNAME_PATTERNS.some((re) => re.test(normalizedUsername));
  // Flag automated prefix+digits usernames or random-looking throwaway local-parts copied directly into username
  if (matchesBotPattern || (/^hx\d{6,}$/i.test(localPart) && normalizedUsername === localPart)) {
    flags.push('bot-username');
  }
  return flags;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('DNS_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface EmailDeliverabilityResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Verifies via DNS that the email domain can receive mail and does not route MX records
 * through known disposable mail servers (catches rotating burner domains like jobkeeping.com).
 * Fails open on transient DNS network timeouts so legitimate signups are never blocked by hiccups.
 */
export async function verifyEmailDomainDeliverability(rawEmail: string): Promise<EmailDeliverabilityResult> {
  if (process.env.NODE_ENV === 'test') {
    return { allowed: true };
  }

  const domain = getEmailDomain(rawEmail);
  if (!domain) {
    return { allowed: false, reason: 'Invalid email domain' };
  }

  try {
    const mxRecords = await withTimeout(dns.resolveMx(domain), 2500);
    if (Array.isArray(mxRecords) && mxRecords.length > 0) {
      const exchanges = mxRecords.map((r) => (r.exchange || '').toLowerCase());
      if (exchanges.some((mx) => !mx || mx === '.')) {
        return {
          allowed: false,
          reason: 'This email domain does not accept incoming email (null MX). Please use a real email address.',
        };
      }
      if (exchanges.some((mx) => DISPOSABLE_MX_HOST_HINTS.some((hint) => mx.includes(hint)))) {
        return {
          allowed: false,
          reason: 'Disposable or temporary email addresses are not permitted. Please use a permanent email address.',
        };
      }
      return { allowed: true };
    }
  } catch (err: any) {
    const code = err?.code || err?.message;
    if (code === 'DNS_TIMEOUT' || code === 'EAI_AGAIN') {
      return { allowed: true };
    }
    // RFC 5321 allows fallback to A/AAAA when MX is ENODATA, but ENOTFOUND means domain doesn't exist
    if (code === 'ENOTFOUND' || code === 'EREFUSED') {
      return {
        allowed: false,
        reason: 'Email domain could not be found. Please check your email address.',
      };
    }
  }

  // Fallback A/AAAA check only if MX returned empty/ENODATA
  try {
    const addrs = await withTimeout(dns.resolve4(domain), 2000).catch(async () => {
      return await withTimeout(dns.resolve6(domain), 2000);
    });
    if (Array.isArray(addrs) && addrs.length > 0) {
      return { allowed: true };
    }
  } catch (err: any) {
    const code = err?.code || err?.message;
    if (code === 'DNS_TIMEOUT' || code === 'EAI_AGAIN') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Email domain does not have valid mail DNS records. Please use a real email address.',
    };
  }

  return { allowed: true };
}

/**
 * Verifies optional Cloudflare Turnstile token when TURNSTILE_SECRET_KEY is configured.
 */
export async function verifyTurnstileToken(token: unknown, remoteIp?: string): Promise<boolean> {
  const secret = (env.TURNSTILE_SECRET_KEY || process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret || process.env.NODE_ENV === 'test') {
    return true;
  }

  if (typeof token !== 'string' || !token.trim()) {
    return false;
  }

  try {
    const formData = new URLSearchParams({
      secret,
      response: token.trim(),
    });
    if (remoteIp) {
      formData.set('remoteip', remoteIp);
    }
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      return false;
    }
    const data = (await resp.json()) as { success?: boolean };
    return Boolean(data?.success);
  } catch {
    return false;
  }
}
