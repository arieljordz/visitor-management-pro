// services/appointmentNotifications.ts
// Emails about appointments. Each function loads what it needs and sends one message.
// Callers use `notify(...)`, which runs it in the background and only logs failures,
// so a slow or broken email provider never delays or fails the request.
import Appointment from "../models/Appointment.model";
import Site from "../models/Site.model";
import User from "../models/User.model";
import Visit from "../models/Visit.model";
import Visitor from "../models/Visitor.model";
import { env } from "../config/env";
import { logger } from "../utils/logger";
import { formatInZone } from "../utils/timezone";
import { qrPng, qrTerminal } from "../utils/qr";
import { sendEmail } from "./email";
import { appointmentDeclinedEmail, appointmentRequestEmail, visitCancelledEmail, visitInvitationEmail } from "./email/templates";

/** Runs an email task in the background. Returns the promise so tests can await it. */
export const notify = (label: string, task: () => Promise<void>): Promise<void> =>
  task().catch((err: unknown) => {
    // Ids and labels only: no names or addresses in logs.
    logger.error("Notification failed", { label, error: (err as Error)?.message });
  });

const visitorName = (v: { fullname?: string; firstname: string; lastname: string }) =>
  v.fullname || `${v.firstname} ${v.lastname}`;

const loadAppointment = async (appointmentId: string) => {
  const appointment = await Appointment.findById(appointmentId);
  if (!appointment) throw new Error(`appointment ${appointmentId} not found`);
  const [visitor, host, creator, site] = await Promise.all([
    Visitor.findById(appointment.visitorId),
    User.findById(appointment.hostId),
    User.findById(appointment.createdBy),
    Site.findById(appointment.siteId),
  ]);
  if (!visitor || !host || !site) throw new Error(`appointment ${appointmentId} has missing references`);
  return { appointment, visitor, host, creator, site };
};

/** To the host, when someone else books a visit for them. */
export const sendAppointmentRequest = async (appointmentId: string) => {
  const { appointment, visitor, host, creator, site } = await loadAppointment(appointmentId);
  await sendEmail(
    appointmentRequestEmail({
      to: host.email,
      hostName: host.name,
      requestedBy: creator?.name ?? "Reception",
      visitorName: visitorName(visitor),
      company: visitor.company,
      purpose: appointment.purpose,
      when: formatInZone(appointment.scheduledAt, site.timezone),
      link: `${env.APP_URL}/appointments?view=requests`,
    }),
  );
};

const loadVisit = async (visitId: string) => {
  const visit = await Visit.findById(visitId);
  if (!visit) throw new Error(`visit ${visitId} not found`);
  const [visitor, host, site] = await Promise.all([
    Visitor.findById(visit.visitorId),
    User.findById(visit.hostId),
    Site.findById(visit.siteId),
  ]);
  if (!visitor || !host || !site) throw new Error(`visit ${visitId} has missing references`);
  return { visit, visitor, host, site };
};

/** To the visitor, when their approved visit is cancelled. Skipped when they have no email. */
export const sendVisitCancelled = async (visitId: string) => {
  const { visit, visitor, host, site } = await loadVisit(visitId);
  if (!visitor.email) return;
  await sendEmail(
    visitCancelledEmail({
      to: visitor.email,
      visitorName: visitorName(visitor),
      hostName: host.name,
      siteName: site.name,
      when: formatInZone(visit.expectedAt ?? visit.createdAt, site.timezone),
    }),
  );
};

/** To the visitor, with the QR for check-in. Skipped when the visitor has no email. */
export const sendVisitInvitation = async (visitId: string) => {
  const { visit, visitor, host, site } = await loadVisit(visitId);
  if (!visitor.email) return;

  const [png, preview] = await Promise.all([
    qrPng(visit.qrToken),
    // The terminal rendering is only for the dev console; skip the work otherwise.
    env.EMAIL_PROVIDER === "console" && !env.isTest ? qrTerminal(visit.qrToken) : Promise.resolve(undefined),
  ]);
  await sendEmail(
    visitInvitationEmail({
      to: visitor.email,
      visitorName: visitorName(visitor),
      hostName: host.name,
      siteName: site.name,
      siteAddress: site.address,
      purpose: visit.purpose,
      when: formatInZone(visit.expectedAt ?? visit.createdAt, site.timezone),
      qrPng: png,
      qrPreview: preview,
    }),
  );
};

/** To whoever booked it, unless they declined it themselves. */
export const sendAppointmentDeclined = async (appointmentId: string, reason?: string) => {
  const { appointment, visitor, host, creator, site } = await loadAppointment(appointmentId);
  if (!creator || String(creator._id) === String(appointment.decidedBy)) return;
  await sendEmail(
    appointmentDeclinedEmail({
      to: creator.email,
      requesterName: creator.name,
      hostName: host.name,
      visitorName: visitorName(visitor),
      when: formatInZone(appointment.scheduledAt, site.timezone),
      reason,
    }),
  );
};
