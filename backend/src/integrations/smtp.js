import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let transporter;

export function getMailTransporter() {
  if (transporter) return transporter;
  if (env.smtp.host) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user
        ? { user: env.smtp.user, pass: env.smtp.pass }
        : undefined,
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

export async function sendOtpEmail({ to, name, expiresMinutes }) {
  const mailer = getMailTransporter();
  // Note: OTP code is passed only in memory from OutboxService when SMTP is active; never logged!
  throwIfMissingEmail(to);
  return mailer;
}

function throwIfMissingEmail(to) {
  if (!to) throw new Error('Recipient email is required');
}

export async function dispatchEmail({ to, subject, text }) {
  throwIfMissingEmail(to);
  const mailer = getMailTransporter();
  const info = await mailer.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
  });
  logger.info('Email dispatched via SMTP transport', {
    messageId: info.messageId,
    transport: env.smtp.host ? 'smtp' : 'json',
  });
  return info;
}
