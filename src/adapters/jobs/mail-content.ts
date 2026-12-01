import { readBookingMail, eventMailDetails, type BookingMailRow } from './event-mail';
import { SERVICE_MAIL } from '../../config/service-mail';
import { cancellationMessage } from '../../core/domain/cancellation-message';
import { CancellationJobSchema } from './job-validation';
import { formatMoney } from '../../lib/format-money';
import { eq } from 'drizzle-orm';
import type { DrizzlePgDb } from '../db/client';
import { bookings, organizations, rescheduleVouchers } from '../db/schema';
import { signSelfCancelToken, selfServiceExpiry } from '../../core/domain/self-service-token';
import { required } from '../db/transaction';
import { TIME, JOB_TYPES, DEFAULTS } from '../../config/constants';
import { bookingParticipantCode } from '../participant/booking-code';
import { BookingJobSchema, VoucherJobSchema, ReminderJobSchema } from './job-validation';
import { verifiedOrganizationEmail } from '../db/verified-organization-email';
export interface MailContent {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly senderName?: string;
  readonly replyTo?: string;
}
async function voucherContent(
  db: DrizzlePgDb,
  payload: unknown,
  appUrl: string,
  secret: string,
): Promise<MailContent | null> {
  const { voucherId } = VoucherJobSchema.parse(payload);
  const [row] = await db
    .select()
    .from(rescheduleVouchers)
    .innerJoin(bookings, eq(bookings.id, rescheduleVouchers.originBookingId))
    .innerJoin(organizations, eq(organizations.id, rescheduleVouchers.organizationId))
    .where(eq(rescheduleVouchers.id, voucherId));
  if (!row || row.bookings.anonymizedAt || row.bookings.email === 'anonymous@invalid.local')
    return null;
  const voucher = row.reschedule_vouchers;
  if (voucher.status !== 'ACTIVE' || voucher.expiresAt <= new Date()) return null;
  const code = await bookingParticipantCode(
    db,
    row.bookings.organizationId,
    row.bookings.id,
    secret,
  );
  const access = code
    ? `\nVotre code d’accès personnel : ${code}. Votre espace : ${appUrl}/manage#code=${encodeURIComponent(code)}`
    : '';
  return {
    to: row.bookings.email,
    senderName: row.organizations.name,
    replyTo: await verifiedOrganizationEmail(
      db,
      row.organizations.id,
      row.organizations.socialLinks.replyTo,
    ),
    subject: 'Votre code de report',
    text: `Votre code : ${voucher.code}. Valeur : ${formatMoney(voucher.initialValueCents, voucher.currency)}. Valable jusqu’au ${voucher.expiresAt.toISOString()}. Réserver : ${appUrl}/${row.organizations.slug}/${row.bookings.activityId}#voucher=${encodeURIComponent(voucher.code)}${access}`,
  };
}
async function bookingContent(
  db: DrizzlePgDb,
  type: string,
  payload: unknown,
  appUrl: string,
  secret: string,
): Promise<MailContent | null> {
  const { bookingId } = BookingJobSchema.parse(payload);
  const row = await readBookingMail(db, bookingId);
  if (!row || row.bookings.anonymizedAt || row.bookings.email === 'anonymous@invalid.local')
    return null;
  const booking = row.bookings;
  if (type === JOB_TYPES.CANCELLATION && booking.status !== 'CANCELLED_BY_ORGANIZER') return null;
  if (
    type === JOB_TYPES.REMINDER &&
    ReminderJobSchema.parse(payload).startsAt !== row.sessions.startsAt.toISOString()
  )
    return null;
  if (
    type !== JOB_TYPES.CANCELLATION &&
    (booking.status !== 'CONFIRMED' || row.sessions.isCancelled)
  )
    return null;
  if (
    type === JOB_TYPES.REMINDER &&
    (row.sessions.startsAt <= new Date() ||
      row.sessions.startsAt.getTime() > Date.now() + TIME.DAY_MS)
  )
    return null;
  if (type === JOB_TYPES.CANCELLATION) return cancellationContent(db, row, payload);
  const content = await confirmationContent(db, row, appUrl, secret);
  return enrichedMail(content, row, type);
}

export function mailContent(
  db: DrizzlePgDb,
  type: string,
  payload: unknown,
  appUrl: string,
  secret: string,
): Promise<MailContent | null> {
  return type === JOB_TYPES.VOUCHER
    ? voucherContent(db, payload, appUrl, secret)
    : bookingContent(db, type, payload, appUrl, secret);
}

async function confirmationContent(
  db: DrizzlePgDb,
  row: NonNullable<Awaited<ReturnType<typeof readBookingMail>>>,
  appUrl: string,
  secret: string,
): Promise<MailContent> {
  const booking = row.bookings;
  const expUnixSeconds = selfServiceExpiry(new Date(), row.sessions.startsAt);
  const token = required(
    await signSelfCancelToken(
      {
        organizationId: booking.organizationId,
        bookingId: booking.id,
        version: booking.selfServiceVersion,
        expUnixSeconds,
      },
      secret,
    ),
  );
  const time = new Intl.DateTimeFormat(DEFAULTS.LOCALE, {
    timeZone: row.organizations.timezone,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(row.sessions.startsAt);
  const code = await bookingParticipantCode(db, booking.organizationId, booking.id, secret);
  const access = code
    ? `Votre code personnel : ${code}. Conservez-le pour retrouver votre billet et vos reports.\nBillet et gestion : ${appUrl}/manage#code=${encodeURIComponent(code)}`
    : `Gérer la réservation : ${appUrl}/manage#token=${encodeURIComponent(token)}`;
  return {
    to: booking.email,
    senderName: row.organizations.name,
    replyTo: await verifiedOrganizationEmail(
      db,
      row.organizations.id,
      row.organizations.socialLinks.replyTo,
    ),
    subject: 'Confirmation de votre réservation',
    text: `Votre place pour ${booking.activityName} est confirmée : ${time}. Montant encaissé : ${formatMoney(booking.amountPaidCents, booking.currency)}.\n${access}`,
  };
}

function enrichedMail(
  content: MailContent,
  row: NonNullable<Awaited<ReturnType<typeof readBookingMail>>>,
  type: string,
) {
  return {
    ...content,
    subject:
      type === JOB_TYPES.REMINDER
        ? SERVICE_MAIL.REMINDER
        : type === JOB_TYPES.EVENT_UPDATE
          ? SERVICE_MAIL.UPDATE
          : content.subject,
    text: `${content.text}\n\n${eventMailDetails(row, type === JOB_TYPES.REMINDER)}`,
  };
}

async function cancellationContent(
  db: DrizzlePgDb,
  row: BookingMailRow,
  payload: unknown,
): Promise<MailContent> {
  return {
    to: row.bookings.email,
    senderName: row.organizations.name,
    replyTo: await verifiedOrganizationEmail(
      db,
      row.organizations.id,
      row.organizations.socialLinks.replyTo,
    ),
    subject: SERVICE_MAIL.CANCELLATION,
    text: cancellationMessage({
      organizationName: row.organizations.name,
      activityName: row.bookings.activityName,
      reason: CancellationJobSchema.parse(payload).reason ?? '',
      startsAt: row.sessions.startsAt,
      endsAt: row.sessions.endsAt,
      timezone: row.organizations.timezone,
      refundPending:
        row.bookings.refundStatus === 'PENDING' || row.bookings.refundStatus === 'MANUAL_PENDING',
    }),
  };
}
