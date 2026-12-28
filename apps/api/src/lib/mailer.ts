import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { logger } from './logger';
import { prisma } from './prisma';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: false,
});

export interface SendBookingEmailInput {
  userId: string;
  reservationId?: string;
  type: string;
  recipient: string;
  subject: string;
  body: string;
}

export async function sendBookingEmail(input: SendBookingEmailInput): Promise<void> {
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      reservationId: input.reservationId,
      channel: 'EMAIL',
      type: input.type,
      recipient: input.recipient,
      subject: input.subject,
      body: input.body,
      status: 'QUEUED',
    },
  });

  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: input.recipient,
      subject: input.subject,
      text: input.body,
    });

    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: 'SENT', sentAt: new Date() },
    });
  } catch (err) {
    logger.warn({ err, notificationId: notification.id }, 'SMTP delivery failed; recorded as FAILED');
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: 'FAILED' },
    });
  }
}
