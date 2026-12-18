import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env.js';

/** Transactional email over SMTP, so the provider can be changed in .env. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;
  private readonly production: boolean;

  constructor(config: ConfigService<Env, true>) {
    const host = config.get('SMTP_HOST', { infer: true });
    const port = config.get('SMTP_PORT', { infer: true });
    const user = config.get('SMTP_USER', { infer: true });
    const pass = config.get('SMTP_PASSWORD', { infer: true });
    this.from = config.get('EMAIL_FROM', { infer: true });
    this.production = config.get('NODE_ENV', { infer: true }) === 'production';
    this.transport = host
      ? createTransport({
          host,
          port,
          secure: port === 465,
          requireTLS: this.production && port !== 465, // never send the password in clear text
          ...(user && pass ? { auth: { user, pass } } : {}),
        })
      : null;
    if (!this.transport && this.production) this.logger.error('SMTP_HOST is not set: confirmation and password-reset emails cannot be sent.');
  }

  sendVerification(to: string, url: string) {
    return this.send(to, 'Confirm your email for Pampr', 'Confirm your email address to finish creating your Pampr account.', 'Confirm email', url);
  }

  sendPasswordReset(to: string, url: string) {
    return this.send(to, 'Reset your Pampr password', 'Use this link to choose a new password. It expires in 1 hour.', 'Reset password', url);
  }

  private async send(to: string, subject: string, intro: string, action: string, url: string) {
    if (!this.transport) {
      // The link signs people in, so it is only ever logged outside production.
      if (this.production) throw new Error('Email is not configured');
      this.logger.log(`[email not sent, SMTP_HOST is empty] ${subject} → ${to}\n${url}`);
      return;
    }
    const ignore = "If you didn't ask for this, you can ignore this email.";
    const href = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    await this.transport.sendMail({
      from: this.from,
      to,
      subject,
      text: `${intro}\n\n${url}\n\n${ignore}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#18181b;max-width:480px"><p>${intro}</p><p><a href="${href}" style="display:inline-block;background:#e11d48;color:#fff;padding:12px 22px;border-radius:24px;text-decoration:none">${action}</a></p><p style="font-size:13px;color:#71717a">${ignore}</p></div>`,
    });
  }
}
