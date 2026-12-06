import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { logger } from '@codehost/logger';
import { sendCustomEmail } from '../lib/email.js';
import { isDisposableEmail } from '../lib/disposable-email.js';

const router = Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages sent. Please wait a few minutes or reach out on Discord.' },
});

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name (at least 2 characters)').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(150),
  subject: z.string().trim().min(3, 'Please enter a short subject').max(120),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2500),
  companyWebsite: z.string().optional(),
});

const SUPPORT_INBOX = 'mail.arsh.pathan@gmail.com';

router.post('/', contactLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = contactSchema.parse(req.body);

    // Honeypot check: silently accept spam bot submissions
    if (parsed.companyWebsite && parsed.companyWebsite.trim().length > 0) {
      return res.json({ success: true, message: 'Thanks! Your message has been received.' });
    }

    if (isDisposableEmail(parsed.email)) {
      return res.status(400).json({
        error: 'Please use a permanent email address so we can reply to your message.',
      });
    }

    const formattedBody = [
      `From: ${parsed.name} (${parsed.email})`,
      `Topic: ${parsed.subject}`,
      '',
      parsed.message,
    ].join('\n');

    const delivered = await sendCustomEmail(SUPPORT_INBOX, {
      subject: `[CodeHost Contact] ${parsed.subject}`,
      title: `New Contact Message from ${parsed.name}`,
      badge: 'Contact Us',
      message: formattedBody,
      ctaLabel: 'Open CodeHost Admin',
      ctaUrl: 'https://code-host.online/admin',
    });

    if (!delivered) {
      logger.warn(
        { email: parsed.email, subject: parsed.subject },
        'Contact email skipped or failed (SMTP may not be configured); message logged'
      );
    } else {
      logger.info({ email: parsed.email, subject: parsed.subject }, 'Contact message emailed');
    }

    return res.json({
      success: true,
      message: "Message sent! We'll get back to you as soon as possible.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: error.issues[0]?.message || 'Please check your form details and try again.',
      });
    }
    logger.error({ err: error }, 'Failed to process contact request');
    return res.status(500).json({
      error: 'Unable to send message right now. Please email mail.arsh.pathan@gmail.com or join Discord.',
    });
  }
});

export default router;
