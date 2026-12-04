import { logger } from '../config/logger.js';
import { dispatchEmail } from '../integrations/smtp.js';
import { emitToUser } from '../integrations/socket.js';
import { notificationRepository } from '../repositories/notificationRepository.js';

const MAX_OUTBOX_ATTEMPTS = 5;

async function handleOutboxEvent(evt) {
  const { eventType, tenantId, payload } = evt;

  if (eventType === 'SEND_EMAIL_OTP') {
    if (Date.now() > payload.expiresAtMs) {
      // Respect OTP expiry per Architecture 05
      return;
    }
    const text = payload.otpPlaintextForSmtp
      ? `Your Rituals verification code is ${payload.otpPlaintextForSmtp}. It expires in 5 minutes.`
      : `A verification challenge was issued for your Rituals account (${payload.purpose}).`;
    await dispatchEmail({
      to: payload.email,
      subject: 'Rituals Campus Verification Code',
      text,
    });
    return;
  }

  if (eventType === 'GROUP_CREATED') {
    for (const notif of payload.notifications || []) {
      emitToUser(tenantId, notif.recipientUserId, 'notification:new', notif);
    }
    return;
  }

  if (eventType === 'GROUP_CLOSED') {
    if (payload.notification) {
      emitToUser(tenantId, payload.hostUserId, 'notification:new', payload.notification);
    }
    return;
  }

  if (eventType === 'ORDER_STATUS') {
    for (const notif of payload.notifications || []) {
      emitToUser(tenantId, notif.recipientUserId, 'notification:new', notif);
    }
  }
}

export async function processNextOutboxEvent(nowMs = Date.now()) {
  const evt = await notificationRepository.claimDueOutboxEvent(nowMs);
  if (!evt) return false;

  try {
    await handleOutboxEvent(evt);
    await notificationRepository.markOutboxSent(evt.id);
    return true;
  } catch (err) {
    const nextAttempts = (evt.attempts || 0) + 1;
    const backoffMs = Math.min(60_000, 2000 * 2 ** (nextAttempts - 1));
    await notificationRepository.markOutboxRetryOrFailed(
      evt.id,
      nextAttempts,
      Date.now() + backoffMs,
      err?.message || 'Outbox dispatch failed',
      MAX_OUTBOX_ATTEMPTS
    );
    logger.warn('Outbox event failed; scheduled retry or failed', {
      outboxId: evt.id,
      eventType: evt.eventType,
      attempts: nextAttempts,
      errorMessage: err?.message,
    });
    return true;
  }
}

export function startOutboxWorker(intervalMs = 2000) {
  const timer = setInterval(async () => {
    try {
      let processed = true;
      let guard = 0;
      while (processed && guard < 20) {
        processed = await processNextOutboxEvent();
        guard += 1;
      }
    } catch (err) {
      logger.error('Outbox worker error', { errorMessage: err.message });
    }
  }, intervalMs);

  timer.unref?.();
  return timer;
}
